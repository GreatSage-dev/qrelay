// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC8004Registry} from "../../src/ERC8004Registry.sol";
import {QRelay} from "../../src/QRelay.sol";

interface IFiatTokenV2 is IERC20 {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}

/// @notice Fork test against the REAL tUSD8 contract on QDay Aevum testnet (chain 44005).
contract QRelayForkTest is Test {
    IFiatTokenV2 internal constant TUSD8 = IFiatTokenV2(0x456569838f1d43009A91ebA4263147Afd7233483);

    ERC8004Registry internal registry;
    QRelay internal qrelay;

    uint256 internal payerPk = 0xB0B;
    address internal payer;
    address internal merchant = makeAddr("aevum-ai-merchant");
    address internal relayer = makeAddr("aevum-relayer");

    bytes32 internal constant RECEIVE_WITH_AUTHORIZATION_TYPEHASH = keccak256(
        "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
    );

    function setUp() public {
        vm.createSelectFork("aevum");
        payer = vm.addr(payerPk);

        registry = new ERC8004Registry();
        qrelay = new QRelay(TUSD8, registry);
        registry.bindQRelay(address(qrelay));

        registry.registerMerchant(
            merchant,
            "QDay Inference Agent",
            "https://qrelay.aevum/agents/1",
            keccak256("pq-key-aevum-1")
        );

        deal(address(TUSD8), payer, 100_000_000); // 100 real tUSD8 on Aevum fork
    }

    function testFork_RealTUSD8GaslessEIP3009AndPQPull() public {
        bytes32 subId = keccak256("aevum-fork-sub-001");
        bytes32 seed = keccak256("aevum-pq-seed-001");
        bytes32 h1 = keccak256(abi.encodePacked(seed));
        bytes32 root = keccak256(abi.encodePacked(h1));

        QRelay.CreateParams memory params = QRelay.CreateParams({
            subId: subId,
            merchant: merchant,
            hashRoot: root,
            initialDeposit: 20_000_000, // 20 tUSD8
            maxPerPeriod: 10_000_000, // 10 tUSD8
            periodSeconds: 30,
            maxCycles: 2,
            expiresAt: uint64(block.timestamp + 3600),
            label: "Aevum Fork Real tUSD8 Sub"
        });

        bytes32 nonce = qrelay.authorizationNonce(subId);
        bytes32 structHash = keccak256(
            abi.encode(
                RECEIVE_WITH_AUTHORIZATION_TYPEHASH,
                payer,
                address(qrelay),
                params.initialDeposit,
                uint256(0),
                block.timestamp + 600,
                nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", TUSD8.DOMAIN_SEPARATOR(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(payerPk, digest);

        // Gasless EIP-3009 subscription creation against REAL Aevum tUSD8!
        vm.prank(relayer);
        qrelay.createSubscriptionWithAuthorization(
            payer, params, QRelay.AuthSig({validAfter: 0, validBefore: block.timestamp + 600, v: v, r: r, s: s})
        );

        assertEq(TUSD8.balanceOf(address(qrelay)), 20_000_000);

        // Cycle 1 PQ pull
        vm.prank(relayer);
        qrelay.pull(subId, 10_000_000, h1);
        assertEq(TUSD8.balanceOf(merchant), 10_000_000);

        // Instant revoke sweeps remaining 10 tUSD8 back to payer
        vm.prank(payer);
        qrelay.revoke(subId);
        assertEq(TUSD8.balanceOf(payer), 90_000_000);
        assertEq(TUSD8.balanceOf(address(qrelay)), 0);
    }
}
