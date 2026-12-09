"use client";

import Link from "next/link";
import { useMemo } from "react";
import { keccak256, toHex } from "viem";
import { buildHashChain, links, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { HashChainStarburst } from "@/components/HashChainStarburst";
import { QRelayMark } from "@/components/QRelayMark";
import { ScrollReveal } from "@/components/ScrollReveal";

const PROOF_RECEIPTS = [
  {
    id: "proof-1",
    date: "DEC 09, 2026",
    title: "Gasless EIP-3009 subscription vault armed on Aevum 44005 (0 tQDAY)",
    summary:
      "Locked 0.30 tUSD8 with a Keccak-256 post-quantum hash-chain root on QRelay.sol (0xd921...fA15) via EIP-3009 ReceiveWithAuthorization.",
    tag: "AEVUM 44005 TX",
    hash: "0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d",
    tone: "cyan" as const,
  },
  {
    id: "proof-2",
    date: "DEC 09, 2026",
    title: "Cycle #1 post-quantum hash-chain pull settled 0.10 tUSD8 on-chain",
    summary:
      "Verified keccak256(preimage) == currentTip natively on Shanghai EVM and settled 0.10 tUSD8 to ERC-8004 verified merchant.",
    tag: "POST-QUANTUM PULL",
    hash: "0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033",
    tone: "emerald" as const,
  },
  {
    id: "proof-3",
    date: "DEC 09, 2026",
    title: "1-Tx Kill Switch revoked vault & swept 0.20 tUSD8 back to payer",
    summary:
      "Executed QRelay.revoke(subId) on Aevum 44005, returning all unspent tUSD8 immediately and blocking future preimage pulls.",
    tag: "1-TX REVOKE",
    hash: "0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4",
    tone: "amber" as const,
  },
];

export default function LandingPage() {
  const demoChain = useMemo(() => {
    const seed = keccak256(toHex("qrelay-landing-starburst-seed-v1"));
    return buildHashChain(seed, 12);
  }, []);

  return (
    <main>
      {/* SECTION 1: PURE SCULPTURAL VOLUMETRIC HERO (00:00 - 00:02) */}
      <section className="qr-hero">
        <div className="qr-hero-beam" aria-hidden="true" />

        <div className="qr-shell qr-hero-stage">
          <h1 className="qr-hero-wordmark">QRelay</h1>

          <Link
            href="/console"
            className="qr-console"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              padding: "22px 24px",
              cursor: "pointer",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span className="qr-console-label">Post-Quantum Recurring Stablecoin Rail</span>
              <span style={{ color: "var(--text-2)", fontSize: 16 }}>
                Authorize 12 gasless tUSD8 billing cycles with one hash-chain root...
              </span>
            </div>
            <span className="qr-circle-go" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M3 8H13M13 8L8.5 3.5M13 8L8.5 12.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="square"
                />
              </svg>
            </span>
          </Link>
        </div>

        <div className="qr-shell qr-hero-bottom">
          <a href="#mechanics" className="qr-scroll-arrow" aria-label="Scroll to mechanics">
            ↓
          </a>
          <p className="qr-hero-summary">
            Post-quantum recurring tUSD8 subscriptions on QDay Aevum. Zero infinite ERC-20 approvals, gasless EIP-3009
            funding, ERC-8004 merchant verification, and instant 1-tx cancellation.
          </p>
          <div className="qr-hero-ctas">
            <Link href="/console" className="qr-pill solid">
              Launch Console ↗
            </Link>
            <Link href="/console#attack-lab" className="qr-pill">
              Open /rob Lab
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 2: 3-COLUMN CORNER-DOT ARCHITECTURAL GRID (00:04 - 00:09) */}
      <section id="mechanics" className="qr-section">
        <div className="qr-shell">
          <span className="qr-bracket">[ MECHANICS ]</span>
          <h2 className="qr-h2">Recurring payments without blind trust</h2>

          <div className="qr-cols-3">
            <ScrollReveal direction="diag-left" delayMs={0}>
              <article className="qr-col">
                <span className="qr-corner-dot tl" aria-hidden="true" />
                <span className="qr-corner-dot tr" aria-hidden="true" />
                <span className="qr-corner-dot bl" aria-hidden="true" />
                <span className="qr-corner-dot br" aria-hidden="true" />
                <div>
                  <h3>Gasless EIP-3009 Vault</h3>
                  <p>
                    Payers sign one ReceiveWithAuthorization message off-chain. Relayers fund the tUSD8 vault on Aevum
                    with zero tQDAY required from the subscriber.
                  </p>
                </div>
                <div className="qr-wireframe" aria-hidden="true">
                  <svg width="210" height="140" viewBox="0 0 210 140" fill="none">
                    <rect x="20" y="20" width="170" height="100" rx="8" stroke="rgba(255,255,255,0.28)" />
                    <line x1="20" y1="48" x2="190" y2="48" stroke="rgba(255,255,255,0.14)" />
                    <path d="M44 82H128M128 82L116 72M128 82L116 92" stroke="#60f2ff" strokeWidth="1.5" />
                    <circle cx="156" cy="82" r="10" stroke="rgba(255,255,255,0.45)" />
                  </svg>
                </div>
                <div className="qr-col-foot">
                  <Link href="/console" className="qr-pill">
                    Open Console ↗
                  </Link>
                </div>
              </article>
            </ScrollReveal>

            <ScrollReveal direction="up" delayMs={100}>
              <article className="qr-col">
                <span className="qr-corner-dot tl" aria-hidden="true" />
                <span className="qr-corner-dot tr" aria-hidden="true" />
                <span className="qr-corner-dot bl" aria-hidden="true" />
                <span className="qr-corner-dot br" aria-hidden="true" />
                <div>
                  <h3>Keccak-256 PQ Chain</h3>
                  <p>
                    Every billing cycle consumes a single one-time hash preimage verified natively on Shanghai EVM.
                    Quantum key recovery cannot forge future cycles.
                  </p>
                </div>
                <div className="qr-wireframe" aria-hidden="true">
                  <svg width="210" height="140" viewBox="0 0 210 140" fill="none">
                    <rect x="24" y="54" width="32" height="32" stroke="rgba(255,255,255,0.22)" />
                    <rect x="89" y="54" width="32" height="32" stroke="#ffffff" />
                    <rect x="154" y="54" width="32" height="32" stroke="rgba(96,242,255,0.75)" />
                    <line x1="56" y1="70" x2="89" y2="70" stroke="rgba(255,255,255,0.3)" strokeDasharray="3 3" />
                    <line x1="121" y1="70" x2="154" y2="70" stroke="#60f2ff" />
                  </svg>
                </div>
                <div className="qr-col-foot">
                  <a href="#hashchain" className="qr-pill">
                    Inspect Chain ↗
                  </a>
                </div>
              </article>
            </ScrollReveal>

            <ScrollReveal direction="diag-right" delayMs={200}>
              <article className="qr-col">
                <span className="qr-corner-dot tl" aria-hidden="true" />
                <span className="qr-corner-dot tr" aria-hidden="true" />
                <span className="qr-corner-dot bl" aria-hidden="true" />
                <span className="qr-corner-dot br" aria-hidden="true" />
                <div>
                  <h3>ERC-8004 Payee Gate</h3>
                  <p>
                    Funds settle exclusively to verified ERC-8004 merchant identities under strict period caps, with a
                    1-transaction kill switch that sweeps unspent tUSD8 home.
                  </p>
                </div>
                <div className="qr-wireframe" aria-hidden="true">
                  <svg width="210" height="140" viewBox="0 0 210 140" fill="none">
                    <polygon points="105,18 168,52 168,108 105,126 42,108 42,52" stroke="rgba(255,255,255,0.24)" />
                    <path d="M84 72L98 86L128 56" stroke="#3dd68c" strokeWidth="1.8" />
                  </svg>
                </div>
                <div className="qr-col-foot">
                  <Link href="/console#attack-lab" className="qr-pill">
                    Test /rob ↗
                  </Link>
                </div>
              </article>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* SECTION 3: CURSOR-REACTIVE POST-QUANTUM STARBURST (00:10 - 00:18) */}
      <HashChainStarburst chain={demoChain} cyclesPaid={3} maxPerPeriod="10.00" />

      {/* SECTION 4: MID-PAGE COPPER SPOTLIGHT CTA (00:19 - 00:21) */}
      <section className="qr-spotlight">
        <div className="qr-spotlight-glow" aria-hidden="true" />
        <div className="qr-shell">
          <ScrollReveal direction="right">
            <div className="qr-spotlight-head" style={{ marginBottom: 0 }}>
              <h2 className="qr-spotlight-title">
                <QRelayMark size={32} />
                <span>QRelay Console</span>
              </h2>
              <p className="qr-spotlight-sub" style={{ marginBottom: 28 }}>
                Arm a gasless EIP-3009 subscription vault, step through one-time post-quantum pulls, and fire live /rob
                replay and overcharge attacks against QRelay.sol.
              </p>
              <div style={{ display: "flex", justifyContent: "center", gap: 12, flexWrap: "wrap" }}>
                <Link href="/console" className="qr-pill solid">
                  Open Console ↗
                </Link>
                <Link href="/console#attack-lab" className="qr-pill">
                  Fire /rob Attacks ↗
                </Link>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* SECTION 5: EDITORIAL RECEIPT LEDGER (00:22 - 00:28) */}
      <section id="receipts" className="qr-section">
        <div className="qr-shell">
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div>
              <span className="qr-bracket">[ VERIFICATION ]</span>
              <h2 className="qr-h2" style={{ marginBottom: 32 }}>
                Built for Aevum 44005
              </h2>
            </div>
            <a href={links.explorer} target="_blank" rel="noreferrer" className="qr-pill" style={{ marginBottom: 36 }}>
              Explore Aevum ↗
            </a>
          </div>

          <div className="qr-ledger">
            {PROOF_RECEIPTS.map((r, idx) => (
              <ScrollReveal key={r.id} direction={idx % 2 === 0 ? "left" : "right"} delayMs={idx * 70}>
                <article className="qr-ledger-row">
                  <div className="qr-ledger-date">{r.date}</div>
                  <div className="qr-ledger-body">
                    <div>
                      <h3>{r.title}</h3>
                      <p>{r.summary}</p>
                    </div>
                    <div className="qr-ledger-foot">
                      <span className="qr-ledger-tag">{r.tag}</span>
                      <Link href="/console" className="qr-pill">
                        Inspect
                      </Link>
                    </div>
                  </div>
                  <div className={`qr-ledger-thumb ${r.tone}`}>
                    <span className="qr-ledger-thumb-title">{r.tag}</span>
                    <span className="qr-ledger-thumb-hash">{r.hash}</span>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: MINIMAL 4-COL FOOTER + AMBER HORIZON GLOW (00:29 - 00:32) */}
      <footer className="qr-footer">
        <div className="qr-footer-horizon" aria-hidden="true" />
        <div className="qr-shell">
          <div className="qr-footer-grid">
            <div>
              <h4>Protocol</h4>
              <ul>
                <li><Link href="/console">Subscription Console</Link></li>
                <li><a href="#mechanics">EIP-3009 Vault</a></li>
                <li><a href="#hashchain">PQ Hash-Chain</a></li>
                <li><Link href="/console#attack-lab">/rob Attack Lab</Link></li>
              </ul>
            </div>
            <div>
              <h4>Contracts</h4>
              <ul>
                <li><span>QRelay.sol (Shanghai)</span></li>
                <li><span>ERC8004Registry.sol</span></li>
                <li><span>7/7 Foundry Tests Passing</span></li>
                <li><span>Relayer: /api/qrelay/relay</span></li>
              </ul>
            </div>
            <div>
              <h4>Aevum Testnet</h4>
              <ul>
                <li><span>Chain ID: 44005</span></li>
                <li><a href={links.explorer} target="_blank" rel="noreferrer">Block Explorer</a></li>
                <li><a href={links.faucetWeb} target="_blank" rel="noreferrer">Testnet Faucet</a></li>
                <li><span>Token: tUSD8 (6 dec)</span></li>
              </ul>
            </div>
            <div>
              <h4>Resources</h4>
              <ul>
                <li><a href={links.docs} target="_blank" rel="noreferrer">QDay Docs</a></li>
                <li><a href="https://github.com/qday-io/aevum-starter-kit" target="_blank" rel="noreferrer">Aevum Starter Kit</a></li>
                <li><a href="https://dorahacks.io/hackathon/qday/detail" target="_blank" rel="noreferrer">Aevum Challenge #1</a></li>
              </ul>
            </div>
          </div>

          <div className="qr-footer-credit">
            <span>QRelay · Post-Quantum Recurring Stablecoin Rail for QDay Aevum</span>
            <span>Based on Aevum Starter Kit (MIT, PQA Labs)</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
