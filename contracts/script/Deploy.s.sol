// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Script} from "forge-std/Script.sol";
import {MockTABS} from "../src/MockTABS.sol";
import {TabtalkRedPacket} from "../src/TabtalkRedPacket.sol";

contract DeployLocal is Script {
    function run() external {
        require(block.chainid == 31337, "local chain only");
        address deployer = vm.envAddress("TABTALK_DEPLOYER");
        address signer = vm.envAddress("TABTALK_VOUCHER_SIGNER");
        vm.startBroadcast(deployer);
        MockTABS token = new MockTABS(deployer);
        TabtalkRedPacket redPacket = new TabtalkRedPacket(signer);
        vm.stopBroadcast();
        string memory key = "deployment";
        vm.serializeUint(key, "chainId", block.chainid);
        vm.serializeAddress(key, "deployer", deployer);
        vm.serializeAddress(key, "token", address(token));
        vm.serializeAddress(key, "redPacket", address(redPacket));
        string memory json = vm.serializeAddress(key, "signer", signer);
        vm.writeJson(json, "deployments/local.json");
    }
}

/// @notice Deployment entry point for an explicitly authorized mainnet exercise.
/// Uses an external wallet configured in forge; no private key is read by this script.
contract DeployMainnet is Script {
    function run() external {
        require(block.chainid == 56 || block.chainid == 97, "BNB Chain or its testnet only");
        address deployer = vm.envAddress("TABTALK_DEPLOYER");
        address signer = vm.envAddress("TABTALK_VOUCHER_SIGNER");
        vm.startBroadcast(deployer);
        TabtalkRedPacket redPacket = new TabtalkRedPacket(signer);
        vm.stopBroadcast();
        string memory key = "deployment";
        vm.serializeUint(key, "chainId", block.chainid);
        vm.serializeAddress(key, "deployer", deployer);
        vm.serializeAddress(key, "redPacket", address(redPacket));
        string memory json = vm.serializeAddress(key, "signer", signer);
        vm.writeJson(json, string.concat("deployments/", vm.toString(block.chainid), ".json"));
    }
}
