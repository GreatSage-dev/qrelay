# QRelay

**Recurring `tUSD8` subscriptions on QDay Aevum without infinite token approvals.**

You fund a vault once with zero gas (`EIP-3009`, `0 tQDAY`) and lock in a 12-cycle `Keccak-256` hash chain. An `ERC-8004` verified merchant pulls up to `maxPerPeriod` per cycle, and one transaction revokes the vault and returns unspent `tUSD8`.

**Live App:** https://useqrelay.vercel.app/ · **Console:** https://useqrelay.vercel.app/console

## Architecture

```mermaid
flowchart LR
  P["Payer (0 tQDAY)"] -->|"1. Sign EIP-3009 + H^N(seed)"| R["/api/qrelay/relay"]
  R -->|"2. createSubscriptionWithAuthorization"| Q["QRelay.sol (Shanghai)"]
  M["ERC-8004 Merchant"] -->|"3. pull(subId, amount, preimage)"| Q
  Q -->|"4. Verify keccak256(preimage) & ERC-8004"| T["Transfer tUSD8"]
```

## Live Proof (Aevum Testnet `44005`)

| What | Address / Tx Hash | Explorer |
| :--- | :--- | :--- |
| **`QRelay.sol`** (Shanghai) | `0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15` | [Contract](https://explorer-test.qday.info/address/0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15) |
| **`ERC8004Registry.sol`** | `0x7661555c82Ed3068b8116348bc7840bb76d563b7` | [Registry](https://explorer-test.qday.info/address/0x7661555c82Ed3068b8116348bc7840bb76d563b7) |
| **`tUSD8`** (6 dec) | `0x456569838f1d43009A91ebA4263147Afd7233483` | [Token](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **Gasless Create** (`0.30 tUSD8`) | `0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d` | [Tx](https://explorer-test.qday.info/tx/0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d) |
| **Cycle 1 PQ Pull** (`0.10 tUSD8`) | `0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033` | [Tx](https://explorer-test.qday.info/tx/0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033) |
| **1-Tx Revoke** (`0.20 tUSD8` back) | `0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4` | [Tx](https://explorer-test.qday.info/tx/0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4) |

## Implemented vs. Future

- **Implemented (`44005`):** `QRelay.sol`, `ERC8004Registry.sol`, `/api/qrelay/relay`, `/console`, and 5 `/rob` reverts (`InvalidPreimage`, `ExceedsPeriodCap`, `PeriodNotElapsed`, `SubscriptionAlreadyRevoked`, `MerchantNotVerified`).
- **Future:** Swap in-memory relayer rate limits to Redis for mainnet.

## Quickstart & Env Vars

Set `web/.env.local`: `NEXT_PUBLIC_NETWORKS=aevum`, `NEXT_PUBLIC_QRELAY_AEVUM=0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15`, `RELAYER_PRIVATE_KEY=<key>`.

```bash
cd contracts && forge test --match-contract QRelayTest -vv && forge test --match-contract QRelayForkTest -vv
cd .. && node tools/check-shanghai.mjs && pnpm --filter web dev
```

MIT License. Built on [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT, PQA Labs).
