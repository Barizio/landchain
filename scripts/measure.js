const { ethers } = require("hardhat");

// --- Assumptions for the economic benchmark (stated explicitly in Ch4) ---
const GAS_PRICE_GWEI = 20;          // typical EVM gas price
const ETH_NGN = 4500000;            // 1 ETH ~= NGN 4,500,000 (illustrative)
const PROPERTY_VALUE_NGN = 50000000; // a NGN 50m Lagos property
const AGENT_FEE_LOW = 0.15;          // 15%
const AGENT_FEE_HIGH = 0.20;         // 20%

function ngn(gas) {
  const eth = (gas * GAS_PRICE_GWEI) / 1e9;   // gas * gwei -> ETH
  return eth * ETH_NGN;
}

async function main() {
  const [registry, seller, buyer] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("PropertyRegistry");
  const c = await Registry.deploy();
  await c.waitForDeployment();
  const dtx = await c.deploymentTransaction().wait();

  const sellerBio = ethers.keccak256(ethers.toUtf8Bytes("seller-bio"));
  const buyerBio = ethers.keccak256(ethers.toUtf8Bytes("buyer-bio"));
  const cid = "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco";

  const r1 = await (await c.registerParcel(seller.address, "6.4541,3.3947", cid, sellerBio)).wait();
  const r2 = await (await c.connect(seller).initiateTransfer(1, buyer.address, buyerBio)).wait();
  const r3 = await (await c.connect(buyer).buyerSign(1)).wait();
  const r4 = await (await c.registrySign(1)).wait();
  const r5 = await (await c.connect(buyer).executeTransfer(1, buyerBio)).wait();

  const rows = [
    ["Deployment (one-time)", dtx.gasUsed],
    ["registerParcel (mint NFT)", r1.gasUsed],
    ["initiateTransfer", r2.gasUsed],
    ["buyerSign", r3.gasUsed],
    ["registrySign", r4.gasUsed],
    ["executeTransfer (Two-Gate)", r5.gasUsed],
  ];

  const transferTotal = r2.gasUsed + r3.gasUsed + r4.gasUsed + r5.gasUsed;

  console.log("\n=== MEASURED GAS (Solidity 0.8.18, optimizer 200 runs) ===");
  console.log("Operation".padEnd(30), "Gas".padStart(10), "Cost @20Gwei (NGN)".padStart(20));
  for (const [name, gas] of rows) {
    console.log(name.padEnd(30), String(gas).padStart(10), ngn(Number(gas)).toFixed(2).padStart(20));
  }
  console.log("-".repeat(62));
  console.log("FULL TRANSFER (4 tx total)".padEnd(30), String(transferTotal).padStart(10), ngn(Number(transferTotal)).toFixed(2).padStart(20));

  const txCostNgn = ngn(Number(transferTotal));
  console.log("\n=== AGENCY-COST BENCHMARK (property value NGN " + PROPERTY_VALUE_NGN.toLocaleString() + ") ===");
  const feeLow = PROPERTY_VALUE_NGN * AGENT_FEE_LOW;
  const feeHigh = PROPERTY_VALUE_NGN * AGENT_FEE_HIGH;
  console.log("Traditional agent fee (15%):", feeLow.toLocaleString(), "NGN");
  console.log("Traditional agent fee (20%):", feeHigh.toLocaleString(), "NGN");
  console.log("Blockchain transfer cost:   ", txCostNgn.toFixed(2), "NGN");
  console.log("Cost reduction vs 15% fee:  ", (100 * (1 - txCostNgn / feeLow)).toFixed(4) + "%");
  console.log("Cost reduction vs 20% fee:  ", (100 * (1 - txCostNgn / feeHigh)).toFixed(4) + "%");
}

main().catch((e) => { console.error(e); process.exit(1); });
