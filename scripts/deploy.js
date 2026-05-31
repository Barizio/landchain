const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  const Registry = await ethers.getContractFactory("PropertyRegistry");
  const c = await Registry.deploy();
  await c.waitForDeployment();
  console.log("PropertyRegistry deployed to:", await c.getAddress());
}
main().catch((e) => { console.error(e); process.exit(1); });
