# QRelay

**Recurring `tUSD8` subscriptions on QDay Aevum without infinite token approvals.**

Normally, recurring crypto payments force you to sign an unlimited `ERC-20` approval and hope the merchant never drains your wallet. `QRelay` fixes that. You fund a vault once without paying gas (`EIP-3009`, `0 tQDAY`), lock in a 12-cycle `Keccak-256` hash chain, and cap what the merchant can pull each period. Want out? One transaction revokes the vault and sends every unspent `tUSD8` straight back to you.

## Live on Aevum Testnet (`44005`)

| What | Address / Tx Hash | Explorer |
| :--- | :--- | :--- |
| **`QRelay.sol`** (Shanghai) | `0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15` | [Contract](https://explorer-test.qday.info/address/0xd921d154dEfc65FC83601Abbf3c7D0ff3141fA15) |
| **`ERC8004Registry.sol`** | `0x7661555c82Ed3068b8116348bc7840bb76d563b7` | [Registry](https://explorer-test.qday.info/address/0x7661555c82Ed3068b8116348bc7840bb76d563b7) |
| **`tUSD8`** (6 dec, EIP-3009) | `0x456569838f1d43009A91ebA4263147Afd7233483` | [Token](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **Gasless Create** (`0.30 tUSD8`) | `0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d` | [Tx](https://explorer-test.qday.info/tx/0xcfd5cdeaa8e305678c6f0559a00dc26d5220959fdc8838d0483d85fdf213262d) |
| **Cycle 1 PQ Pull** (`0.10 tUSD8`) | `0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033` | [Tx](https://explorer-test.qday.info/tx/0x0e13e05898087ce6f295f9d68cba74a823b4560abcae79b38c96a7baa4256033) |
| **1-Tx Revoke** (`0.20 tUSD8` back) | `0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4` | [Tx](https://explorer-test.qday.info/tx/0x79c76d74c110063276954e185fd1df2095627d3fd47d293110c9144eb0630ee4) |

## What Works & What It Stops

- **The fast path:** Gasless `EIP-3009` funding plus `<30k` gas `Keccak-256` preimage pulls to `ERC-8004` verified merchants.
- **The `/rob` tests:** Replaying an old preimage (`InvalidPreimage`), overcharging (`ExceedsPeriodCap`), double-billing early (`PeriodNotElapsed`), pulling after revoke (`SubscriptionAlreadyRevoked`), or paying an unverified merchant (`MerchantNotVerified`) all revert on-chain.

## Run It Yourself

```bash
cd contracts && forge test --match-contract QRelayTest -vv && forge test --match-contract QRelayForkTest -vv
cd .. && node tools/check-shanghai.mjs && pnpm --filter web dev
```

Add `NEXT_PUBLIC_NETWORKS=aevum`, `NEXT_PUBLIC_QRELAY_AEVUM`, and `RELAYER_PRIVATE_KEY` to `web/.env.local`, then open `/` and `/console`.

## Status & Credit

- **Live now:** `QRelay.sol`, `ERC8004Registry.sol`, `/api/qrelay/relay`, `/console`.
- **Prototype limit:** Relayer rate limits live in memory (swap to Redis before mainnet).
- **Credit:** MIT License. Built on [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) (MIT, PQA Labs).
