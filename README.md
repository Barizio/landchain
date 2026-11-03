# LandChain — Blockchain-Based Property Registration System

An Ethereum smart-contract land registry that represents each land parcel as an
**ERC-721 token** and gates every ownership transfer behind a **"Two-Gate"
security layer**: a **3-of-3 multi-signature quorum** (seller, buyer, registry
authority) *and* a **biometric identity-hash check**. Legal documents live
off-chain on **IPFS**; only their content hash is stored on-chain.

Built as a final-year project for the Nigerian real-estate context, where paper
registries are slow, centralized, and vulnerable to title fraud.

---

## Why it exists

A land title is high-value and adversarial: a single corrupt or compromised
actor should not be able to move it. Traditional registries concentrate that
power in one office and one ledger. LandChain asks what a registry looks like
when:

- ownership is an **immutable on-chain record** rather than a paper file, and
- a transfer requires **multiple independent parties to agree**, not one signature.

## The Two-Gate transfer model

A parcel only changes hands when **both** gates pass, enforced by
`executeTransfer`:

```
                         ┌─────────────── Gate 1: 3-of-3 quorum ───────────────┐
initiateTransfer  ─────▶ │  sellerSigned  ✓   buyerSigned  ✓   registrySigned ✓ │
   (seller)              └──────────────────────────────────────────────────────┘
                         ┌─────────────── Gate 2: biometric ───────────────────┐
                         │  presentedBiometric == buyerBiometric   ✓            │
                         └──────────────────────────────────────────────────────┘
                                              │
                                              ▼
                                   _transfer(seller → buyer)
```

If the quorum is incomplete **or** the biometric hash doesn't match, the transfer
reverts and the token stays put. This removes the single-point-of-failure that
paper registries have.

## Contract API (`PropertyRegistry.sol`)

| Function | Who | Purpose |
|---|---|---|
| `registerParcel(owner, geo, ipfsCID, ownerBiometric)` | registry (`onlyOwner`) | Mint a parcel as an NFT with its geo-coordinates, IPFS document CID, and owner biometric hash |
| `initiateTransfer(tokenId, buyer, buyerBiometric)` | current owner | Open a pending transfer and record the seller's signature |
| `buyerSign(tokenId)` | buyer | Gate 1 — buyer's quorum signature |
| `registrySign(tokenId)` | registry (`onlyOwner`) | Gate 1 — registry's quorum signature |
| `executeTransfer(tokenId, presentedBiometric)` | anyone | Verifies the full quorum **and** biometric, then transfers the token |
| `getParcel(tokenId)` | view | Read parcel metadata for the dashboard |

The contract is `ERC721` + `Ownable` (OpenZeppelin), Solidity `0.8.18` with the
optimizer at 200 runs. Token symbol: **NLT** (`NigerianLandTitle`).

## Tests

Ten functional tests in `test/PropertyRegistry.test.js` cover the happy path and,
importantly, the **fraud-blocking** paths:

- registers a parcel as an NFT (tokenization);
- completes a valid transfer through the full quorum + biometric gate;
- **blocks** transfer when the quorum is incomplete (Gate 1);
- **blocks** transfer when the biometric doesn't match (Gate 2);
- **blocks** a non-owner from initiating a transfer;
- **blocks** a non-registry account from taking the registry signature slot;
- **blocks** the owner calling ERC-721 `transferFrom` and both `safeTransferFrom`
  overloads directly, which would otherwise skip both gates;
- **blocks** `approve` / `setApprovalForAll`, so no operator can move a title;
- **blocks** replaying `executeTransfer` once a transfer has completed.

```bash
npm test            # run the functional tests
npm run gas         # tests + a gas report (hardhat-gas-reporter)
```

## Gas & cost benchmark

`scripts/measure.js` measures the exact gas for each operation on a local chain
and translates a full transfer into Naira, comparing it against a traditional
15–20% estate-agent fee on an illustrative ₦50m property:

```bash
npx hardhat run scripts/measure.js
```

> The economic figures use stated, illustrative assumptions (gas price, ETH/NGN
> rate, property value) that are printed alongside the result — they demonstrate
> order-of-magnitude cost reduction, not a live quote.

## Requirements

- Node.js 18+ (`node --version`)

## Setup

```bash
npm install
npm run compile     # compile the contract
npm test            # run the functional tests
```

## Deploy to a local chain

```bash
npx hardhat node          # terminal 1: a free local blockchain
npm run deploy:local      # terminal 2: deploy the contract
```

## Deploy to the Sepolia testnet (for Etherscan proof)

1. Copy `.env.example` to `.env` and fill in `SEPOLIA_RPC_URL` (from Alchemy/Infura)
   and `PRIVATE_KEY` (a **throwaway test account** — see [SECURITY.md](SECURITY.md)).
2. Fund the account with free Sepolia test ETH from a faucet.
3. `npm run deploy:sepolia`

`.env` is gitignored and must never be committed.

## Project layout

```
contracts/PropertyRegistry.sol   the smart contract
test/PropertyRegistry.test.js    functional tests (valid transfer + fraud blocks)
scripts/measure.js               gas measurement + Naira/agency-cost benchmark
scripts/deploy.js                deployment script
hardhat.config.js                Hardhat + gas reporter + Sepolia network config
index.html, dashboard.html       front-end views
```

## Design notes & limitations

Being honest about the threat model (see [SECURITY.md](SECURITY.md) for detail):

- **On-chain data is public.** The biometric hash is stored in contract storage,
  so it functions as an *identity-binding record*, not a secret. A production
  system would move biometric verification off-chain and commit only a
  zero-knowledge proof or a signed attestation on-chain.
- **The registry is `onlyOwner`.** That's intentional for a government-authority
  model, but it is a trust assumption — a fully decentralized version would
  replace it with a DAO or a multi-sig registry.
- This is a **prototype** to demonstrate the tokenization + multi-party-approval
  model, not an audited production contract.

## License

MIT — see [LICENSE](LICENSE).
