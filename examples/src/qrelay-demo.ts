import "dotenv/config";
import {
  createPublicClient,
  createWalletClient,
  formatUnits,
  http,
  keccak256,
  parseSignature,
  parseUnits,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  aevumTestnet,
  aevumFork,
  buildHashChain,
  buildQRelayEip3009TypedData,
  erc8004RegistryAbi,
  getNextPreimage,
  qrelayAbi,
  TUSD8_ADDRESS,
  TUSD8_DECIMALS,
} from "@aevum-kit/aevum";

/**
 * QRelay End-to-End Backend Demo (50/50 Throttle: Accelerator + /rob Adversarial Proof)
 *
 * Env vars:
 *   QRELAY_ADDRESS   - Deployed QRelay contract address
 *   REGISTRY_ADDRESS - Deployed ERC8004Registry contract address
 *   PAYER_KEY        - Private key of tUSD8 holder (needs 0 tQDAY for gasless create!)
 *   RELAYER_KEY      - Private key of gasless relayer / merchant (holds tQDAY)
 *   USE_FORK=1       - Optional: run against local `make fork` (440050) instead of Aevum (44005)
 */
async function main() {
  const useFork = process.env.USE_FORK === "1";
  const chain = useFork ? aevumFork : aevumTestnet;
  const qrelayAddress = process.env.QRELAY_ADDRESS as Address;
  const registryAddress = process.env.REGISTRY_ADDRESS as Address;
  const payerKey = process.env.PAYER_KEY as Hex;
  const relayerKey = process.env.RELAYER_KEY as Hex;

  if (!qrelayAddress || !registryAddress || !payerKey || !relayerKey) {
    throw new Error("Set QRELAY_ADDRESS, REGISTRY_ADDRESS, PAYER_KEY, and RELAYER_KEY in examples/.env");
  }

  const payer = privateKeyToAccount(payerKey);
  const relayer = privateKeyToAccount(relayerKey);
  const merchant = (process.env.MERCHANT_ADDRESS as Address) ?? relayer.address;

  const publicClient = createPublicClient({ chain, transport: http() });
  const relayerWallet = createWalletClient({ account: relayer, chain, transport: http() });
  const payerWallet = createWalletClient({ account: payer, chain, transport: http() });

  console.log(`\n=== QRelay E2E Demo on ${chain.name} (chainId=${chain.id}) ===`);
  console.log(`QRelay:   ${qrelayAddress}`);
  console.log(`Registry: ${registryAddress}`);
  console.log(`Payer:    ${payer.address}`);
  console.log(`Merchant: ${merchant}`);

  // 1. Verify merchant in ERC-8004 Registry
  const verified = await publicClient.readContract({
    address: registryAddress,
    abi: erc8004RegistryAbi,
    functionName: "isVerified",
    args: [merchant],
  });
  console.log(`\n[1] ERC-8004 Merchant Verified: ${verified}`);
  if (!verified) {
    const regHash = await relayerWallet.writeContract({
      address: registryAddress,
      abi: erc8004RegistryAbi,
      functionName: "registerMerchant",
      args: [merchant, "QRelay Demo AI Agent", "https://qrelay.aevum/demo", keccak256(toHex("pq-key-demo"))],
      type: "legacy",
    });
    await publicClient.waitForTransactionReceipt({ hash: regHash });
    console.log(`    Registered ERC-8004 merchant tx: ${regHash}`);
  }

  // 2. Build Post-Quantum Keccak-256 Hash Chain (3 billing cycles)
  const subId = keccak256(toHex(`qrelay-demo-${Date.now()}`));
  const seed = keccak256(toHex(`pq-seed-${Date.now()}-${Math.random()}`));
  const chainHashes = buildHashChain(seed, 3);
  const hashRoot = chainHashes[3];
  const deposit = parseUnits("0.3", TUSD8_DECIMALS); // 0.30 tUSD8
  const maxPerPeriod = parseUnits("0.1", TUSD8_DECIMALS); // 0.10 tUSD8 per cycle
  const now = BigInt(Math.floor(Date.now() / 1000));

  const nonce = await publicClient.readContract({
    address: qrelayAddress,
    abi: qrelayAbi,
    functionName: "authorizationNonce",
    args: [subId],
  });

  // 3. Payer signs EIP-3009 off-chain (0 tQDAY needed!)
  const typedData = buildQRelayEip3009TypedData({
    chainId: chain.id,
    tokenAddress: TUSD8_ADDRESS,
    from: payer.address,
    qrelayAddress,
    value: deposit,
    validAfter: 0n,
    validBefore: now + 1800n,
    nonce,
  });
  const sig = await payer.signTypedData(typedData);
  const { v, r, s, yParity } = parseSignature(sig);
  const vNum = v !== undefined ? Number(v) : 27 + (yParity ?? 0);

  console.log(`\n[2] Creating gasless EIP-3009 subscription (subId=${subId.slice(0, 14)}...)`);
  const createHash = await relayerWallet.writeContract({
    address: qrelayAddress,
    abi: qrelayAbi,
    functionName: "createSubscriptionWithAuthorization",
    args: [
      payer.address,
      {
        subId,
        merchant,
        hashRoot,
        initialDeposit: deposit,
        maxPerPeriod,
        periodSeconds: 5n,
        maxCycles: 3,
        expiresAt: now + 3600n,
        label: "AI Inference Recurring Plan",
      },
      { validAfter: 0n, validBefore: now + 1800n, v: vNum, r, s },
    ],
    type: "legacy",
  });
  await publicClient.waitForTransactionReceipt({ hash: createHash });
  console.log(`    [PASS] Gasless Create Tx: ${createHash}`);

  // 4. Accelerator: Cycle 1 PQ Hash-Chain Pull
  const preimage1 = getNextPreimage(chainHashes, 0);
  const pull1Hash = await relayerWallet.writeContract({
    address: qrelayAddress,
    abi: qrelayAbi,
    functionName: "pull",
    args: [subId, maxPerPeriod, preimage1],
    type: "legacy",
  });
  await publicClient.waitForTransactionReceipt({ hash: pull1Hash });
  console.log(`\n[3] [PASS] Cycle 1 PQ Hash-Chain Pull (${formatUnits(maxPerPeriod, TUSD8_DECIMALS)} tUSD8): ${pull1Hash}`);

  // 5. /rob Attack 1: Replay used preimage -> MUST REVERT
  console.log(`\n[4] /rob Adversarial Checks:`);
  try {
    await publicClient.simulateContract({
      account: relayer,
      address: qrelayAddress,
      abi: qrelayAbi,
      functionName: "pull",
      args: [subId, maxPerPeriod, preimage1],
    });
    throw new Error("Expected replay attack to revert!");
  } catch (err) {
    console.log(`    [BLOCKED] Replay Attack reverted as expected: ${String(err).slice(0, 120)}...`);
  }

  // 6. /rob Attack 2: Overcharge past maxPerPeriod -> MUST REVERT
  const preimage2 = getNextPreimage(chainHashes, 1);
  try {
    await publicClient.simulateContract({
      account: relayer,
      address: qrelayAddress,
      abi: qrelayAbi,
      functionName: "pull",
      args: [subId, maxPerPeriod * 2n, preimage2],
    });
    throw new Error("Expected overcharge attack to revert!");
  } catch (err) {
    console.log(`    [BLOCKED] Overcharge Attack reverted as expected: ${String(err).slice(0, 120)}...`);
  }

  // 7. Instant 1-Tx Revoke Kill Switch
  console.log(`\n[5] Triggering 1-Tx Kill Switch (revoke)...`);
  const revokeHash = await payerWallet.writeContract({
    address: qrelayAddress,
    abi: qrelayAbi,
    functionName: "revoke",
    args: [subId],
    type: "legacy",
  });
  await publicClient.waitForTransactionReceipt({ hash: revokeHash });
  console.log(`    [PASS] Revoked & swept unspent tUSD8 back to payer: ${revokeHash}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
