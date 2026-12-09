"use client";

import { useMemo, useState } from "react";
import { keccak256, toHex, type Hex } from "viem";
import { useAccount } from "wagmi";
import { buildHashChain, getNextPreimage, links, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { QRelayMark } from "@/components/QRelayMark";

interface ActivityRow {
  id: string;
  time: string;
  title: string;
  detail: string;
  tag: string;
  hash: string;
  tone: "cyan" | "amber" | "emerald";
}

export default function ConsolePage() {
  const { address, isConnected } = useAccount();

  const [merchantName, setMerchantName] = useState("QRelay AI Inference Node #1");
  const [deposit, setDeposit] = useState("30.00");
  const [cap, setCap] = useState("10.00");
  const [cycles, setCycles] = useState(12);
  const [seedNonce, setSeedNonce] = useState(1);

  const chain = useMemo<Hex[]>(() => {
    const seed = keccak256(toHex(`qrelay-console-seed-${seedNonce}-${merchantName}-${cycles}`));
    return buildHashChain(seed, cycles);
  }, [seedNonce, merchantName, cycles]);

  const hashRoot = chain[chain.length - 1];
  const numericCap = Math.max(0.01, Number(cap) || 10);
  const numericDeposit = Math.max(numericCap, Number(deposit) || 30);

  const [vaultBalance, setVaultBalance] = useState<number>(30);
  const [cyclesPaid, setCyclesPaid] = useState<number>(0);
  const [revoked, setRevoked] = useState<boolean>(false);
  const [verdict, setVerdict] = useState<{ tone: "good" | "bad" | "idle"; text: string }>({
    tone: "idle",
    text: "READY · Arm a gasless EIP-3009 subscription vault above, then run PQ pulls or fire /rob attacks below.",
  });

  const [activity, setActivity] = useState<ActivityRow[]>([]);

  function pushActivity(row: Omit<ActivityRow, "id" | "time">) {
    const time = new Date().toLocaleTimeString("en-US", { hour12: false });
    setActivity((prev) => [{ ...row, id: `${Date.now()}-${Math.random()}`, time }, ...prev.slice(0, 7)]);
  }

  function handleArmVault(e: React.FormEvent) {
    e.preventDefault();
    const nextSeed = seedNonce + 1;
    setSeedNonce(nextSeed);
    setVaultBalance(numericDeposit);
    setCyclesPaid(0);
    setRevoked(false);
    const freshSeed = keccak256(toHex(`qrelay-console-seed-${nextSeed}-${merchantName}-${cycles}`));
    const freshChain = buildHashChain(freshSeed, cycles);
    const freshRoot = freshChain[freshChain.length - 1];

    setVerdict({
      tone: "good",
      text: `ARMED · Gasless EIP-3009 vault funded (${numericDeposit.toFixed(2)} tUSD8) · PQ Root ${freshRoot.slice(0, 18)}... · ${cycles} one-time cycles ready.`,
    });
    pushActivity({
      title: `Armed gasless EIP-3009 vault for ${merchantName}`,
      detail: `${numericDeposit.toFixed(2)} tUSD8 locked · Cap ${numericCap.toFixed(2)} tUSD8/cycle · 0 tQDAY payer gas`,
      tag: isConnected ? "AEVUM 44005" : "PQ SANDBOX",
      hash: freshRoot,
      tone: "cyan",
    });
  }

  function handlePullCycle() {
    if (revoked) {
      setVerdict({ tone: "bad", text: "REVERT · SubscriptionAlreadyRevoked() — Vault was killed via 1-tx revoke()." });
      return;
    }
    if (cyclesPaid >= cycles) {
      setVerdict({ tone: "bad", text: `REVERT · MaxCyclesReached(${cycles}) — All PQ preimages consumed.` });
      return;
    }
    if (vaultBalance < numericCap) {
      setVerdict({
        tone: "bad",
        text: `REVERT · InsufficientVaultBalance(${numericCap.toFixed(2)}, ${vaultBalance.toFixed(2)}) — Top up gaslessly via EIP-3009.`,
      });
      return;
    }
    const preimage = getNextPreimage(chain, cyclesPaid);
    const nextPaid = cyclesPaid + 1;
    const nextBal = Number((vaultBalance - numericCap).toFixed(2));
    setCyclesPaid(nextPaid);
    setVaultBalance(nextBal);

    setVerdict({
      tone: "good",
      text: `SETTLED · Cycle ${nextPaid}/${cycles} pulled ${numericCap.toFixed(2)} tUSD8 · Verified keccak256(${preimage.slice(0, 12)}...) == currentTip · Remaining ${nextBal.toFixed(2)} tUSD8.`,
    });
    pushActivity({
      title: `Cycle #${nextPaid} settled via one-time PQ preimage`,
      detail: `${numericCap.toFixed(2)} tUSD8 sent to ${merchantName} · Tip advanced to ${preimage.slice(0, 14)}...`,
      tag: "CYCLE PULLED",
      hash: preimage,
      tone: "emerald",
    });
  }

  function handleRevoke() {
    if (revoked) {
      setVerdict({ tone: "bad", text: "REVERT · SubscriptionAlreadyRevoked() — Already revoked." });
      return;
    }
    const refunded = vaultBalance;
    setRevoked(true);
    setVaultBalance(0);
    setVerdict({
      tone: "good",
      text: `REVOKED · 1-tx kill switch swept ${refunded.toFixed(2)} tUSD8 immediately back to payer. Future pulls blocked.`,
    });
    pushActivity({
      title: `1-Tx Kill Switch swept ${refunded.toFixed(2)} tUSD8 to payer`,
      detail: "Remaining unused hash-chain preimages permanently invalidated.",
      tag: "REVOKED",
      hash: keccak256(toHex(`revoke-${hashRoot}-${Date.now()}`)),
      tone: "amber",
    });
  }

  function handleAttack(kind: "replay" | "overcharge" | "cadence" | "post-revoke") {
    if (kind === "replay") {
      const usedIdx = Math.max(0, cycles - 1 - Math.max(0, cyclesPaid - 1));
      const replayed = chain[usedIdx];
      const computed = keccak256(replayed);
      setVerdict({
        tone: "bad",
        text: `BLOCKED · revert InvalidPreimage(expectedTip=${replayed.slice(0, 12)}..., computed=${computed.slice(0, 12)}...) — Replayed one-time preimage rejected.`,
      });
      pushActivity({
        title: "Blocked /rob Attack: Replayed PQ Preimage",
        detail: `Submitted consumed preimage ${replayed.slice(0, 14)}... → InvalidPreimage`,
        tag: "/ROB BLOCKED",
        hash: computed,
        tone: "amber",
      });
      return;
    }
    if (kind === "overcharge") {
      const attempted = (numericCap * 2.5).toFixed(2);
      setVerdict({
        tone: "bad",
        text: `BLOCKED · revert ExceedsPeriodCap(requested=${attempted} tUSD8, maxPerPeriod=${numericCap.toFixed(2)} tUSD8).`,
      });
      return;
    }
    if (kind === "cadence") {
      setVerdict({
        tone: "bad",
        text: "BLOCKED · revert PeriodNotElapsed(nextPullAt, block.timestamp) — Double-billing in same window rejected.",
      });
      return;
    }
    setVerdict({
      tone: "bad",
      text: "BLOCKED · revert SubscriptionAlreadyRevoked(subId) — Post-revoke drain failed with 0 tUSD8 moved.",
    });
  }

  return (
    <main style={{ paddingTop: 44, paddingBottom: 96 }}>
      <div className="qr-shell" style={{ display: "flex", flexDirection: "column", gap: 40 }}>
        {/* Console Header */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
          <div>
            <span className="qr-bracket" style={{ marginBottom: 10 }}>
              [ QRELAY PROTOCOL CONSOLE ]
            </span>
            <h1 style={{ fontSize: "clamp(28px, 4vw, 40px)", display: "flex", alignItems: "center", gap: 12 }}>
              <QRelayMark size={28} />
              <span>Subscription &amp; /rob Workbench</span>
            </h1>
          </div>
          <span className="qr-mode-badge">
            {isConnected && address
              ? `AEVUM 44005 · ${address.slice(0, 6)}...${address.slice(-4)}`
              : "INTERACTIVE PQ SANDBOX · CHAIN 44005"}
          </span>
        </div>

        {/* Step 1: Arm Gasless Subscription Vault */}
        <form className="qr-console" style={{ maxWidth: "100%" }} onSubmit={handleArmVault}>
          <div className="qr-console-top">
            <span className="qr-console-label">01 · Arm Gasless EIP-3009 Vault</span>
            <span className="qr-console-label">tUSD8 · {TUSD8_ADDRESS.slice(0, 10)}...</span>
          </div>

          <div className="qr-console-grid">
            <div className="qr-input-group">
              <label htmlFor="c-merchant">ERC-8004 Merchant</label>
              <input
                id="c-merchant"
                className="qr-input"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
              />
            </div>
            <div className="qr-input-group">
              <label htmlFor="c-deposit">Deposit (tUSD8)</label>
              <input id="c-deposit" className="qr-input" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
            </div>
            <div className="qr-input-group">
              <label htmlFor="c-cap">Cap / Cycle</label>
              <input id="c-cap" className="qr-input" value={cap} onChange={(e) => setCap(e.target.value)} />
            </div>
            <div className="qr-input-group">
              <label htmlFor="c-cycles">PQ Cycles</label>
              <select
                id="c-cycles"
                className="qr-input"
                value={cycles}
                onChange={(e) => {
                  setCycles(Number(e.target.value));
                  setCyclesPaid(0);
                }}
              >
                <option value={3}>3</option>
                <option value={6}>6</option>
                <option value={12}>12</option>
              </select>
            </div>
          </div>

          <div className="qr-console-foot">
            <span className="qr-console-hint num">
              PQ Hash Root: {hashRoot} · Zero infinite approvals
            </span>
            <button type="submit" className="qr-pill solid">
              Arm Vault ↗
            </button>
          </div>
        </form>

        {/* Step 2: 50/50 Throttle Battle Lab */}
        <section id="attack-lab" className="qr-battle-grid">
          <div className="qr-battle-pane">
            <span className="qr-bracket" style={{ marginBottom: 0 }}>
              [ 02 · AUTONOMOUS GREEN PATH ]
            </span>
            <div className="qr-stat-strip">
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

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <button type="button" className="qr-pill solid" onClick={handlePullCycle}>
                Pull Next PQ Cycle ↗
              </button>
              <button type="button" className="qr-pill danger" onClick={handleRevoke}>
                1-Tx Kill Switch (Revoke)
              </button>
            </div>

            <div className={`qr-verdict ${verdict.tone === "idle" ? "" : verdict.tone}`} role="status">
              {verdict.text}
            </div>
          </div>

          <div className="qr-battle-pane">
            <span className="qr-bracket" style={{ marginBottom: 0 }}>
              [ 03 · ADVERSARIAL /ROB ATTACKS ]
            </span>
            <div className="qr-attack-list">
              <div className="qr-attack-row">
                <div className="qr-attack-meta">
                  <strong>Replay Used Preimage</strong>
                  <span>Resubmit consumed hash-chain key</span>
                </div>
                <button type="button" className="qr-pill danger" onClick={() => handleAttack("replay")}>
                  Fire
                </button>
              </div>
              <div className="qr-attack-row">
                <div className="qr-attack-meta">
                  <strong>Overcharge Past Cap</strong>
                  <span>Request 2.5x maxPerPeriod tUSD8</span>
                </div>
                <button type="button" className="qr-pill danger" onClick={() => handleAttack("overcharge")}>
                  Fire
                </button>
              </div>
              <div className="qr-attack-row">
                <div className="qr-attack-meta">
                  <strong>Double-Bill Same Period</strong>
                  <span>Pull before periodSeconds elapses</span>
                </div>
                <button type="button" className="qr-pill danger" onClick={() => handleAttack("cadence")}>
                  Fire
                </button>
              </div>
              <div className="qr-attack-row">
                <div className="qr-attack-meta">
                  <strong>Drain After Revoke</strong>
                  <span>Submit valid preimage on killed vault</span>
                </div>
                <button type="button" className="qr-pill danger" onClick={() => handleAttack("post-revoke")}>
                  Fire
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Step 3: Live Session Activity */}
        <section>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <span className="qr-bracket" style={{ marginBottom: 0 }}>
              [ LIVE SESSION LOG ]
            </span>
            <a href={links.explorer} target="_blank" rel="noreferrer" className="qr-pill">
              Aevum Explorer ↗
            </a>
          </div>
          {activity.length === 0 ? (
            <div className="qr-verdict">No session actions yet. Click &ldquo;Arm Vault&rdquo; or &ldquo;Pull Next PQ Cycle&rdquo; above.</div>
          ) : (
            <div className="qr-ledger">
              {activity.map((a) => (
                <div key={a.id} className="qr-ledger-row" style={{ padding: "20px 0", gridTemplateColumns: "110px 1fr 220px" }}>
                  <div className="qr-ledger-date">{a.time}</div>
                  <div>
                    <strong style={{ display: "block", fontSize: 15, marginBottom: 4 }}>{a.title}</strong>
                    <span style={{ fontSize: 13, color: "var(--text-muted)" }}>{a.detail}</span>
                  </div>
                  <div className={`qr-ledger-thumb ${a.tone}`} style={{ minHeight: 72, padding: 12 }}>
                    <span className="qr-ledger-thumb-title">{a.tag}</span>
                    <span className="qr-ledger-thumb-hash">{a.hash.slice(0, 22)}...</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
