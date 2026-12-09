"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { QRelayMark } from "./QRelayMark";

export function Header() {
  const pathname = usePathname();
  const isConsole = pathname.startsWith("/console");

  return (
    <header className="qr-header">
      <div className="qr-shell qr-header-inner">
        <Link href="/" className="qr-brand" aria-label="QRelay home">
          <QRelayMark size={22} />
          <span className="qr-brand-text">QRelay</span>
        </Link>

        <nav className="qr-nav" aria-label="Primary">
          <Link href="/" style={{ color: pathname === "/" ? "#ffffff" : undefined }}>
            Overview
          </Link>
          <a href="/#mechanics">Mechanics</a>
          <a href="/#hashchain">Hash Chain</a>
          <Link href="/console" style={{ color: isConsole ? "#ffffff" : undefined }}>
            Console
          </Link>
          <Link href="/console#attack-lab">/rob Lab</Link>
        </nav>

        <div className="qr-header-actions">
          {!isConsole ? (
            <Link href="/console" className="qr-pill">
              Launch Console
            </Link>
          ) : (
            <Link href="/" className="qr-pill">
              ← Overview
            </Link>
          )}
          <ConnectButton.Custom>
            {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
              const ready = mounted;
              const connected = ready && account && chain;
              return (
                <div aria-hidden={!ready}>
                  {!connected ? (
                    <button type="button" onClick={openConnectModal} className="qr-pill solid">
                      Connect
                    </button>
                  ) : chain.unsupported ? (
                    <button type="button" onClick={openChainModal} className="qr-pill danger">
                      Switch 44005
                    </button>
                  ) : (
                    <button type="button" onClick={openAccountModal} className="qr-pill">
                      {account.displayName}
                    </button>
                  )}
                </div>
              );
            }}
          </ConnectButton.Custom>
        </div>
      </div>
    </header>
  );
}
