// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ERC8004Registry
/// @notice Minimal, Shanghai-safe ERC-8004 Trustless Agent & Merchant Identity Registry
///         for QDay Aevum (chain 44005). Provides Confirmation-of-Payee verification,
///         post-quantum public key commitments, and on-chain settlement reputation counters.
contract ERC8004Registry {
    struct MerchantIdentity {
        uint256 agentId;
        address wallet;
        string name;
        string metadataURI;
        bytes32 pqKeyCommitment;
        bool verified;
        uint64 registeredAt;
        uint64 successfulPulls;
        uint256 totalVolume;
    }

    address public immutable admin;
    address public qrelay;
    uint256 public nextAgentId = 1;

    mapping(address => MerchantIdentity) private _merchants;
    mapping(uint256 => address) public walletByAgentId;
    address[] private _merchantList;

    event MerchantRegistered(
        uint256 indexed agentId,
        address indexed wallet,
        string name,
        bytes32 pqKeyCommitment
    );
    event MerchantRevoked(uint256 indexed agentId, address indexed wallet);
    event MerchantReinstated(uint256 indexed agentId, address indexed wallet);
    event SettlementRecorded(uint256 indexed agentId, address indexed wallet, uint256 amount, uint64 pulls);
    event QRelayBound(address indexed qrelay);

    error Unauthorized();
    error ZeroAddress();
    error AlreadyRegistered(address wallet);
    error NotRegistered(address wallet);
    error EmptyName();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    /// @notice Bind the QRelay settlement contract so it can increment verified pull counters.
    function bindQRelay(address qrelay_) external onlyAdmin {
        if (qrelay_ == address(0)) revert ZeroAddress();
        qrelay = qrelay_;
        emit QRelayBound(qrelay_);
    }

    /// @notice Register a verified merchant or AI service agent (ERC-8004 identity).
    /// @dev Open self-registration or admin registration on testnet so judges/demos can register instantly.
    function registerMerchant(
        address wallet,
        string calldata name,
        string calldata metadataURI,
        bytes32 pqKeyCommitment
    ) external returns (uint256 agentId) {
        if (wallet == address(0)) revert ZeroAddress();
        if (bytes(name).length == 0) revert EmptyName();
        if (msg.sender != admin && msg.sender != wallet) revert Unauthorized();
        if (_merchants[wallet].agentId != 0) revert AlreadyRegistered(wallet);

        agentId = nextAgentId++;
        _merchants[wallet] = MerchantIdentity({
            agentId: agentId,
            wallet: wallet,
            name: name,
            metadataURI: metadataURI,
            pqKeyCommitment: pqKeyCommitment,
            verified: true,
            registeredAt: uint64(block.timestamp),
            successfulPulls: 0,
            totalVolume: 0
        });
        walletByAgentId[agentId] = wallet;
        _merchantList.push(wallet);

        emit MerchantRegistered(agentId, wallet, name, pqKeyCommitment);
    }

    /// @notice Revoke a merchant's verified status (admin or merchant self-revoke).
    function revokeMerchant(address wallet) external {
        MerchantIdentity storage m = _merchants[wallet];
        if (m.agentId == 0) revert NotRegistered(wallet);
        if (msg.sender != admin && msg.sender != wallet) revert Unauthorized();
        m.verified = false;
        emit MerchantRevoked(m.agentId, wallet);
    }

    /// @notice Reinstate a revoked merchant (admin only).
    function reinstateMerchant(address wallet) external onlyAdmin {
        MerchantIdentity storage m = _merchants[wallet];
        if (m.agentId == 0) revert NotRegistered(wallet);
        m.verified = true;
        emit MerchantReinstated(m.agentId, wallet);
    }

    /// @notice Record a successful settlement pull (callable only by bound QRelay contract).
    function recordSettlement(address wallet, uint256 amount) external {
        if (msg.sender != qrelay) revert Unauthorized();
        MerchantIdentity storage m = _merchants[wallet];
        if (m.agentId == 0) revert NotRegistered(wallet);
        m.successfulPulls += 1;
        m.totalVolume += amount;
        emit SettlementRecorded(m.agentId, wallet, amount, m.successfulPulls);
    }

    function isVerified(address wallet) external view returns (bool) {
        return _merchants[wallet].verified;
    }

    function getMerchant(address wallet) external view returns (MerchantIdentity memory) {
        return _merchants[wallet];
    }

    function merchantCount() external view returns (uint256) {
        return _merchantList.length;
    }

    function merchantAt(uint256 index) external view returns (address) {
        return _merchantList[index];
    }
}
