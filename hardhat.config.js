require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-chai-matchers");
require("hardhat-gas-reporter");
require("dotenv").config();

module.exports = {
  solidity: {
    version: "0.8.18",
    settings: { optimizer: { enabled: true, runs: 200 } }
  },
  gasReporter: {
    enabled: process.env.REPORT_GAS ? true : false,
    currency: "USD",
    gasPrice: 20,            // assumed Sepolia/Mainnet-style gas price in Gwei
    showTimeSpent: true,
    noColors: true,
    outputFile: "gas-report.txt"
  },
  networks: {
    // Local in-memory chain (free, used for measurement)
    hardhat: {},
    // Fill these in your VS Code .env to deploy to the public testnet
    sepolia: {
      url: process.env.SEPOLIA_RPC_URL || "",
      accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
    }
  }
};
