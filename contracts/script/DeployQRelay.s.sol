// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {ERC8004Registry} from "../src/ERC8004Registry.sol";
import {QRelay} from "../src/QRelay.sol";

/// @notice Deploys ERC8004Registry + QRelay to Aevum testnet (44005) or local fork (440050).
/// @dev Always run with `--legacy` on QDay Aevum testnet.
contract DeployQRelay is Script {
    address internal constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external {
        address tokenAddr = vm.envOr("TOKEN_ADDRESS", AEVUM_TUSD8);
        address defaultMerchant = vm.envOr("MERCHANT_ADDRESS", msg.sender);

        vm.startBroadcast();

        ERC8004Registry registry = new ERC8004Registry();
        QRelay qrelay = new QRelay(IERC20(tokenAddr), registry);
        registry.bindQRelay(address(qrelay));

        // Seed a verified ERC-8004 AI Agent merchant for immediate live demos
        registry.registerMerchant(
            defaultMerchant,
            "QRelay AI Inference Node",
            "https://qrelay.aevum/agents/inference-node-1",
            keccak256(abi.encodePacked("QRELAY_PQ_MERCHANT_V1", defaultMerchant))
        );

        vm.stopBroadcast();

        console.log("ERC8004Registry:", address(registry));
        console.log("QRelay:         ", address(qrelay));
        console.log("Token (tUSD8):  ", tokenAddr);
        console.log("Demo Merchant:  ", defaultMerchant);
    }
}
