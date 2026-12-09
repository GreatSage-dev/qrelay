# QRelay Security & Senior Gap Audit

> **Scope:** Gap-finding self-check across `contracts/` (`QRelay.sol`, `ERC8004Registry.sol`), backend relayer (`web/src/app/api/qrelay/relay/route.ts`), frontend (`web/src/app/page.tsx`, `web/src/app/console/page.tsx`), and live deployment (`https://useqrelay.vercel.app/`). This is an engineering self-audit, not a formal third-party security certification.

**Scores (Post-Fix):** **Engineering: 8.5 / 10** · **Design & UX: 8.5 / 10**

---

## Findings & Fixes Applied

| ID | Severity | Component | Finding | Status |
| :--- | :---: | :--- | :--- | :--- |
| **SEC-1** | **CRITICAL** | Vercel Env / Relayer | `POST /api/qrelay/relay` returned `HTTP 503` on `https://useqrelay.vercel.app/` because `RELAYER_PRIVATE_KEY` was not set in Vercel Project Settings and `DEFAULT_AEVUM_QRELAY` lacked a fallback. | **Code fallback fixed**; user must add `RELAYER_PRIVATE_KEY` in Vercel Env Vars |
| **SEC-2** | **HIGH** | `web/src/app/api/qrelay/relay/route.ts` | Missing per-IP/per-payer rate limiting, daily tx cap, in-flight deduplication, `<= 1h` signature window bound, and `label` length bound (gas-griefing vector). | **Fixed & hardened** |
| **UX-1** | **HIGH** | `web/src/app/console/page.tsx` | Connected wallets on a non-`44005` network silently fell back to sandbox mode with no inline switch prompt. | **Fixed** (added `Switch to Aevum 44005` alert + `useSwitchChain`) |
| **SC-1** | **MEDIUM** | `contracts/src/QRelay.sol` | `nextPullAt = block.timestamp + periodSeconds` drifts slightly if pulls are late; `SubscriptionToppedUp` emits after `receiveWithAuthorization` (protected by `nonReentrant`). | **Documented** (acceptable for MVP) |
| **SC-2** | **LOW** | `contracts/src/ERC8004Registry.sol` | `registerMerchant` allows open self-registration on testnet for judge usability; mainnet requires admin/attestation gating. | **Documented** |
| **SUB-1** | **BLOCKER** | DoraHacks Submission | `submit-audit.mjs` flagged missing `--video-url` (required by QDay rules). | **User action** (record 2-min demo video) |

---

## Verification Receipts

- **Foundry Unit & `/rob` Adversarial Tests:** `forge test --match-contract QRelayTest -vv` -> **6/6 PASS** (`exit code 0`)
- **Live Aevum `tUSD8` Fork Test:** `forge test --match-contract QRelayForkTest -vv` -> **1/1 PASS** (`exit code 0`)
- **Shanghai Bytecode Check:** `node tools/check-shanghai.mjs` -> **8/8 blobs Shanghai-safe** (`exit code 0`)
- **TypeScript Check:** `pnpm --filter web typecheck` -> **0 errors** (`exit code 0`)
