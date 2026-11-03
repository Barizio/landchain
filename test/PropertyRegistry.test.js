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

  // ERC-721 ships its own transfer functions. If they stayed open, an owner could
  // move a title without either gate, so every path except executeTransfer must revert.
  describe("standard ERC-721 transfers cannot bypass the Two-Gate model", function () {
    beforeEach(async function () {
      await registry.registerParcel(seller.address, geo, cid, sellerBio);
    });

    it("BLOCKS the owner calling transferFrom directly", async function () {
      await expect(registry.connect(seller).transferFrom(seller.address, attacker.address, 1))
        .to.be.revertedWith("Use the Two-Gate transfer");
      expect(await registry.ownerOf(1)).to.equal(seller.address);
    });

    it("BLOCKS the owner calling both safeTransferFrom overloads", async function () {
      await expect(registry.connect(seller)["safeTransferFrom(address,address,uint256)"](seller.address, attacker.address, 1))
        .to.be.revertedWith("Use the Two-Gate transfer");
      await expect(registry.connect(seller)["safeTransferFrom(address,address,uint256,bytes)"](seller.address, attacker.address, 1, "0x"))
        .to.be.revertedWith("Use the Two-Gate transfer");
      expect(await registry.ownerOf(1)).to.equal(seller.address);
    });

    it("BLOCKS granting approvals, so no operator can move a title either", async function () {
      await expect(registry.connect(seller).approve(attacker.address, 1))
        .to.be.revertedWith("Approvals disabled: use the Two-Gate transfer");
      await expect(registry.connect(seller).setApprovalForAll(attacker.address, true))
        .to.be.revertedWith("Approvals disabled: use the Two-Gate transfer");
    });

    it("BLOCKS executeTransfer after it has already completed (no replay)", async function () {
      await registry.connect(seller).initiateTransfer(1, buyer.address, buyerBio);
      await registry.connect(buyer).buyerSign(1);
      await registry.connect(deployer).registrySign(1);
      await registry.connect(buyer).executeTransfer(1, buyerBio);
      await expect(registry.connect(attacker).executeTransfer(1, buyerBio))
        .to.be.revertedWith("No active transfer");
      expect(await registry.ownerOf(1)).to.equal(buyer.address);
    });
  });
});
