// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC3009} from "./Checkout.sol";
import {ERC8004Registry} from "./ERC8004Registry.sol";

/// @title QRelay
/// @notice Post-quantum recurring tUSD8 subscriptions for humans and AI agents on QDay Aevum (chain 44005).
/// @dev Based on Aevum Starter Kit (MIT, PQA Labs). Compiled strictly for Shanghai EVM (no Cancun opcodes).
///      Security model:
///      1. Payer commits a Keccak-256 hash-chain root H^N(seed) on-chain with bounded parameters:
///         (merchant, maxPerPeriod, periodSeconds, maxCycles, expiresAt).
///      2. Payer can fund the subscription vault gaslessly via EIP-3009 `receiveWithAuthorization` (0 tQDAY).
///      3. Each billing cycle, merchant/agent submits the next one-time hash preimage `h_{N-k}`.
///         Contract verifies `keccak256(abi.encodePacked(preimage)) == currentTip`, advances `currentTip`,
///         checks ERC-8004 merchant verification, period cadence, per-period cap, expiry, and transfers tUSD8.
///      4. Replaying a used preimage, overcharging past `maxPerPeriod`, pulling before `nextPullAt`,
///         pulling for an unverified merchant, or pulling after `revoke()` deterministically reverts.
///      5. Payer can call `revoke(subId)` in 1 transaction to immediately sweep all unspent tUSD8 back.
contract QRelay is ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Subscription {
        address payer;
        address merchant;
        bytes32 hashRoot;
        bytes32 currentTip;
        uint256 maxPerPeriod;
        uint256 balance;
        uint64 periodSeconds;
        uint64 nextPullAt;
        uint64 expiresAt;
        uint32 maxCycles;
        uint32 cyclesPaid;
        bool revoked;
        string label;
    }

    struct CreateParams {
        bytes32 subId;
        address merchant;
        bytes32 hashRoot;
        uint256 initialDeposit;
        uint256 maxPerPeriod;
        uint64 periodSeconds;
        uint32 maxCycles;
        uint64 expiresAt;
        string label;
    }

    struct AuthSig {
        uint256 validAfter;
        uint256 validBefore;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    IERC20 public immutable token;
    ERC8004Registry public immutable registry;

    mapping(bytes32 subId => Subscription) private _subs;
    mapping(address payer => bytes32[]) private _payerSubs;
    mapping(address merchant => bytes32[]) private _merchantSubs;
    bytes32[] private _allSubIds;

    event SubscriptionCreated(
        bytes32 indexed subId,
        address indexed payer,
        address indexed merchant,
        bytes32 hashRoot,
        uint256 initialDeposit,
        uint256 maxPerPeriod,
        uint64 periodSeconds,
        uint32 maxCycles,
        uint64 expiresAt,
        string label
    );
    event SubscriptionToppedUp(bytes32 indexed subId, address indexed payer, uint256 amount, uint256 newBalance);
    event CyclePulled(
        bytes32 indexed subId,
        address indexed merchant,
        uint32 indexed cycleIndex,
        uint256 amount,
        bytes32 newTip,
        uint256 remainingBalance
    );
    event SubscriptionRevoked(bytes32 indexed subId, address indexed payer, uint256 refundedAmount);

    error ZeroAddress();
    error ZeroAmount();
    error InvalidParams();
    error SubscriptionAlreadyExists(bytes32 subId);
    error SubscriptionNotFound(bytes32 subId);
    error UnauthorizedPayer(address caller, address expectedPayer);
    error MerchantNotVerified(address merchant);
    error SubscriptionAlreadyRevoked(bytes32 subId);
    error SubscriptionExpired(uint64 expiresAt, uint64 currentTime);
    error MaxCyclesReached(uint32 maxCycles);
    error PeriodNotElapsed(uint64 nextPullAt, uint64 currentTime);
    error ExceedsPeriodCap(uint256 requested, uint256 maxPerPeriod);
    error InsufficientVaultBalance(uint256 requested, uint256 available);
    error InvalidPreimage(bytes32 expectedTip, bytes32 computedHash);

    constructor(IERC20 token_, ERC8004Registry registry_) {
        if (address(token_) == address(0) || address(registry_) == address(0)) revert ZeroAddress();
        token = token_;
        registry = registry_;
    }

    /// @notice Create a recurring subscription using standard ERC-20 approve + transferFrom.
    function createSubscription(CreateParams calldata params) external nonReentrant {
        _create(msg.sender, params);
        token.safeTransferFrom(msg.sender, address(this), params.initialDeposit);
    }

    /// @notice Create a recurring subscription gaslessly using an EIP-3009 `ReceiveWithAuthorization` signature.
    /// @dev Payer signs nonce = `authorizationNonce(params.subId)` with `to = address(this)`.
    function createSubscriptionWithAuthorization(
        address payer,
        CreateParams calldata params,
        AuthSig calldata auth
    ) external nonReentrant {
        _create(payer, params);
        IERC3009(address(token)).receiveWithAuthorization(
            payer,
            address(this),
            params.initialDeposit,
            auth.validAfter,
            auth.validBefore,
            authorizationNonce(params.subId),
            auth.v,
            auth.r,
            auth.s
        );
    }

    /// @notice Top up an active subscription vault gaslessly via EIP-3009.
    function topUpWithAuthorization(
        bytes32 subId,
        bytes32 topUpId,
        uint256 amount,
        AuthSig calldata auth
    ) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Subscription storage sub = _subs[subId];
        if (sub.payer == address(0)) revert SubscriptionNotFound(subId);
        if (sub.revoked) revert SubscriptionAlreadyRevoked(subId);

        sub.balance += amount;
        bytes32 nonce = topUpAuthorizationNonce(subId, topUpId);
        IERC3009(address(token)).receiveWithAuthorization(
            sub.payer, address(this), amount, auth.validAfter, auth.validBefore, nonce, auth.v, auth.r, auth.s
        );

        emit SubscriptionToppedUp(subId, sub.payer, amount, sub.balance);
    }

    /// @notice Pull a single billing cycle using the next post-quantum hash-chain preimage.
    /// @dev Anyone (merchant or relayer/keeper agent) can submit a valid preimage, but funds ONLY go to `sub.merchant`.
    function pull(bytes32 subId, uint256 amount, bytes32 preimage) external nonReentrant {
        Subscription storage sub = _subs[subId];
        if (sub.payer == address(0)) revert SubscriptionNotFound(subId);
        if (sub.revoked) revert SubscriptionAlreadyRevoked(subId);
        if (!registry.isVerified(sub.merchant)) revert MerchantNotVerified(sub.merchant);
        if (uint64(block.timestamp) > sub.expiresAt) {
            revert SubscriptionExpired(sub.expiresAt, uint64(block.timestamp));
        }
        if (sub.cyclesPaid >= sub.maxCycles) revert MaxCyclesReached(sub.maxCycles);
        if (uint64(block.timestamp) < sub.nextPullAt) {
            revert PeriodNotElapsed(sub.nextPullAt, uint64(block.timestamp));
        }
        if (amount == 0) revert ZeroAmount();
        if (amount > sub.maxPerPeriod) revert ExceedsPeriodCap(amount, sub.maxPerPeriod);
        if (amount > sub.balance) revert InsufficientVaultBalance(amount, sub.balance);

        // Post-quantum one-time hash-chain verification (Keccak-256 preimage check)
        bytes32 computed = keccak256(abi.encodePacked(preimage));
        if (computed != sub.currentTip) {
            revert InvalidPreimage(sub.currentTip, computed);
        }

        // Advance one-time tip permanently (consumed preimage can never be replayed)
        sub.currentTip = preimage;
        sub.cyclesPaid += 1;
        sub.balance -= amount;
        sub.nextPullAt = uint64(block.timestamp) + sub.periodSeconds;

        token.safeTransfer(sub.merchant, amount);
        registry.recordSettlement(sub.merchant, amount);

        emit CyclePulled(subId, sub.merchant, sub.cyclesPaid, amount, preimage, sub.balance);
    }

    /// @notice Instant 1-transaction kill switch: permanently revokes subscription and sweeps unspent tUSD8 to payer.
    function revoke(bytes32 subId) external nonReentrant {
        Subscription storage sub = _subs[subId];
        if (sub.payer == address(0)) revert SubscriptionNotFound(subId);
        if (msg.sender != sub.payer) revert UnauthorizedPayer(msg.sender, sub.payer);
        if (sub.revoked) revert SubscriptionAlreadyRevoked(subId);

        sub.revoked = true;
        uint256 refund = sub.balance;
        sub.balance = 0;

        if (refund > 0) {
            token.safeTransfer(sub.payer, refund);
        }

        emit SubscriptionRevoked(subId, sub.payer, refund);
    }

    /// @notice Deterministic EIP-3009 nonce for creating `subId`.
    function authorizationNonce(bytes32 subId) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), "QRELAY_CREATE", subId));
    }

    /// @notice Deterministic EIP-3009 nonce for topping up `subId`.
    function topUpAuthorizationNonce(bytes32 subId, bytes32 topUpId) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), "QRELAY_TOPUP", subId, topUpId));
    }

    /// @notice Pure helper to verify a candidate preimage against a subscription's current tip.
    function verifyPreimage(bytes32 subId, bytes32 preimage) external view returns (bool) {
        Subscription storage sub = _subs[subId];
        if (sub.payer == address(0) || sub.revoked) return false;
        return keccak256(abi.encodePacked(preimage)) == sub.currentTip;
    }

    function getSubscription(bytes32 subId) external view returns (Subscription memory) {
        return _subs[subId];
    }

    function getPayerSubscriptions(address payer) external view returns (bytes32[] memory) {
        return _payerSubs[payer];
    }

    function getMerchantSubscriptions(address merchant) external view returns (bytes32[] memory) {
        return _merchantSubs[merchant];
    }

    function totalSubscriptions() external view returns (uint256) {
        return _allSubIds.length;
    }

    function subscriptionIdAt(uint256 index) external view returns (bytes32) {
        return _allSubIds[index];
    }

    function _create(address payer, CreateParams calldata p) private {
        if (payer == address(0) || p.merchant == address(0)) revert ZeroAddress();
        if (p.initialDeposit == 0 || p.maxPerPeriod == 0) revert ZeroAmount();
        if (p.hashRoot == bytes32(0) || p.maxCycles == 0 || p.expiresAt <= uint64(block.timestamp)) {
            revert InvalidParams();
        }
        if (_subs[p.subId].payer != address(0)) revert SubscriptionAlreadyExists(p.subId);
        if (!registry.isVerified(p.merchant)) revert MerchantNotVerified(p.merchant);

        _subs[p.subId] = Subscription({
            payer: payer,
            merchant: p.merchant,
            hashRoot: p.hashRoot,
            currentTip: p.hashRoot,
            maxPerPeriod: p.maxPerPeriod,
            balance: p.initialDeposit,
            periodSeconds: p.periodSeconds,
            nextPullAt: uint64(block.timestamp),
            expiresAt: p.expiresAt,
            maxCycles: p.maxCycles,
            cyclesPaid: 0,
            revoked: false,
            label: p.label
        });

        _payerSubs[payer].push(p.subId);
        _merchantSubs[p.merchant].push(p.subId);
        _allSubIds.push(p.subId);

        emit SubscriptionCreated(
            p.subId,
            payer,
            p.merchant,
            p.hashRoot,
            p.initialDeposit,
            p.maxPerPeriod,
            p.periodSeconds,
            p.maxCycles,
            p.expiresAt,
            p.label
        );
    }
}
