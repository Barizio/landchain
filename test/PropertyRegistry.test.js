const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PropertyRegistry - Enhanced Land Registry", function () {
  let registry, deployer, seller, buyer, attacker;
  const geo = "6.4541,3.3947";
  const cid = "QmXoypizjW3WknFiJnKLwHCnL72vedxjQkDDP1mXWo6uco"; // sample IPFS CIDv0
  const sellerBio = ethers.keccak256(ethers.toUtf8Bytes("seller-biometric-template"));
  const buyerBio = ethers.keccak256(ethers.toUtf8Bytes("buyer-biometric-template"));

  beforeEach(async function () {
    [deployer, seller, buyer, attacker] = await ethers.getSigners();
    const Registry = await ethers.getContractFactory("PropertyRegistry");
    registry = await Registry.deploy();              // deployer = registry authority
    await registry.waitForDeployment();
  });

  it("registers a parcel as an NFT (Objective 1: tokenization)", async function () {
    await expect(registry.registerParcel(seller.address, geo, cid, sellerBio))
      .to.emit(registry, "ParcelRegistered");
    expect(await registry.ownerOf(1)).to.equal(seller.address);
    const p = await registry.getParcel(1);
    expect(p[1]).to.equal(cid);          // IPFS CID stored on-chain
    expect(p[3]).to.equal(true);         // registered flag
  });

  it("completes a valid transfer through the full 3-of-3 quorum + biometric gate", async function () {
    await registry.registerParcel(seller.address, geo, cid, sellerBio);
    await registry.connect(seller).initiateTransfer(1, buyer.address, buyerBio); // seller signs
    await registry.connect(buyer).buyerSign(1);                                  // buyer signs
    await registry.connect(deployer).registrySign(1);                           // registry signs
    await expect(registry.connect(buyer).executeTransfer(1, buyerBio))
      .to.emit(registry, "ParcelTransferred");
    expect(await registry.ownerOf(1)).to.equal(buyer.address);
  });

  it("BLOCKS transfer when the quorum is incomplete (Gate 1)", async function () {
    await registry.registerParcel(seller.address, geo, cid, sellerBio);
    await registry.connect(seller).initiateTransfer(1, buyer.address, buyerBio);
    await registry.connect(buyer).buyerSign(1);
    // registry has NOT signed -> only 2 of 3
    await expect(registry.connect(buyer).executeTransfer(1, buyerBio))
      .to.be.revertedWith("Quorum incomplete");
    expect(await registry.ownerOf(1)).to.equal(seller.address); // unchanged
  });

  it("BLOCKS transfer when biometric does not match (Gate 2: anti-fraud)", async function () {
    await registry.registerParcel(seller.address, geo, cid, sellerBio);
    await registry.connect(seller).initiateTransfer(1, buyer.address, buyerBio);
    await registry.connect(buyer).buyerSign(1);
    await registry.connect(deployer).registrySign(1);
    const forgedBio = ethers.keccak256(ethers.toUtf8Bytes("forged-identity"));
    await expect(registry.connect(buyer).executeTransfer(1, forgedBio))
      .to.be.revertedWith("Biometric mismatch");
    expect(await registry.ownerOf(1)).to.equal(seller.address); // unchanged
  });

  it("BLOCKS a non-owner from initiating a transfer (single-point-of-failure defence)", async function () {
    await registry.registerParcel(seller.address, geo, cid, sellerBio);
    await expect(registry.connect(attacker).initiateTransfer(1, attacker.address, buyerBio))
      .to.be.revertedWith("Only owner can initiate");
  });

  it("BLOCKS a non-registry account from signing the registry slot (onlyOwner)", async function () {
    await registry.registerParcel(seller.address, geo, cid, sellerBio);
    await registry.connect(seller).initiateTransfer(1, buyer.address, buyerBio);
    await expect(registry.connect(attacker).registrySign(1)).to.be.reverted;
  });
});
