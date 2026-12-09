import { NextResponse } from "next/server";
import {
  BaseError,
  createPublicClient,
  createWalletClient,
  http,
  isAddress,
  isHex,
  parseSignature,
  type Address,
  type Hex,
} from "viem";
import { nonceManager, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { aevumTestnet, aevumFork, isAnvilAccount, localAnvil, qrelayAbi } from "@aevum-kit/aevum";

/**
 * QRelay Backend Gasless Relayer API (`/api/qrelay/relay`)
 *
 * Supports:
 * - GET  /api/qrelay/relay?chainId=44005  -> Relayer status + configured QRelay address
 * - POST /api/qrelay/relay { action: "create" | "pull" | "topUp", ... }
 *
 * Security rails:
 * - Only interacts with configured QRelay contract (no arbitrary forwarding)
 * - Simulates every call via `simulateContract` before spending relayer tQDAY gas
 * - Refuses public Anvil keys on real Aevum testnet (44005)
 * - Submits legacy (type 0) transactions required by QDay Aevum
 */
export const runtime = "nodejs";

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
      ? process.env.NEXT_PUBLIC_QRELAY_AEVUM
      : chainId === aevumFork.id
        ? process.env.NEXT_PUBLIC_QRELAY_FORK
        : process.env.NEXT_PUBLIC_QRELAY_LOCAL;
  return raw && isAddress(raw) ? raw : undefined;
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
    return fail("QRelay relayer is not configured for this network.", 503);
  }

  const transport = http();
  const publicClient = createPublicClient({ chain, transport });
  const walletClient = createWalletClient({ account, chain, transport });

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
            label: typeof label === "string" ? label : "QRelay Subscription",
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

      const call = {
        account,
        address: qrelayAddress,
        abi: qrelayAbi,
        functionName: "pull",
        args: [subId, BigInt(amount), preimage],
      } as const;

      await publicClient.simulateContract(call);
      const hash = await walletClient.writeContract({ ...call, type: "legacy" });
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
      return NextResponse.json({ hash, action: "topUp" });
    }

    return fail("Unknown action. Expected 'create', 'pull', or 'topUp'.");
  } catch (e) {
    const msg = e instanceof BaseError ? e.shortMessage || e.message : String(e);
    return fail(msg, 400);
  }
}
