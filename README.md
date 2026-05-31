# LandChain — Enhanced Blockchain-Based Property Registration System

Final-year prototype: ERC-721 land titles with a "Two-Gate" security layer
(3-of-3 multi-signature quorum + biometric identity hash) and IPFS off-chain storage.

## Requirements
- Node.js 18+ (check with `node --version`)

## Setup (in VS Code terminal)
```bash
npm install
npm run compile      # compile the smart contract
npm test             # run the 6 functional tests
npm run gas          # run tests + print the gas report
npx hardhat run scripts/measure.js   # exact gas + agency-cost benchmark
```

## Deploy to local chain
```bash
npx hardhat node                 # terminal 1: starts a free local blockchain
npm run deploy:local             # terminal 2: deploys the contract
```

## Deploy to Sepolia testnet (for Etherscan proof / screenshots)
1. Copy `.env.example` to `.env` and fill in `SEPOLIA_RPC_URL` and `PRIVATE_KEY`.
2. Get free test ETH from a Sepolia faucet.
3. `npm run deploy:sepolia`

## Project layout
- `contracts/PropertyRegistry.sol` — the smart contract
- `test/PropertyRegistry.test.js` — functional tests (valid transfer + fraud blocks)
- `scripts/measure.js` — gas measurement + Naira benchmark
- `scripts/deploy.js` — deployment script
