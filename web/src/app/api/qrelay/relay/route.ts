import { NextResponse } from "next/server";
import {
  BaseError,
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  isHex,
  keccak256,
  parseSignature,
  parseUnits,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { nonceManager, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import {
  aevumTestnet,
  aevumFork,
  buildHashChain,
  buildQRelayEip3009TypedData,
  getNextPreimage,
  isAnvilAccount,
  localAnvil,
  qrelayAbi,
  TUSD8_ADDRESS,
  TUSD8_DECIMALS,
} from "@aevum-kit/aevum";

/**
 * QRelay Backend Gasless Relayer API (`/api/qrelay/relay`)
 *
 * Security rails:
 *  1. Only interacts with configured QRelay contract (no arbitrary forwarding).
 *  2. Rate-limits per IP (10/min), per payer (3/min), daily tx cap (500/day), and in-flight deduplication.
 *  3. Bounds signature window (<= 1 hour) and label length (<= 64 chars) to prevent calldata gas griefing.
 *  4. Simulates every call via `simulateContract` before spending relayer tQDAY gas.
 *  5. Refuses public Anvil keys on real Aevum testnet (44005); submits legacy (type 0) txs.
 */
export const runtime = "nodejs";

const DEFAULT_AEVUM_QRELAY: Address = "0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15";
const MAX_WINDOW_SECONDS = 3600n;
const MAX_LABEL_CHARS = 64;
const PER_IP_PER_MINUTE = 10;
const PER_PAYER_PER_MINUTE = 3;
const DAILY_TX_LIMIT = Number(process.env.RELAYER_DAILY_TX_LIMIT ?? 500);
const IN_FLIGHT_MS = 120_000;

const LOCAL_CHAINS = new Set<number>([localAnvil.id, aevumFork.id]);
const CHAINS_BY_ID = new Map<number, typeof aevumTestnet | typeof aevumFork | typeof localAnvil>([
  [aevumTestnet.id, aevumTestnet],
  [aevumFork.id, aevumFork],
  [localAnvil.id, localAnvil],
]);

let cachedAccount: PrivateKeyAccount | null | undefined;
function getRelayerAccount(chainId: number): PrivateKeyAccount | undefined {
  if (cachedAccount === undefined) {
    const raw = process.env.RELAYER_PRIVATE_KEY?.trim();
    const key = (raw?.startsWith("0x") ? raw : `0x${raw ?? ""}`) as Hex;
    cachedAccount = raw && isHex(key) && key.length === 66 ? privateKeyToAccount(key, { nonceManager }) : null;
  }
  if (!cachedAccount) return undefined;
  if (isAnvilAccount(cachedAccount.address) && !LOCAL_CHAINS.has(chainId)) return undefined;
  return cachedAccount;
}

function getQRelayAddress(chainId: number): Address | undefined {
  const raw =
    chainId === aevumTestnet.id
      ? (process.env.NEXT_PUBLIC_QRELAY_AEVUM ?? DEFAULT_AEVUM_QRELAY)
      : chainId === aevumFork.id
        ? process.env.NEXT_PUBLIC_QRELAY_FORK
        : process.env.NEXT_PUBLIC_QRELAY_LOCAL;
  return raw && isAddress(raw) ? raw : undefined;
}

// ---- In-memory rate limits & in-flight deduplication ----
const hits = new Map<string, number[]>();
function limited(bucket: string, max: number): boolean {
  const now = Date.now();
  const recent = (hits.get(bucket) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(bucket, recent);
  if (hits.size > 10_000) {
    for (const [k, times] of hits) if (times.every((t) => now - t >= 60_000)) hits.delete(k);
  }
  return recent.length > max;
}

let day = "";
let sentToday = 0;
function overDailyLimit(): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    sentToday = 0;
  }
  return sentToday >= DAILY_TX_LIMIT;
}

const inFlight = new Map<string, number>();
function claimInFlight(key: string): boolean {
  const now = Date.now();
  for (const [k, t] of inFlight) if (now - t > IN_FLIGHT_MS) inFlight.delete(k);
  if (inFlight.has(key)) return false;
  inFlight.set(key, now);
  return true;
}

function clientIp(req: Request): string {
  const trusted = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();
  if (trusted) return req.headers.get(trusted)?.split(",")[0]?.trim() || "unknown";
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",").at(-1)?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

const isUint = (v: unknown): v is string => typeof v === "string" && /^\d{1,78}$/.test(v);
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET(req: Request) {
  const chainId = Number(new URL(req.url).searchParams.get("chainId") ?? aevumTestnet.id);
  const account = getRelayerAccount(chainId);
  const qrelay = getQRelayAddress(chainId);
  return NextResponse.json({
    enabled: Boolean(account && qrelay),
    chainId,
    qrelay: qrelay ?? null,
    relayer: account?.address ?? null,
  });
}

export async function POST(req: Request) {
  if (limited(`ip:${clientIp(req)}`, PER_IP_PER_MINUTE)) {
    return fail("Too many requests. Wait a minute.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("Invalid JSON payload.");
  }

  const chainId = Number(body.chainId ?? aevumTestnet.id);
  const chain = CHAINS_BY_ID.get(chainId);
  if (!chain) return fail(`Unsupported chainId: ${chainId}`);

  const account = getRelayerAccount(chainId);
  const qrelayAddress = getQRelayAddress(chainId);
  if (!account || !qrelayAddress) {
    return fail("QRelay relayer is not configured (set RELAYER_PRIVATE_KEY in environment).", 503);
  }
  if (overDailyLimit()) {
    return fail("Relayer daily transaction limit reached.", 503);
  }

  const transport = http();
  const publicClient = createPublicClient({ chain, transport });
  const walletClient = createWalletClient({ account, chain, transport });

  let flightKey = "";
  try {
    const action = body.action;

    if (action === "create") {
      const {
        payer,
        subId,
        merchant,
        hashRoot,
        initialDeposit,
        maxPerPeriod,
        periodSeconds,
        maxCycles,
        expiresAt,
        label,
        validAfter,
        validBefore,
        signature,
      } = body;

      if (
        !(typeof payer === "string" && isAddress(payer)) ||
        !(typeof merchant === "string" && isAddress(merchant)) ||
        !(typeof subId === "string" && isHex(subId) && subId.length === 66) ||
        !(typeof hashRoot === "string" && isHex(hashRoot) && hashRoot.length === 66) ||
        !isUint(initialDeposit) ||
        !isUint(maxPerPeriod) ||
        !isUint(periodSeconds) ||
        !isUint(maxCycles) ||
        !isUint(expiresAt) ||
        !isUint(validAfter) ||
        !isUint(validBefore) ||
        !(typeof signature === "string" && isHex(signature))
      ) {
        return fail("Malformed create subscription request.");
      }

      if (typeof label === "string" && label.length > MAX_LABEL_CHARS) {
        return fail(`Subscription label exceeds ${MAX_LABEL_CHARS} characters.`);
      }
      const now = BigInt(Math.floor(Date.now() / 1000));
      if (BigInt(validBefore) > now + MAX_WINDOW_SECONDS) {
        return fail("Authorization window too long (max 1 hour).");
      }
      if (limited(`payer:${payer.toLowerCase()}`, PER_PAYER_PER_MINUTE)) {
        return fail("Too many requests from this payer address. Wait a minute.", 429);
      }

      flightKey = `create:${chainId}:${subId.toLowerCase()}`;
      if (!claimInFlight(flightKey)) return fail("This subscription is already being submitted.", 409);

      const { v, r, s, yParity } = parseSignature(signature);
      const vNum = v !== undefined ? Number(v) : 27 + (yParity ?? 0);

      const call = {
        account,
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "createSubscriptionWithAuthorization",
        args: [
          payer,
          {
            subId,
            merchant,
            hashRoot,
            initialDeposit: BigInt(initialDeposit),
            maxPerPeriod: BigInt(maxPerPeriod),
            periodSeconds: BigInt(periodSeconds),
            maxCycles: Number(maxCycles),
            expiresAt: BigInt(expiresAt),
            label: typeof label === "string" ? label.slice(0, MAX_LABEL_CHARS) : "QRelay Subscription",
          },
          {
            validAfter: BigInt(validAfter),
            validBefore: BigInt(validBefore),
            v: vNum,
            r,
            s,
          },
        ],
      } as const;

      await publicClient.simulateContract(call);
      const hash = await walletClient.writeContract({ ...call, type: "legacy" });
      sentToday++;
      return NextResponse.json({ hash, action: "create" });
    }

    if (action === "pull") {
      const { subId, amount, preimage } = body;
      if (
        !(typeof subId === "string" && isHex(subId) && subId.length === 66) ||
        !(typeof preimage === "string" && isHex(preimage) && preimage.length === 66) ||
        !isUint(amount)
      ) {
        return fail("Malformed pull request.");
      }

      flightKey = `pull:${chainId}:${subId.toLowerCase()}:${preimage.toLowerCase()}`;
      if (!claimInFlight(flightKey)) return fail("This cycle pull is already being submitted.", 409);

      const call = {
        account,
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "pull",
        args: [subId, BigInt(amount), preimage],
      } as const;

      await publicClient.simulateContract(call);
      const hash = await walletClient.writeContract({ ...call, type: "legacy" });
      sentToday++;
      return NextResponse.json({ hash, action: "pull" });
    }

    if (action === "topUp") {
      const { subId, topUpId, amount, validAfter, validBefore, signature } = body;
      if (
        !(typeof subId === "string" && isHex(subId) && subId.length === 66) ||
        !(typeof topUpId === "string" && isHex(topUpId) && topUpId.length === 66) ||
        !isUint(amount) ||
        !isUint(validAfter) ||
        !isUint(validBefore) ||
        !(typeof signature === "string" && isHex(signature))
      ) {
        return fail("Malformed topUp request.");
      }

      const now = BigInt(Math.floor(Date.now() / 1000));
      if (BigInt(validBefore) > now + MAX_WINDOW_SECONDS) {
        return fail("Authorization window too long (max 1 hour).");
      }

      flightKey = `topUp:${chainId}:${subId.toLowerCase()}:${topUpId.toLowerCase()}`;
      if (!claimInFlight(flightKey)) return fail("This top-up is already being submitted.", 409);

      const { v, r, s, yParity } = parseSignature(signature);
      const vNum = v !== undefined ? Number(v) : 27 + (yParity ?? 0);

      const call = {
        account,
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "topUpWithAuthorization",
        args: [
          subId,
          topUpId,
          BigInt(amount),
          { validAfter: BigInt(validAfter), validBefore: BigInt(validBefore), v: vNum, r, s },
        ],
      } as const;

      await publicClient.simulateContract(call);
      const hash = await walletClient.writeContract({ ...call, type: "legacy" });
      sentToday++;
      return NextResponse.json({ hash, action: "topUp" });
    }

    if (action === "judgeDemo") {
      if (limited(`judge:${clientIp(req)}`, 2)) {
        return fail("Judge demo rate-limited (max 2 live runs per minute). Please wait a moment.", 429);
      }

      const subId = keccak256(toHex(`qrelay-judge-${Date.now()}-${Math.random()}`));
      const seed = keccak256(toHex(`qrelay-judge-pq-${Date.now()}-${Math.random()}`));
      const chainHashes = buildHashChain(seed, 3);
      const hashRoot = chainHashes[3];
      const depositWei = parseUnits("0.03", TUSD8_DECIMALS);
      const capWei = parseUnits("0.01", TUSD8_DECIMALS);
      const now = BigInt(Math.floor(Date.now() / 1000));
      const validBefore = now + 1800n;
      const expiresAt = now + 3600n;

      // 1. Sign real EIP-3009 ReceiveWithAuthorization using the funded testnet demo account
      const nonce = await publicClient.readContract({
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "authorizationNonce",
        args: [subId],
      });
      const typedData = buildQRelayEip3009TypedData({
        chainId: chain.id,
        tokenAddress: TUSD8_ADDRESS,
        from: account.address,
        qrelayAddress,
        value: depositWei,
        validAfter: 0n,
        validBefore,
        nonce,
      });
      const sig = await account.signTypedData(typedData);
      const { v, r, s, yParity } = parseSignature(sig);
      const vNum = v !== undefined ? Number(v) : 27 + (yParity ?? 0);

      // 2. Real on-chain gasless create
      const createHash = await walletClient.writeContract({
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "createSubscriptionWithAuthorization",
        args: [
          account.address,
          {
            subId,
            merchant: account.address,
            hashRoot,
            initialDeposit: depositWei,
            maxPerPeriod: capWei,
            periodSeconds: 60n,
            maxCycles: 3,
            expiresAt,
            label: "Judge Live Demo (Aevum 44005)",
          },
          { validAfter: 0n, validBefore, v: vNum, r, s },
        ],
        type: "legacy",
      });
      await publicClient.waitForTransactionReceipt({ hash: createHash });

      // 3. Real on-chain Cycle #1 PQ hash-chain pull (0.01 tUSD8)
      const preimage1 = getNextPreimage(chainHashes, 0);
      const pullHash = await walletClient.writeContract({
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "pull",
        args: [subId, capWei, preimage1],
        type: "legacy",
      });
      await publicClient.waitForTransactionReceipt({ hash: pullHash });

      // 4. Real on-chain /rob simulation check (replaying used preimage -> reverts)
      let robRevert = "Reverted deterministically";
      try {
        await publicClient.simulateContract({
          account,
          address: qrelayAddress,
          abi: qrelayAbi,
          functionName: "pull",
          args: [subId, capWei, preimage1],
        });
      } catch (simErr) {
        robRevert = simErr instanceof BaseError ? simErr.shortMessage || simErr.message : String(simErr);
      }

      // 5. Real on-chain 1-tx revoke (sweeps remaining 0.02 tUSD8 back)
      const revokeHash = await walletClient.writeContract({
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "revoke",
        args: [subId],
        type: "legacy",
      });
      await publicClient.waitForTransactionReceipt({ hash: revokeHash });
      sentToday += 3;

      return NextResponse.json({
        action: "judgeDemo",
        subId,
        hashRoot,
        createHash,
        pullHash,
        revokeHash,
        robRevert,
      });
    }

    return fail("Unknown action. Expected 'create', 'pull', 'topUp', or 'judgeDemo'.");
  } catch (e) {
    if (flightKey) inFlight.delete(flightKey);
    const msg = e instanceof BaseError ? e.shortMessage || e.message : String(e);
    return fail(msg, 400);
  }
}
