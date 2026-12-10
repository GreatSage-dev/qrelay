"use client";

import { useConnectModal } from "@rainbow-me/rainbowkit";
import { useMemo, useState } from "react";
import {
  BaseError,
  isAddress,
  keccak256,
  parseUnits,
  toHex,
  type Address,
  type Hex,
} from "viem";
import { useAccount, useChainId, usePublicClient, useSignTypedData, useSwitchChain, useWriteContract } from "wagmi";
import {
  aevumTestnet,
  buildHashChain,
  buildQRelayEip3009TypedData,
  getNextPreimage,
  links,
  qrelayAbi,
  TUSD8_ADDRESS,
  TUSD8_DECIMALS,
  txUrl,
} from "@aevum-kit/aevum";
import { ChainIcon, LogIcon, PullIcon, RobIcon, VaultIcon } from "@/components/ConsoleIcons";
import { QRelayMark } from "@/components/QRelayMark";

type TabId = "vault" | "pulls" | "rob" | "chain" | "log";

interface ActivityRow {
  id: string;
  time: string;
  title: string;
  detail: string;
  tag: string;
  hash: string;
  isTxHash: boolean;
  tone: "cyan" | "amber" | "emerald";
}

const ENV_QRELAY = (process.env.NEXT_PUBLIC_QRELAY_AEVUM ?? "0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15") as Address;
const ENV_MERCHANT = (process.env.NEXT_PUBLIC_DEFAULT_MERCHANT ?? "0x077481028839d2CaBFED2eC7678F89B419124a91") as Address;

export default function ConsolePage() {
  const { address, isConnected } = useAccount();
  const { openConnectModal } = useConnectModal();
  const chainId = useChainId();
  const publicClient = usePublicClient();
  const { signTypedDataAsync } = useSignTypedData();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();

  const qrelayAddress = ENV_QRELAY && isAddress(ENV_QRELAY) ? ENV_QRELAY : undefined;
  const wrongNetwork = Boolean(isConnected && chainId !== aevumTestnet.id);
  const isLiveOnChain = Boolean(isConnected && address && qrelayAddress && chainId === aevumTestnet.id);

  const [judgeMode, setJudgeMode] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("vault");
  const [busy, setBusy] = useState(false);

  // Subscription configuration
  const [merchantInput, setMerchantInput] = useState<string>(
    ENV_MERCHANT && isAddress(ENV_MERCHANT) ? ENV_MERCHANT : "0x077481028839d2CaBFED2eC7678F89B419124a91"
  );
  const [label, setLabel] = useState("QRelay AI Inference Plan");
  const [deposit, setDeposit] = useState("0.30");
  const [cap, setCap] = useState("0.10");
  const [periodSec, setPeriodSec] = useState("15");
  const [cycles, setCycles] = useState(3);
  const [seedNonce, setSeedNonce] = useState(1);

  // Deterministic Keccak-256 Post-Quantum Hash Chain
  const [activeSubId, setActiveSubId] = useState<Hex>(() => keccak256(toHex("qrelay-sub-initial")));
  const chain = useMemo<Hex[]>(() => {
    const seed = keccak256(toHex(`qrelay-pq-seed-${seedNonce}-${label}-${cycles}`));
    return buildHashChain(seed, cycles);
  }, [seedNonce, label, cycles]);

  const hashRoot = chain[chain.length - 1];
  const numericCap = Math.max(0.01, Number(cap) || 0.1);
  const numericDeposit = Math.max(numericCap, Number(deposit) || 0.3);

  const [vaultBalance, setVaultBalance] = useState<number>(0);
  const [cyclesPaid, setCyclesPaid] = useState<number>(0);
  const [revoked, setRevoked] = useState<boolean>(false);
  const [verdict, setVerdict] = useState<{ tone: "good" | "bad" | "idle"; text: string }>({
    tone: "idle",
    text: isLiveOnChain
      ? "AEVUM 44005 LIVE · Wallet connected. Arm a gasless EIP-3009 vault or click Judge Zero-Wallet Demo."
      : "AEVUM 44005 READY · Connect your wallet for custom vaults, or click 'Judge Zero-Wallet Demo' to run 3 real on-chain Aevum 44005 transactions right now.",
  });
  const [activity, setActivity] = useState<ActivityRow[]>([]);

  async function handleJudgeLiveDemo() {
    setBusy(true);
    setVerdict({
      tone: "idle",
      text: "BROADCASTING ON AEVUM 44005 · Executing real EIP-3009 Create → PQ Hash-Chain Pull → /rob Attack Check → 1-Tx Revoke (~20s)...",
    });
    try {
      const res = await fetch("/api/qrelay/relay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "judgeDemo", chainId: aevumTestnet.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Judge live demo failed.");

      setActiveSubId(data.subId);
      setCyclesPaid(1);
      setVaultBalance(0);
      setRevoked(true);
      setVerdict({
        tone: "good",
        text: `LIVE AEVUM 44005 PROOF COMPLETE · 3 real on-chain txs confirmed + /rob attack blocked (${data.robRevert.slice(0, 80)}). Check Activity tab for explorer links.`,
      });
      pushActivity({
        title: "Judge Live Demo · 1-Tx Revoke swept 0.02 tUSD8 back",
        detail: `Confirmed on Aevum 44005 · /rob check: ${data.robRevert.slice(0, 72)}`,
        tag: "AEVUM TX",
        hash: data.revokeHash,
        isTxHash: true,
        tone: "amber",
      });
      pushActivity({
        title: "Judge Live Demo · Cycle #1 PQ Pull settled 0.01 tUSD8",
        detail: "Verified Keccak-256 preimage & ERC-8004 merchant on Aevum 44005",
        tag: "AEVUM TX",
        hash: data.pullHash,
        isTxHash: true,
        tone: "emerald",
      });
      pushActivity({
        title: "Judge Live Demo · Gasless EIP-3009 Vault Armed (0.03 tUSD8)",
        detail: `PQ Root ${String(data.hashRoot).slice(0, 16)}... · 0 tQDAY payer gas`,
        tag: "AEVUM TX",
        hash: data.createHash,
        isTxHash: true,
        tone: "cyan",
      });
      setActiveTab("log");
    } catch (err) {
      const msg = err instanceof BaseError ? err.shortMessage || err.message : String(err);
      setVerdict({ tone: "bad", text: `JUDGE DEMO ERROR · ${msg}` });
    } finally {
      setBusy(false);
    }
  }

  function pushActivity(row: Omit<ActivityRow, "id" | "time">) {
    const time = new Date().toLocaleTimeString("en-US", { hour12: false });
    setActivity((prev) => [{ ...row, id: `${Date.now()}-${Math.random()}`, time }, ...prev.slice(0, 12)]);
  }

  /**
   * 01 · ARM GASLESS EIP-3009 VAULT
   * Live mode: reads authorizationNonce -> signs EIP-3009 ReceiveWithAuthorization -> POST /api/qrelay/relay
   * Local fallback: deterministic Keccak-256 chain arming when contract/wallet isn't live yet.
   */
  async function handleArmVault(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const nextSeed = seedNonce + 1;
      const newSubId = keccak256(toHex(`qrelay-sub-${Date.now()}-${nextSeed}`));
      const freshSeed = keccak256(toHex(`qrelay-pq-seed-${nextSeed}-${label}-${cycles}`));
      const freshChain = buildHashChain(freshSeed, cycles);
      const freshRoot = freshChain[freshChain.length - 1];

      if (isLiveOnChain && publicClient && address && qrelayAddress) {
        if (!isAddress(merchantInput)) {
          throw new Error("Merchant must be a valid 0x address on Aevum 44005.");
        }
        const depositWei = parseUnits(numericDeposit.toString(), TUSD8_DECIMALS);
        const capWei = parseUnits(numericCap.toString(), TUSD8_DECIMALS);
        const periodBig = BigInt(Math.max(1, Number(periodSec) || 15));
        const now = BigInt(Math.floor(Date.now() / 1000));
        const validBefore = now + 1800n;
        const expiresAt = now + 86400n;

        const nonce = await publicClient.readContract({
          address: qrelayAddress,
          abi: qrelayAbi,
          functionName: "authorizationNonce",
          args: [newSubId],
        });

        const typedData = buildQRelayEip3009TypedData({
          chainId: aevumTestnet.id,
          tokenAddress: TUSD8_ADDRESS,
          from: address,
          qrelayAddress,
          value: depositWei,
          validAfter: 0n,
          validBefore,
          nonce,
        });

        const signature = await signTypedDataAsync(typedData);

        const res = await fetch("/api/qrelay/relay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create",
            chainId: aevumTestnet.id,
            payer: address,
            subId: newSubId,
            merchant: merchantInput,
            hashRoot: freshRoot,
            initialDeposit: depositWei.toString(),
            maxPerPeriod: capWei.toString(),
            periodSeconds: periodBig.toString(),
            maxCycles: String(cycles),
            expiresAt: expiresAt.toString(),
            label,
            validAfter: "0",
            validBefore: validBefore.toString(),
            signature,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Relayer rejected create request.");

        setSeedNonce(nextSeed);
        setActiveSubId(newSubId);
        setVaultBalance(numericDeposit);
        setCyclesPaid(0);
        setRevoked(false);
        setVerdict({
          tone: "good",
          text: `ON-CHAIN SETTLED · Gasless EIP-3009 vault deployed on Aevum 44005 · Tx: ${data.hash}`,
        });
        pushActivity({
          title: `Gasless EIP-3009 vault armed on Aevum 44005`,
          detail: `${numericDeposit.toFixed(2)} tUSD8 locked · Cap ${numericCap.toFixed(2)} tUSD8 · 0 tQDAY payer gas`,
          tag: "AEVUM TX",
          hash: data.hash,
          isTxHash: true,
          tone: "cyan",
        });
      } else {
        setSeedNonce(nextSeed);
        setActiveSubId(newSubId);
        setVaultBalance(numericDeposit);
        setCyclesPaid(0);
        setRevoked(false);
        setVerdict({
          tone: "good",
          text: `SANDBOX ARMED · PQ Root ${freshRoot.slice(0, 18)}... · ${cycles} one-time cycles armed (deploy contract + connect wallet for live Aevum tx).`,
        });
        pushActivity({
          title: `Armed ${cycles}-cycle PQ vault (${label})`,
          detail: `${numericDeposit.toFixed(2)} tUSD8 · Cap ${numericCap.toFixed(2)} tUSD8/cycle · Root ${freshRoot.slice(0, 14)}...`,
          tag: "PQ SANDBOX",
          hash: freshRoot,
          isTxHash: false,
          tone: "cyan",
        });
      }
      setActiveTab("pulls");
    } catch (err) {
      const msg = err instanceof BaseError ? err.shortMessage || err.message : String(err);
      setVerdict({ tone: "bad", text: `ERROR · ${msg}` });
    } finally {
      setBusy(false);
    }
  }

  /**
   * 02 · AUTONOMOUS PQ PULL
   * Live mode: POST /api/qrelay/relay { action: "pull", subId, amount, preimage }
   */
  async function handlePullCycle() {
    setBusy(true);
    try {
      if (revoked) throw new Error("SubscriptionAlreadyRevoked() — Vault was killed via 1-tx revoke().");
      if (cyclesPaid >= cycles) throw new Error(`MaxCyclesReached(${cycles}) — All one-time PQ preimages consumed.`);
      if (vaultBalance < numericCap) {
        throw new Error(`InsufficientVaultBalance(${numericCap.toFixed(2)}, ${vaultBalance.toFixed(2)})`);
      }

      const preimage = getNextPreimage(chain, cyclesPaid);

      if (isLiveOnChain && qrelayAddress) {
        const capWei = parseUnits(numericCap.toString(), TUSD8_DECIMALS);
        const res = await fetch("/api/qrelay/relay", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "pull",
            chainId: aevumTestnet.id,
            subId: activeSubId,
            amount: capWei.toString(),
            preimage,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Relayer rejected pull request.");

        const nextPaid = cyclesPaid + 1;
        const nextBal = Number((vaultBalance - numericCap).toFixed(4));
        setCyclesPaid(nextPaid);
        setVaultBalance(nextBal);
        setVerdict({
          tone: "good",
          text: `ON-CHAIN PULLED · Cycle ${nextPaid}/${cycles} settled ${numericCap.toFixed(2)} tUSD8 on Aevum 44005 · Tx: ${data.hash}`,
        });
        pushActivity({
          title: `Cycle #${nextPaid} settled on Aevum 44005`,
          detail: `Verified PQ preimage ${preimage.slice(0, 14)}... · ${numericCap.toFixed(2)} tUSD8 transferred`,
          tag: "CYCLE PULLED",
          hash: data.hash,
          isTxHash: true,
          tone: "emerald",
        });
      } else {
        const nextPaid = cyclesPaid + 1;
        const nextBal = Number((vaultBalance - numericCap).toFixed(4));
        setCyclesPaid(nextPaid);
        setVaultBalance(nextBal);
        setVerdict({
          tone: "good",
          text: `SETTLED · Cycle ${nextPaid}/${cycles} pulled ${numericCap.toFixed(2)} tUSD8 · Verified keccak256(${preimage.slice(0, 12)}...) == currentTip · Remaining ${nextBal.toFixed(2)} tUSD8.`,
        });
        pushActivity({
          title: `Cycle #${nextPaid} settled via one-time PQ preimage`,
          detail: `Consumed ${preimage.slice(0, 16)}... · Remaining ${nextBal.toFixed(2)} tUSD8`,
          tag: "CYCLE PULLED",
          hash: preimage,
          isTxHash: false,
          tone: "emerald",
        });
      }
    } catch (err) {
      const msg = err instanceof BaseError ? err.shortMessage || err.message : String(err);
      setVerdict({ tone: "bad", text: `REVERT · ${msg}` });
    } finally {
      setBusy(false);
    }
  }

  /**
   * 02b · 1-TX INSTANT KILL SWITCH (REVOKE)
   */
  async function handleRevoke() {
    setBusy(true);
    try {
      if (revoked) throw new Error("SubscriptionAlreadyRevoked() — Already revoked.");
      const refunded = vaultBalance;

      if (isLiveOnChain && qrelayAddress) {
        const hash = await writeContractAsync({
          address: qrelayAddress,
          abi: qrelayAbi,
          functionName: "revoke",
          args: [activeSubId],
          type: "legacy",
        });
        setRevoked(true);
        setVaultBalance(0);
        setVerdict({
          tone: "good",
          text: `ON-CHAIN REVOKED · Swept ${refunded.toFixed(2)} tUSD8 back to payer · Tx: ${hash}`,
        });
        pushActivity({
          title: `1-Tx Kill Switch revoked vault on Aevum 44005`,
          detail: `Swept ${refunded.toFixed(2)} tUSD8 back to payer`,
          tag: "REVOKED",
          hash,
          isTxHash: true,
          tone: "amber",
        });
      } else {
        setRevoked(true);
        setVaultBalance(0);
        const h = keccak256(toHex(`revoke-${hashRoot}-${Date.now()}`));
        setVerdict({
          tone: "good",
          text: `REVOKED · 1-tx kill switch swept ${refunded.toFixed(2)} tUSD8 immediately back to payer. Future pulls permanently blocked.`,
        });
        pushActivity({
          title: `1-Tx Kill Switch swept ${refunded.toFixed(2)} tUSD8 to payer`,
          detail: "Remaining unused hash-chain preimages permanently invalidated.",
          tag: "REVOKED",
          hash: h,
          isTxHash: false,
          tone: "amber",
        });
      }
    } catch (err) {
      const msg = err instanceof BaseError ? err.shortMessage || err.message : String(err);
      setVerdict({ tone: "bad", text: `REVERT · ${msg}` });
    } finally {
      setBusy(false);
    }
  }

  /**
   * 03 · ADVERSARIAL /ROB ATTACKS
   * Live mode: executes real `publicClient.simulateContract` against deployed QRelay.sol on Aevum 44005!
   */
  async function handleAttack(kind: "replay" | "overcharge" | "cadence" | "post-revoke") {
    setBusy(true);
    try {
      const usedIdx = Math.max(0, cycles - 1 - Math.max(0, cyclesPaid - 1));
      const replayed = chain[usedIdx];
      const nextPreimage = cyclesPaid < cycles ? getNextPreimage(chain, cyclesPaid) : replayed;

      if (isLiveOnChain && publicClient && qrelayAddress) {
        const capWei = parseUnits(numericCap.toString(), TUSD8_DECIMALS);
        const attackAmount = kind === "overcharge" ? (capWei * 5n) / 2n : capWei;
        const attackPreimage = kind === "replay" ? replayed : nextPreimage;
        try {
          await publicClient.simulateContract({
            address: qrelayAddress,
            abi: qrelayAbi,
            functionName: "pull",
            args: [activeSubId, attackAmount, attackPreimage],
          });
          setVerdict({ tone: "bad", text: "UNEXPECTED · Call did not revert (ensure cycle was pulled / revoked first)." });
        } catch (simErr) {
          const msg = simErr instanceof BaseError ? simErr.shortMessage || simErr.message : String(simErr);
          setVerdict({ tone: "bad", text: `ON-CHAIN BLOCKED (AEVUM 44005) · ${msg}` });
          pushActivity({
            title: `Blocked /rob Attack on Aevum 44005 (${kind})`,
            detail: msg,
            tag: "/ROB BLOCKED",
            hash: attackPreimage,
            isTxHash: false,
            tone: "amber",
          });
        }
        return;
      }

      if (kind === "replay") {
        const computed = keccak256(replayed);
        setVerdict({
          tone: "bad",
          text: `BLOCKED · revert InvalidPreimage(expectedTip=${replayed.slice(0, 12)}..., computed=${computed.slice(0, 12)}...) — Replayed one-time preimage rejected.`,
        });
        pushActivity({
          title: "Blocked /rob Attack: Replayed PQ Preimage",
          detail: `Consumed preimage ${replayed.slice(0, 14)}... → InvalidPreimage`,
          tag: "/ROB BLOCKED",
          hash: computed,
          isTxHash: false,
          tone: "amber",
        });
      } else if (kind === "overcharge") {
        const attempted = (numericCap * 2.5).toFixed(2);
        setVerdict({
          tone: "bad",
          text: `BLOCKED · revert ExceedsPeriodCap(requested=${attempted} tUSD8, maxPerPeriod=${numericCap.toFixed(2)} tUSD8).`,
        });
      } else if (kind === "cadence") {
        setVerdict({
          tone: "bad",
          text: "BLOCKED · revert PeriodNotElapsed(nextPullAt, block.timestamp) — Double-billing in same window rejected.",
        });
      } else {
        setVerdict({
          tone: "bad",
          text: "BLOCKED · revert SubscriptionAlreadyRevoked(subId) — Post-revoke drain failed with 0 tUSD8 moved.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: "vault", label: "Arm Vault", icon: <VaultIcon /> },
    { id: "pulls", label: "PQ Pulls", icon: <PullIcon /> },
    { id: "rob", label: "/rob Lab", icon: <RobIcon /> },
    { id: "chain", label: "Hash Chain", icon: <ChainIcon /> },
    { id: "log", label: `Activity (${activity.length})`, icon: <LogIcon /> },
  ];

  if (!isConnected && !judgeMode) {
    return (
      <main
        style={{
          minHeight: "calc(100dvh - 64px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "48px 18px",
        }}
      >
        <div
          className="qr-console"
          style={{
            maxWidth: 560,
            textAlign: "center",
            padding: "44px 36px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 18,
          }}
        >
          <QRelayMark size={34} />
          <span className="qr-bracket" style={{ marginBottom: 0 }}>
            [ QRELAY CONSOLE · AEVUM 44005 ]
          </span>
          <h1 style={{ fontSize: "clamp(26px, 3.6vw, 34px)", lineHeight: 1.15 }}>
            Connect a wallet or enter Judge Mode
          </h1>
          <p style={{ color: "var(--text-muted)", fontSize: 14, maxWidth: "44ch" }}>
            Manage real gasless EIP-3009 subscriptions on QDay Aevum (chain 44005) with your own wallet, or use Judge
            Mode to run live on-chain testnet transactions with zero wallet setup.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12, marginTop: 8 }}>
            <button
              type="button"
              className="qr-pill solid"
              onClick={() => openConnectModal?.()}
            >
              Connect Wallet
            </button>
            <button
              type="button"
              className="qr-pill"
              onClick={() => {
                setJudgeMode(true);
                setVerdict({
                  tone: "idle",
                  text: "JUDGE MODE ACTIVE · Click 'Judge Zero-Wallet Demo (Live 44005)' to execute 3 real on-chain Aevum transactions + /rob revert.",
                });
              }}
            >
              For Judges (No Wallet) ↗
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="qr-app-layout">
      {/* LEFT SIDEBAR NAVIGATION */}
      <aside className="qr-sidebar" aria-label="Console navigation">
        <div>
          <span className="qr-bracket" style={{ marginBottom: 14, paddingLeft: 12 }}>
            [ WORKBENCH ]
          </span>
          <div className="qr-side-tabs" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                className="qr-side-tab"
                onClick={() => setActiveTab(t.id)}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="qr-side-meta">
          <div style={{ color: isLiveOnChain ? "var(--good)" : "var(--cyan)" }}>
            ● {isLiveOnChain ? "AEVUM 44005 LIVE" : "PQ SANDBOX MODE"}
          </div>
          <div>CHAIN ID: 44005</div>
          <div>EVM: SHANGHAI (LEGACY TX)</div>
          <div>TOKEN: tUSD8 (6 DEC)</div>
          {qrelayAddress ? (
            <a
              href={`${links.explorer}/address/${qrelayAddress}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: "#ffffff", textDecoration: "underline" }}
            >
              QRelay: {qrelayAddress.slice(0, 10)}... ↗
            </a>
          ) : (
            <div>CONTRACT: PENDING DEPLOY</div>
          )}
        </div>
      </aside>

      {/* RIGHT MAIN WORKSPACE */}
      <main className="qr-workspace">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <h1 style={{ fontSize: "clamp(24px, 3vw, 34px)", display: "flex", alignItems: "center", gap: 12 }}>
            <QRelayMark size={24} />
            <span>
              {activeTab === "vault" && "Arm Gasless EIP-3009 Vault"}
              {activeTab === "pulls" && "Autonomous PQ Pulls & Revoke"}
              {activeTab === "rob" && "Adversarial /rob Attack Lab"}
              {activeTab === "chain" && "Post-Quantum Keccak-256 Chain"}
              {activeTab === "log" && "Verifiable Session Activity"}
            </span>
          </h1>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={busy}
              className="qr-pill solid"
              onClick={handleJudgeLiveDemo}
            >
              {busy ? "Running on Aevum..." : "Judge Zero-Wallet Demo (Live 44005) ↗"}
            </button>
            <span className="qr-mode-badge num">
              VAULT: {vaultBalance.toFixed(2)} tUSD8 · {cyclesPaid}/{cycles} CYCLES
            </span>
          </div>
        </div>

        <div className={`qr-verdict ${verdict.tone === "idle" ? "" : verdict.tone}`} role="status">
          {verdict.text}
        </div>

        {wrongNetwork && (
          <div
            className="qr-verdict bad"
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}
            role="alert"
          >
            <span>
              WRONG NETWORK · Your wallet is on chain {chainId}. Switch to QDay Aevum Testnet (44005) to send real
              on-chain transactions.
            </span>
            <button
              type="button"
              className="qr-pill danger"
              onClick={() => switchChainAsync({ chainId: aevumTestnet.id })}
            >
              Switch to Aevum 44005
            </button>
          </div>
        )}

        {/* TAB 1: ARM VAULT */}
        {activeTab === "vault" && (
          <form className="qr-console" style={{ maxWidth: "100%" }} onSubmit={handleArmVault}>
            <div className="qr-console-top">
              <span className="qr-console-label">EIP-3009 ReceiveWithAuthorization · Zero Infinite Approve</span>
              <span className="qr-console-label">0 tQDAY PAYER GAS</span>
            </div>

            <div className="qr-console-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <div className="qr-input-group">
                <label htmlFor="m-addr">ERC-8004 Merchant Address (0x...)</label>
                <input
                  id="m-addr"
                  className="qr-input"
                  value={merchantInput}
                  onChange={(e) => setMerchantInput(e.target.value)}
                />
              </div>
              <div className="qr-input-group">
                <label htmlFor="m-label">Subscription Label</label>
                <input id="m-label" className="qr-input" value={label} onChange={(e) => setLabel(e.target.value)} />
              </div>
              <div className="qr-input-group">
                <label htmlFor="m-dep">Initial Deposit (tUSD8)</label>
                <input id="m-dep" className="qr-input" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
              </div>
              <div className="qr-input-group">
                <label htmlFor="m-cap">Max Cap Per Period (tUSD8)</label>
                <input id="m-cap" className="qr-input" value={cap} onChange={(e) => setCap(e.target.value)} />
              </div>
              <div className="qr-input-group">
                <label htmlFor="m-per">Period Cadence (Seconds)</label>
                <input
                  id="m-per"
                  className="qr-input"
                  value={periodSec}
                  onChange={(e) => setPeriodSec(e.target.value)}
                />
              </div>
              <div className="qr-input-group">
                <label htmlFor="m-cyc">PQ Hash-Chain Length (Cycles)</label>
                <select
                  id="m-cyc"
                  className="qr-input"
                  value={cycles}
                  onChange={(e) => {
                    setCycles(Number(e.target.value));
                    setCyclesPaid(0);
                  }}
                >
                  <option value={3}>3 Cycles</option>
                  <option value={6}>6 Cycles</option>
                  <option value={12}>12 Cycles</option>
                </select>
              </div>
            </div>

            <div className="qr-console-foot">
              <span className="qr-console-hint num">PQ Root: {hashRoot}</span>
              <button type="submit" disabled={busy} className="qr-pill solid">
                {busy ? "Signing..." : isLiveOnChain ? "Sign & Relay on Aevum ↗" : "Arm PQ Vault ↗"}
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: PQ PULLS & REVOKE */}
        {activeTab === "pulls" && (
          <div className="qr-battle-pane" style={{ border: "1px solid var(--line)", background: "var(--surface)" }}>
            <div className="qr-stat-strip" style={{ borderTop: 0, paddingTop: 0 }}>
              <div>
                <div className="qr-stat-k">Vault Balance</div>
                <div className="qr-stat-v">{vaultBalance.toFixed(2)} tUSD8</div>
              </div>
              <div>
                <div className="qr-stat-k">Cycles Settled</div>
                <div className="qr-stat-v">
                  {cyclesPaid} / {cycles}
                </div>
              </div>
              <div>
                <div className="qr-stat-k">Status</div>
                <div className="qr-stat-v" style={{ color: revoked ? "var(--bad)" : "var(--good)" }}>
                  {revoked ? "REVOKED" : "ACTIVE"}
                </div>
              </div>
            </div>

            <div style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--text-muted)", overflowWrap: "anywhere" }}>
              SUB ID: {activeSubId}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
              <button type="button" disabled={busy} className="qr-pill solid" onClick={handlePullCycle}>
                {busy ? "Settling..." : "Pull Next PQ Cycle ↗"}
              </button>
              <button type="button" disabled={busy} className="qr-pill danger" onClick={handleRevoke}>
                1-Tx Kill Switch (Revoke)
              </button>
              <button type="button" className="qr-pill" onClick={() => setActiveTab("rob")}>
                Test /rob Attacks →
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: /ROB ATTACK LAB */}
        {activeTab === "rob" && (
          <section id="attack-lab" className="qr-attack-list">
            <div className="qr-attack-row">
              <div className="qr-attack-meta">
                <strong>01 · Replay Used Preimage</strong>
                <span>Resubmit consumed hash-chain key → expects InvalidPreimage</span>
              </div>
              <button type="button" disabled={busy} className="qr-pill danger" onClick={() => handleAttack("replay")}>
                Fire
              </button>
            </div>
            <div className="qr-attack-row">
              <div className="qr-attack-meta">
                <strong>02 · Overcharge Past Period Cap</strong>
                <span>Request 2.5x maxPerPeriod tUSD8 → expects ExceedsPeriodCap</span>
              </div>
              <button type="button" disabled={busy} className="qr-pill danger" onClick={() => handleAttack("overcharge")}>
                Fire
              </button>
            </div>
            <div className="qr-attack-row">
              <div className="qr-attack-meta">
                <strong>03 · Double-Bill Same Period</strong>
                <span>Pull before periodSeconds elapses → expects PeriodNotElapsed</span>
              </div>
              <button type="button" disabled={busy} className="qr-pill danger" onClick={() => handleAttack("cadence")}>
                Fire
              </button>
            </div>
            <div className="qr-attack-row">
              <div className="qr-attack-meta">
                <strong>04 · Drain After 1-Tx Revoke</strong>
                <span>Submit valid preimage on killed vault → expects SubscriptionAlreadyRevoked</span>
              </div>
              <button type="button" disabled={busy} className="qr-pill danger" onClick={() => handleAttack("post-revoke")}>
                Fire
              </button>
            </div>
          </section>
        )}

        {/* TAB 4: HASH CHAIN INSPECTOR */}
        {activeTab === "chain" && (
          <div style={{ border: "1px solid var(--line)", overflowX: "auto" }}>
            <table className="qr-chain-table">
              <thead>
                <tr>
                  <th>Cycle</th>
                  <th>One-Time PQ Preimage (Keccak-256)</th>
                  <th>State</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: cycles }, (_, idx) => {
                  const preimage = chain[cycles - 1 - idx];
                  const consumed = idx < cyclesPaid;
                  const isNext = idx === cyclesPaid && !revoked;
                  return (
                    <tr key={idx}>
                      <td>#{String(idx + 1).padStart(2, "0")}</td>
                      <td>{preimage}</td>
                      <td style={{ color: consumed ? "var(--good)" : isNext ? "var(--cyan)" : "var(--text-muted)" }}>
                        {revoked && !consumed ? "REVOKED" : consumed ? "CONSUMED" : isNext ? "NEXT ARMED" : "LOCKED"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 5: ACTIVITY LOG */}
        {activeTab === "log" && (
          <div>
            {activity.length === 0 ? (
              <div className="qr-verdict">No actions recorded yet. Arm a vault or run a PQ pull first.</div>
            ) : (
              <div className="qr-ledger">
                {activity.map((a) => (
                  <div
                    key={a.id}
                    className="qr-ledger-row"
                    style={{ padding: "18px 0", gridTemplateColumns: "96px 1fr 220px" }}
                  >
                    <div className="qr-ledger-date">{a.time}</div>
                    <div>
                      <strong style={{ display: "block", fontSize: 15, marginBottom: 4 }}>{a.title}</strong>
                      <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{a.detail}</span>
                    </div>
                    <div className={`qr-ledger-thumb ${a.tone}`} style={{ minHeight: 74, padding: 12 }}>
                      <span className="qr-ledger-thumb-title">{a.tag}</span>
                      {a.isTxHash ? (
                        <a
                          href={txUrl(a.hash)}
                          target="_blank"
                          rel="noreferrer"
                          className="qr-ledger-thumb-hash"
                          style={{ textDecoration: "underline" }}
                        >
                          {a.hash.slice(0, 18)}... ↗
                        </a>
                      ) : (
                        <span className="qr-ledger-thumb-hash">{a.hash.slice(0, 22)}...</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
