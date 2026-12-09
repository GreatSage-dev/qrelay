import { keccak256, parseAbi, type Address, type Hex } from "viem";
import { TUSD8_ADDRESS, tusd8Domain } from "./contracts";

/**
 * Deterministic Post-Quantum Keccak-256 Hash-Chain generator.
 * chain[0] = seed (last cycle's preimage)
 * chain[N] = hashRoot (committed on-chain)
 * Cycle k (1..N) consumes chain[N - k].
 */
export function buildHashChain(seed: Hex, cycles: number): Hex[] {
  if (cycles < 1 || !Number.isInteger(cycles)) {
    throw new Error("cycles must be a positive integer");
  }
  const chain: Hex[] = new Array(cycles + 1);
  chain[0] = seed;
  for (let i = 1; i <= cycles; i++) {
    chain[i] = keccak256(chain[i - 1]);
  }
  return chain;
}

/** Returns the exact next one-time preimage for a subscription given `cyclesPaid`. */
export function getNextPreimage(chain: Hex[], cyclesPaid: number): Hex {
  const maxCycles = chain.length - 1;
  const idx = maxCycles - 1 - cyclesPaid;
  if (idx < 0 || idx >= chain.length) {
    throw new Error(`No preimage left for cyclesPaid=${cyclesPaid} (maxCycles=${maxCycles})`);
  }
  return chain[idx];
}

export const erc8004RegistryAbi = parseAbi([
  "function admin() view returns (address)",
  "function qrelay() view returns (address)",
  "function nextAgentId() view returns (uint256)",
  "function bindQRelay(address qrelay_)",
  "function registerMerchant(address wallet, string name, string metadataURI, bytes32 pqKeyCommitment) returns (uint256 agentId)",
  "function revokeMerchant(address wallet)",
  "function reinstateMerchant(address wallet)",
  "function isVerified(address wallet) view returns (bool)",
  "function getMerchant(address wallet) view returns ((uint256 agentId, address wallet, string name, string metadataURI, bytes32 pqKeyCommitment, bool verified, uint64 registeredAt, uint64 successfulPulls, uint256 totalVolume))",
  "function merchantCount() view returns (uint256)",
  "function merchantAt(uint256 index) view returns (address)",
  "event MerchantRegistered(uint256 indexed agentId, address indexed wallet, string name, bytes32 pqKeyCommitment)",
  "event MerchantRevoked(uint256 indexed agentId, address indexed wallet)",
  "event SettlementRecorded(uint256 indexed agentId, address indexed wallet, uint256 amount, uint64 pulls)",
]);

export const qrelayAbi = parseAbi([
  "function token() view returns (address)",
  "function registry() view returns (address)",
  "function createSubscription((bytes32 subId, address merchant, bytes32 hashRoot, uint256 initialDeposit, uint256 maxPerPeriod, uint64 periodSeconds, uint32 maxCycles, uint64 expiresAt, string label) params)",
  "function createSubscriptionWithAuthorization(address payer, (bytes32 subId, address merchant, bytes32 hashRoot, uint256 initialDeposit, uint256 maxPerPeriod, uint64 periodSeconds, uint32 maxCycles, uint64 expiresAt, string label) params, (uint256 validAfter, uint256 validBefore, uint8 v, bytes32 r, bytes32 s) auth)",
  "function topUpWithAuthorization(bytes32 subId, bytes32 topUpId, uint256 amount, (uint256 validAfter, uint256 validBefore, uint8 v, bytes32 r, bytes32 s) auth)",
  "function pull(bytes32 subId, uint256 amount, bytes32 preimage)",
  "function revoke(bytes32 subId)",
  "function authorizationNonce(bytes32 subId) view returns (bytes32)",
  "function topUpAuthorizationNonce(bytes32 subId, bytes32 topUpId) view returns (bytes32)",
  "function verifyPreimage(bytes32 subId, bytes32 preimage) view returns (bool)",
  "function getSubscription(bytes32 subId) view returns ((address payer, address merchant, bytes32 hashRoot, bytes32 currentTip, uint256 maxPerPeriod, uint256 balance, uint64 periodSeconds, uint64 nextPullAt, uint64 expiresAt, uint32 maxCycles, uint32 cyclesPaid, bool revoked, string label))",
  "function getPayerSubscriptions(address payer) view returns (bytes32[])",
  "function getMerchantSubscriptions(address merchant) view returns (bytes32[])",
  "function totalSubscriptions() view returns (uint256)",
  "function subscriptionIdAt(uint256 index) view returns (bytes32)",
  "event SubscriptionCreated(bytes32 indexed subId, address indexed payer, address indexed merchant, bytes32 hashRoot, uint256 initialDeposit, uint256 maxPerPeriod, uint64 periodSeconds, uint32 maxCycles, uint64 expiresAt, string label)",
  "event SubscriptionToppedUp(bytes32 indexed subId, address indexed payer, uint256 amount, uint256 newBalance)",
  "event CyclePulled(bytes32 indexed subId, address indexed merchant, uint32 indexed cycleIndex, uint256 amount, bytes32 newTip, uint256 remainingBalance)",
  "event SubscriptionRevoked(bytes32 indexed subId, address indexed payer, uint256 refundedAmount)",
  "error ZeroAddress()",
  "error ZeroAmount()",
  "error InvalidParams()",
  "error SubscriptionAlreadyExists(bytes32 subId)",
  "error SubscriptionNotFound(bytes32 subId)",
  "error UnauthorizedPayer(address caller, address expectedPayer)",
  "error MerchantNotVerified(address merchant)",
  "error SubscriptionAlreadyRevoked(bytes32 subId)",
  "error SubscriptionExpired(uint64 expiresAt, uint64 currentTime)",
  "error MaxCyclesReached(uint32 maxCycles)",
  "error PeriodNotElapsed(uint64 nextPullAt, uint64 currentTime)",
  "error ExceedsPeriodCap(uint256 requested, uint256 maxPerPeriod)",
  "error InsufficientVaultBalance(uint256 requested, uint256 available)",
  "error InvalidPreimage(bytes32 expectedTip, bytes32 computedHash)",
]);

export const RECEIVE_WITH_AUTHORIZATION_TYPES = {
  ReceiveWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export function buildQRelayEip3009TypedData(args: {
  chainId: number;
  tokenAddress?: Address;
  from: Address;
  qrelayAddress: Address;
  value: bigint;
  validAfter: bigint;
  validBefore: bigint;
  nonce: Hex;
}) {
  return {
    domain: tusd8Domain(args.chainId, args.tokenAddress ?? TUSD8_ADDRESS),
    types: RECEIVE_WITH_AUTHORIZATION_TYPES,
    primaryType: "ReceiveWithAuthorization" as const,
    message: {
      from: args.from,
      to: args.qrelayAddress,
      value: args.value,
      validAfter: args.validAfter,
      validBefore: args.validBefore,
      nonce: args.nonce,
    },
  };
}
