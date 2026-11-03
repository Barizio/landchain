// SPDX-License-Identifier: MIT
pragma solidity 0.8.18;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/**
 * @title PropertyRegistry
 * @notice Enhanced blockchain-based land registry for the Nigerian real estate sector.
 *         Each land parcel is an ERC-721 token. Transfers pass through a "Two-Gate"
 *         security layer: (1) a 3-of-3 multi-signature quorum (buyer, seller, registry)
 *         and (2) a biometric identity hash check. Legal documents are kept off-chain
 *         on IPFS; only the content identifier (CID) hash is stored on-chain.
 */
contract PropertyRegistry is ERC721, Ownable {
    using Counters for Counters.Counter;
    Counters.Counter private _tokenIds;

    // --- Parcel data (on-chain metadata) ---
    struct Parcel {
        string geoCoordinates;   // e.g. "6.4541,3.3947"
        string ipfsCID;          // IPFS content identifier of the C of O / deed
        bytes32 ownerBiometric;  // SHA-256 hash of the current owner's biometric
        bool registered;
    }

    // --- Pending transfer + 3-of-3 quorum ---
    struct PendingTransfer {
        address buyer;
        bool sellerSigned;
        bool buyerSigned;
        bool registrySigned;
        bytes32 buyerBiometric;  // biometric hash supplied by the buyer
        bool active;
    }

    mapping(uint256 => Parcel) public parcels;
    mapping(uint256 => PendingTransfer) public transfers;

    // True only while executeTransfer is moving a token. The transfer hook allows
    // nothing else, so ERC-721's own transferFrom/safeTransferFrom cannot skip the gates.
    bool private _gatedTransferInProgress;

    // --- Events (used by the analytics dashboard / cost tracking) ---
    event ParcelRegistered(uint256 indexed tokenId, address indexed owner, string ipfsCID);
    event TransferInitiated(uint256 indexed tokenId, address indexed seller, address indexed buyer);
    event QuorumSigned(uint256 indexed tokenId, address indexed signer);
    event BiometricVerified(uint256 indexed tokenId, address indexed buyer);
    event ParcelTransferred(uint256 indexed tokenId, address indexed from, address indexed to);

    constructor() ERC721("NigerianLandTitle", "NLT") {}

    /// @notice Registry authority mints a new land parcel as an NFT (Objective 1).
    function registerParcel(
        address owner,
        string calldata geoCoordinates,
        string calldata ipfsCID,
        bytes32 ownerBiometric
    ) external onlyOwner returns (uint256) {
        _tokenIds.increment();
        uint256 tokenId = _tokenIds.current();
        _safeMint(owner, tokenId);
        parcels[tokenId] = Parcel(geoCoordinates, ipfsCID, ownerBiometric, true);
        emit ParcelRegistered(tokenId, owner, ipfsCID);
        return tokenId;
    }

    /// @notice Seller opens a transfer to a buyer, supplying the buyer's biometric hash.
    function initiateTransfer(uint256 tokenId, address buyer, bytes32 buyerBiometric) external {
        require(parcels[tokenId].registered, "Parcel not registered");
        require(ownerOf(tokenId) == msg.sender, "Only owner can initiate");
        require(buyer != address(0), "Invalid buyer");
        transfers[tokenId] = PendingTransfer(buyer, true, false, false, buyerBiometric, true);
        emit TransferInitiated(tokenId, msg.sender, buyer);
        emit QuorumSigned(tokenId, msg.sender);
    }

    /// @notice Gate 1a: buyer signs the quorum.
    function buyerSign(uint256 tokenId) external {
        PendingTransfer storage t = transfers[tokenId];
        require(t.active, "No active transfer");
        require(msg.sender == t.buyer, "Not the buyer");
        t.buyerSigned = true;
        emit QuorumSigned(tokenId, msg.sender);
    }

    /// @notice Gate 1b: registry authority signs the quorum.
    function registrySign(uint256 tokenId) external onlyOwner {
        PendingTransfer storage t = transfers[tokenId];
        require(t.active, "No active transfer");
        t.registrySigned = true;
        emit QuorumSigned(tokenId, msg.sender);
    }

    /// @notice Gate 2 + execution: verifies 3-of-3 quorum AND biometric match, then transfers.
    function executeTransfer(uint256 tokenId, bytes32 presentedBiometric) external {
        PendingTransfer storage t = transfers[tokenId];
        require(t.active, "No active transfer");
        // Gate 1: 3-of-3 multi-signature quorum
        require(t.sellerSigned && t.buyerSigned && t.registrySigned, "Quorum incomplete");
        // Gate 2: biometric identity hash must match what the seller registered for the buyer
        require(presentedBiometric == t.buyerBiometric, "Biometric mismatch");
        emit BiometricVerified(tokenId, t.buyer);

        address seller = ownerOf(tokenId);
        address buyer = t.buyer;

        // bind the new owner's biometric to the parcel
        parcels[tokenId].ownerBiometric = presentedBiometric;
        t.active = false;

        _gatedTransferInProgress = true;
        _transfer(seller, buyer, tokenId);
        _gatedTransferInProgress = false;
        emit ParcelTransferred(tokenId, seller, buyer);
    }

    /// @dev Every ERC-721 ownership change passes through this hook. Allow minting
    ///      (from == 0) and the gated path only; everything else reverts.
    function _beforeTokenTransfer(address from, address to, uint256 firstTokenId, uint256 batchSize)
        internal
        override
    {
        require(from == address(0) || _gatedTransferInProgress, "Use the Two-Gate transfer");
        super._beforeTokenTransfer(from, to, firstTokenId, batchSize);
    }

    /// @dev Approvals only exist to let an operator call transferFrom, which is closed,
    ///      so refuse them rather than accept a grant that can never be used.
    function approve(address, uint256) public pure override {
        revert("Approvals disabled: use the Two-Gate transfer");
    }

    function setApprovalForAll(address, bool) public pure override {
        revert("Approvals disabled: use the Two-Gate transfer");
    }

    /// @notice Read helper for the dashboard.
    function getParcel(uint256 tokenId)
        external
        view
        returns (string memory, string memory, bytes32, bool)
    {
        Parcel memory p = parcels[tokenId];
        return (p.geoCoordinates, p.ipfsCID, p.ownerBiometric, p.registered);
    }
}
