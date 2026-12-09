# QRelay

**Post-quantum recurring `tUSD8` subscriptions on QDay Aevum: authorize 12 billing cycles with one hash-chain root, zero infinite approvals, and instant 1-tx cancellation.**

> **The Problem:** `EIP-3009` is single-use, and infinite `ERC-20 approve(max)` is the #1 wallet drainer in Web3. Neither humans nor AI agents can run recurring `tUSD8` subscriptions safely without blind trust.
> **The Fix:** Payers fund a `QRelay` vault **gaslessly via EIP-3009** (`0 tQDAY`) and commit **one Keccak-256 hash-chain root (`H^N(seed)`)**. Each cycle, the `ERC-8004` verified merchant/agent reveals the next one-time preimage to pull up to `maxPerPeriod`. Payers can revoke in **1 transaction** to sweep all unspent `tUSD8` home immediately.

---

## Live Proof on QDay Aevum Testnet (`chainId = 44005`)

| Artifact | Address / Hash | Explorer |
| :--- | :--- | :--- |
| **`QRelay.sol`** (Shanghai EVM) | `0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15` | [View Contract](https://explorer-test.qday.info/address/0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15) |
| **`ERC8004Registry.sol`** | `0x7661555c82Ed3068b8116348bc7840bb76d563b7` | [View Registry](https://explorer-test.qday.info/address/0x7661555c82Ed3068b8116348bc7840bb76d563b7) |
| **`tUSD8`** (6 decimals, EIP-3009) | `0x456569838f1d43009A91ebA4263147Afd7233483` | [View Token](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **Gasless Create Tx** (`0.30 tUSD8`, `0 tQDAY`) | `0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d` | [View Tx](https://explorer-test.qday.info/tx/0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d) |
| **Cycle 1 PQ Pull Tx** (`0.10 tUSD8`) | `0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033` | [View Tx](https://explorer-test.qday.info/tx/0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033) |
| **1-Tx Kill Switch (`revoke`)** (`0.20 tUSD8` swept) | `0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4` | [View Tx](https://explorer-test.qday.info/tx/0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4) |

---

## How It Works (50/50 Throttle)

```mermaid
flowchart LR
  P["Payer (0 tQDAY)"] -->|"1. Sign EIP-3009 + H^N(seed)"| R["/api/qrelay/relay"]
  R -->|"2. createSubscriptionWithAuthorization"| Q["QRelay.sol (Shanghai)"]
  M["ERC-8004 Merchant / AI Agent"] -->|"3. pull(subId, amount, preimage)"| Q
  Q -->|"4. Verify keccak256(preimage) == tip & ERC-8004"| T["Transfer tUSD8"]
  P -->|"5. revoke(subId) in 1 tx"| Q
```

1. **Autonomous Green Path:** Gasless EIP-3009 funding + `<30k` gas Keccak-256 preimage pulls bounded by `maxPerPeriod`, `periodSeconds`, `expiresAt`, and `ERC8004Registry.isVerified(merchant)`.
2. **Adversarial `/rob` Brake (5/5 Reverts Tested):**
   * **Replay Used Preimage** → reverts `InvalidPreimage`
   * **Overcharge Past Cap** → reverts `ExceedsPeriodCap`
   * **Double-Bill Same Period** → reverts `PeriodNotElapsed`
   * **Pull After 1-Tx Revoke** → reverts `SubscriptionAlreadyRevoked`
   * **Unverified / Revoked Merchant** → reverts `MerchantNotVerified`

---

## Turnkey Quickstart

### 1. Contracts, Fork Tests & Shanghai Check
```bash
cd contracts
forge test --match-contract QRelayTest -vv                 # 6/6 unit + /rob adversarial tests
forge test --match-contract QRelayForkTest -vv             # 1/1 live Aevum tUSD8 fork test
cd .. && node tools/check-shanghai.mjs                     # 8/8 bytecode blobs Shanghai-safe
```

### 2. Web App & Gasless Relayer
Set `web/.env.local`:
```env
NEXT_PUBLIC_NETWORKS=aevum
NEXT_PUBLIC_QRELAY_AEVUM=0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15
NEXT_PUBLIC_REGISTRY_AEVUM=0x7661555c82Ed3068b8116348bc7840bb76d563b7
NEXT_PUBLIC_DEFAULT_MERCHANT=0x077481028839d2CaBFED2eC7678F89B419124a91
RELAYER_PRIVATE_KEY=<your-aevum-relayer-key>
```
Run locally:
```bash
pnpm --filter web dev
```
* **Landing Page:** `http://localhost:3000/`
* **Dedicated Console & `/rob` Lab:** `http://localhost:3000/console`

---

## Radical Honesty Table

| Capability | Status | Scope |
| :--- | :--- | :--- |
| `QRelay.sol` + `ERC8004Registry.sol` | **Implemented & Deployed** | Live on Aevum `44005` (`shanghai`, legacy txs) |
| Gasless EIP-3009 + PQ Hash-Chain Pulls | **Implemented & Verified** | Tested on Foundry, Aevum fork, and live `44005` |
| `/rob` Adversarial Attack Lab | **Implemented** | Real `simulateContract` on-chain + sandbox fallback |
| In-memory Relayer Rate Limits | **Prototype Scoped** | Move to Redis/Upstash before mainnet production |

---

## License & Upstream Credit

MIT License. Based on [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT, PQA Labs).
