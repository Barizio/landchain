# Security

## Secret handling

This project touches deployment keys. Nothing sensitive is committed:

- **`.env` is gitignored** and holds `SEPOLIA_RPC_URL` and `PRIVATE_KEY`.
  `.env.example` ships only placeholders.
- Use a **dedicated throwaway account** for `PRIVATE_KEY` — never a wallet that
  holds real funds, and never a mainnet key. This project only ever deploys to
  a local chain or the Sepolia **testnet**.
- The RPC URL from Alchemy/Infura is an API credential; treat it as a secret and
  keep it in `.env` only.

If a key is ever exposed, rotate it: generate a new deployment account and, for
the RPC provider, roll the API key in the Alchemy/Infura dashboard.

## Smart-contract threat model

The contract enforces a **Two-Gate** transfer (3-of-3 quorum + biometric hash).
Its guarantees and honest limitations:

**Holds up:**
- No single party can move a title — `executeTransfer` requires
  `sellerSigned && buyerSigned && registrySigned`.
- `executeTransfer` is the **only** way a title moves. The contract inherits
  ERC-721, whose own `transferFrom` / `safeTransferFrom` would otherwise let an
  owner skip both gates. `_beforeTokenTransfer` rejects every transfer except
  minting and the gated path, and `approve` / `setApprovalForAll` revert, so no
  operator can be authorised either. Covered by tests.
- Only the token owner can initiate a transfer; only the registry (`onlyOwner`)
  can take the registry signature slot. Both are covered by tests.
- Solidity `0.8.18` gives built-in overflow/underflow checks.

**Known limitations (by design, for a prototype):**
- **The biometric gate is not a secret check.** All contract storage is publicly
  readable, so `buyerBiometric` can be read on-chain and replayed into
  `presentedBiometric`. It therefore *binds and records* an identity rather than
  cryptographically proving liveness. A production design would verify biometrics
  off-chain and submit a zero-knowledge proof or a signed attestation.
- **Registry centralization.** `onlyOwner` models a single government authority;
  decentralizing it (DAO / registry multi-sig) is future work.
- **No formal audit.** This is an academic prototype, not audited for production.

## Reporting

This is a student project. If you spot a vulnerability, please open an issue or
contact the author rather than exploiting it.
