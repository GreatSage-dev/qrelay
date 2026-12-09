# QRelay

**Post-quantum recurring `tUSD8` subscriptions on QDay Aevum: authorize 12 billing cycles with one hash-chain root, zero infinite approvals, and instant 1-tx cancellation.**

Payers fund a `QRelay` vault gaslessly via `EIP-3009` (`0 tQDAY`) and commit one `Keccak-256` hash-chain root. Each cycle, an `ERC-8004` verified merchant reveals the next one-time preimage to pull up to `maxPerPeriod`, while the payer can revoke in 1 transaction to sweep unspent `tUSD8` home.

## Live Proof (Aevum Testnet `44005`)

| Artifact | Address / Hash | Explorer |
| :--- | :--- | :--- |
| **`QRelay.sol`** (Shanghai) | `0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15` | [Contract](https://explorer-test.qday.info/address/0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15) |
| **`ERC8004Registry.sol`** | `0x7661555c82Ed3068b8116348bc7840bb76d563b7` | [Registry](https://explorer-test.qday.info/address/0x7661555c82Ed3068b8116348bc7840bb76d563b7) |
| **`tUSD8`** (6 dec, EIP-3009) | `0x456569838f1d43009A91ebA4263147Afd7233483` | [Token](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **Gasless Create** (`0.30 tUSD8`) | `0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d` | [Tx](https://explorer-test.qday.info/tx/0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d) |
| **Cycle 1 PQ Pull** (`0.10 tUSD8`) | `0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033` | [Tx](https://explorer-test.qday.info/tx/0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033) |
| **1-Tx Revoke** (`0.20 tUSD8` swept) | `0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4` | [Tx](https://explorer-test.qday.info/tx/0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4) |

## 50/50 Throttle (`/rob` Verified)

- **Green Path:** Gasless `EIP-3009` funding + `<30k` gas `Keccak-256` preimage pulls.
- **`/rob` Brake:** Deterministically reverts `InvalidPreimage`, `ExceedsPeriodCap`, `PeriodNotElapsed`, `SubscriptionAlreadyRevoked`, and `MerchantNotVerified`.

## Quickstart

```bash
cd contracts && forge test --match-contract QRelayTest -vv && forge test --match-contract QRelayForkTest -vv
cd .. && node tools/check-shanghai.mjs && pnpm --filter web dev
```

Set `web/.env.local` (`NEXT_PUBLIC_NETWORKS=aevum`, `NEXT_PUBLIC_QRELAY_AEVUM`, `RELAYER_PRIVATE_KEY`), then open `/` and `/console`.

## Honesty Table & Credit

- **Live on Aevum `44005`:** `QRelay.sol`, `ERC8004Registry.sol`, `/api/qrelay/relay`, `/console`.
- **Prototype Scoped:** In-memory relayer rate limits (swap to Redis for mainnet).
- **Credit:** MIT License. Based on [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT, PQA Labs).
