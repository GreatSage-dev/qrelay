// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockUSD8} from "../src/mocks/MockUSD8.sol";
import {ERC8004Registry} from "../src/ERC8004Registry.sol";
import {QRelay} from "../src/QRelay.sol";

contract QRelayTest is Test {
    MockUSD8 internal token;
    ERC8004Registry internal registry;
    QRelay internal qrelay;

    uint256 internal payerPk = 0xA11CE;
    address internal payer;
    address internal merchant = makeAddr("merchant");
    address internal attacker = makeAddr("attacker");
    address internal relayer = makeAddr("relayer");

    bytes32 internal constant RECEIVE_WITH_AUTHORIZATION_TYPEHASH = keccak256(
        "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );

    function setUp() public {
        payer = vm.addr(payerPk);
        token = new MockUSD8();
        registry = new ERC8004Registry();
        qrelay = new QRelay(token, registry);
        registry.bindQRelay(address(qrelay));

        registry.registerMerchant(
            merchant,
            "Anthropic Inference Node #4",
            "https://qrelay.aevum/agents/4",
            keccak256("pq-pubkey-merchant-4")
        );

        token.mint(payer, 1_000_000_000); // 1,000 tUSD8 (6 decimals)
    }

    function _buildHashChain(bytes32 seed, uint256 length) internal pure returns (bytes32[] memory chain) {
        chain = new bytes32[](length + 1);
        chain[0] = seed;
        for (uint256 i = 1; i <= length; i++) {
            chain[i] = keccak256(abi.encodePacked(chain[i - 1]));
        }
    }

    function _signEIP3009(
        uint256 pk,
        address from,
        address to,
        uint256 value,
        uint256 validAfter,
        uint256 validBefore,
        bytes32 nonce
    ) internal view returns (QRelay.AuthSig memory auth) {
        bytes32 structHash = keccak256(
            abi.encode(RECEIVE_WITH_AUTHORIZATION_TYPEHASH, from, to, value, validAfter, validBefore, nonce)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        auth = QRelay.AuthSig({validAfter: validAfter, validBefore: validBefore, v: v, r: r, s: s});
    }

    function _defaultParams(bytes32 subId, bytes32 root, uint64 period, string memory label)
        internal
        view
        returns (QRelay.CreateParams memory)
    {
        return QRelay.CreateParams({
            subId: subId,
            merchant: merchant,
            hashRoot: root,
            initialDeposit: 30_000_000,
            maxPerPeriod: 10_000_000,
            periodSeconds: period,
            maxCycles: 3,
            expiresAt: uint64(block.timestamp + 3600),
            label: label
        });
    }

    function test_GaslessCreateAnd3CycleHashChainPulls() public {
        bytes32 subId = keccak256("sub-agent-api-001");
        bytes32[] memory chain = _buildHashChain(keccak256("super-secret-pq-seed"), 3);
        QRelay.CreateParams memory params = _defaultParams(subId, chain[3], 60, "Claude Inference API");

        QRelay.AuthSig memory auth = _signEIP3009(
            payerPk,
            payer,
            address(qrelay),
            params.initialDeposit,
            0,
            block.timestamp + 300,
            qrelay.authorizationNonce(subId)
        );

        // Relayer submits gaslessly on behalf of payer (payer needs 0 tQDAY)
        vm.prank(relayer);
        qrelay.createSubscriptionWithAuthorization(payer, params, auth);

        assertEq(token.balanceOf(address(qrelay)), params.initialDeposit);

        // Cycle 1: submit chain[2] (hash(chain[2]) == chain[3] == root)
        vm.prank(relayer);
        qrelay.pull(subId, 8_000_000, chain[2]); // variable billing under cap (8 <= 10)
        assertEq(token.balanceOf(merchant), 8_000_000);

        // Cycle 2 after period elapsed: submit chain[1]
        vm.warp(block.timestamp + 60);
        vm.prank(merchant);
        qrelay.pull(subId, 10_000_000, chain[1]);
        assertEq(token.balanceOf(merchant), 18_000_000);

        // Cycle 3 after period elapsed: submit chain[0]
        vm.warp(block.timestamp + 60);
        vm.prank(merchant);
        qrelay.pull(subId, 10_000_000, chain[0]);
        assertEq(token.balanceOf(merchant), 28_000_000);

        ERC8004Registry.MerchantIdentity memory m = registry.getMerchant(merchant);
        assertEq(m.successfulPulls, 3);
        assertEq(m.totalVolume, 28_000_000);
    }

    function test_Attack1_ReplayPreimageReverts() public {
        bytes32 subId = keccak256("sub-replay-test");
        bytes32[] memory chain = _buildHashChain(keccak256("seed-replay"), 3);

        vm.startPrank(payer);
        token.approve(address(qrelay), 30_000_000);
        qrelay.createSubscription(_defaultParams(subId, chain[3], 10, "Replay Test"));
        vm.stopPrank();

        // Cycle 1 succeeds
        qrelay.pull(subId, 10_000_000, chain[2]);

        // Attacker waits for period and replays chain[2] -> MUST REVERT
        vm.warp(block.timestamp + 10);
        vm.prank(attacker);
        vm.expectRevert(
            abi.encodeWithSelector(
                QRelay.InvalidPreimage.selector, chain[2], keccak256(abi.encodePacked(chain[2]))
            )
        );
        qrelay.pull(subId, 10_000_000, chain[2]);
    }

    function test_Attack2_OverchargeCapReverts() public {
        bytes32 subId = keccak256("sub-overcharge-test");
        bytes32[] memory chain = _buildHashChain(keccak256("seed-overcharge"), 3);

        vm.startPrank(payer);
        token.approve(address(qrelay), 30_000_000);
        qrelay.createSubscription(_defaultParams(subId, chain[3], 10, "Cap Test"));
        vm.stopPrank();

        // Merchant tries to pull 15 tUSD8 when cap is 10 tUSD8 -> MUST REVERT
        vm.prank(merchant);
        vm.expectRevert(abi.encodeWithSelector(QRelay.ExceedsPeriodCap.selector, 15_000_000, 10_000_000));
        qrelay.pull(subId, 15_000_000, chain[2]);
    }

    function test_Attack3_DoubleBillBeforePeriodReverts() public {
        bytes32 subId = keccak256("sub-cadence-test");
        bytes32[] memory chain = _buildHashChain(keccak256("seed-cadence"), 3);

        vm.startPrank(payer);
        token.approve(address(qrelay), 30_000_000);
        qrelay.createSubscription(_defaultParams(subId, chain[3], 300, "Cadence Test"));
        vm.stopPrank();

        qrelay.pull(subId, 10_000_000, chain[2]);

        // Even with valid next preimage chain[1], pulling before 300s MUST REVERT
        vm.expectRevert(
            abi.encodeWithSelector(
                QRelay.PeriodNotElapsed.selector, uint64(block.timestamp + 300), uint64(block.timestamp)
            )
        );
        qrelay.pull(subId, 10_000_000, chain[1]);
    }

    function test_Attack4_InstantRevokeSweepsAndBlocksFuturePulls() public {
        bytes32 subId = keccak256("sub-revoke-test");
        bytes32[] memory chain = _buildHashChain(keccak256("seed-revoke"), 3);

        vm.startPrank(payer);
        token.approve(address(qrelay), 30_000_000);
        qrelay.createSubscription(_defaultParams(subId, chain[3], 10, "Revoke Test"));
        vm.stopPrank();

        qrelay.pull(subId, 10_000_000, chain[2]);
        uint256 payerBefore = token.balanceOf(payer);

        // Payer hits 1-tx kill switch -> sweeps 20 tUSD8 back immediately
        vm.prank(payer);
        qrelay.revoke(subId);
        assertEq(token.balanceOf(payer), payerBefore + 20_000_000);
        assertEq(token.balanceOf(address(qrelay)), 0);

        // Merchant tries to pull next cycle with valid preimage -> MUST REVERT
        vm.warp(block.timestamp + 10);
        vm.prank(merchant);
        vm.expectRevert(abi.encodeWithSelector(QRelay.SubscriptionAlreadyRevoked.selector, subId));
        qrelay.pull(subId, 10_000_000, chain[1]);
    }

    function test_Attack5_RevokedERC8004MerchantBlocked() public {
        bytes32 subId = keccak256("sub-erc8004-test");
        bytes32[] memory chain = _buildHashChain(keccak256("seed-8004"), 3);

        vm.startPrank(payer);
        token.approve(address(qrelay), 30_000_000);
        qrelay.createSubscription(_defaultParams(subId, chain[3], 10, "ERC8004 Test"));
        vm.stopPrank();

        // Admin revokes compromised merchant in ERC-8004 registry
        registry.revokeMerchant(merchant);

        vm.prank(merchant);
        vm.expectRevert(abi.encodeWithSelector(QRelay.MerchantNotVerified.selector, merchant));
        qrelay.pull(subId, 10_000_000, chain[2]);
    }
}
