# @banklink/crypto

The cryptography behind BankLink's two-party credential ceremony. **BankLink stores your bank credentials encrypted (`C`), with the key to them locked to your public key (`W`). Only you hold the private key. The two halves meet only inside a BankLink worker, for one job you approve, and the worker re-encrypts under a new key afterwards.** BankLink can't decrypt your credentials or read your results.

This package implements every step of that protocol, so neither your code nor ours has to. It uses no custom cryptography, only standard constructions from widely used libraries:

| Purpose | Construction | Library |
|---|---|---|
| Key derivation | HKDF-SHA256 | `@noble/hashes` |
| Public-key encryption | HPKE, RFC 9180, HKDF-SHA256, AES-256-GCM, with KEM X25519 (suite 1) or **X-Wing = ML-KEM-768 + X25519** (suite 2, post-quantum hybrid) | `@hpke/core`, `@hpke/dhkem-x25519`, `@hpke/hybridkem-x-wing` |
| Signatures | Ed25519 (suite 1) or **Ed25519 + ML-DSA-65** composite (suite 2) | `@noble/curves`, `@noble/post-quantum` |
| Symmetric encryption | AES-256-GCM | `@noble/ciphers` |
| Canonical JSON for signatures | RFC 8785 | `canonicalize` |

Most developers should use [`@banklink/sdk`](../node), which calls this package for you. The full specification is [`docs/architecture/ceremony/00-shared-contract-and-crypto.md`](../../../docs/architecture/ceremony/00-shared-contract-and-crypto.md) in the BankLink repository.

Suite 2 (0.3.0) protects stored and relayed credentials against "harvest now, decrypt later". A key's length selects its suite, and one customer seed derives both suites, so moving to suite 2 is a local re-wrap. See contract 00 §2a and [07-post-quantum-migration](../../../docs/architecture/ceremony/07-post-quantum-migration.md).

Account choice (0.4.0) lets the customer pick which accounts a sync reads, after sign-in and before any fetch. The account list is sealed to a per-job chooser key carried inside the release (`generateChooserKeys`, `workerSealAccounts`, `customerOpenAccounts`), and the choice goes back as a `choice` release (`customerBuildChoiceRelease`, `workerOpenChoice`). See [08-account-choice](../../../docs/architecture/ceremony/08-account-choice.md).

Remembered choice (0.5.0) keeps the customer's choice (or a pending marker: a choice is owed) with a saved login, inside `C` (`CredentialPlaintext.accounts`, `assertAccountMemory`, `isPendingMemory`, `memoryKey`), so BankLink never sees it. A plaintext with `accounts` is `v: 2`, so older workers refuse it rather than drop it. A chooser is allowed on `link` too, the choice release may carry `remember` (`workerOpenChoiceRelease`), listed accounts may carry `remembered: true`, and `workerFinish` takes `accounts` (new memory, `null` to clear, absent to keep: rotation now keeps it). A hosted link, which signs with a per-job key, names the org's real key in `saveTo` so the new saved login is locked to it. See 08 §7.

Account selection modes (0.6.0) add `max` to the chooser key (`ChooserPublicKey.max`, an integer from 1 to 50; `1` means the customer picks one account). It is inside the sealed, approved release, so the worker enforces it. A saved fetch (a fields-mode `sync` with a `profileId`, the first fetch of a hosted link) may now carry `saveTo` like a saved link, and needs it with a chooser. Given a choice, `workerFinish` returns its version-2 login locked to `saveTo`, exactly as for a saved link. See [link-account-modes](../../../docs/architecture/link-account-modes.md) §8.1.

Reconnect links (0.7.0) add `saveVersion` to the fields-mode release, next to `saveTo` and only with it: an integer from 2 to 2147483647. `workerFinish` seals the re-locked login at that version instead of 2, so a reconnect of a saved login already at version N can return its new login at N+2 after the page's own N+1. See [link-reconnect](../../../docs/architecture/link-reconnect.md) §8.1.

Device state on the first sign-in (0.8.0): in fields mode, `workerFinish` also returns a saved login locked to `saveTo` when the worker has new device state for it and no choice is owed. Before, only an account choice did, so a browser the bank remembers was lost until the first `dek` fetch. Only the worker needs this version. See [remembered-browser](../../../docs/architecture/remembered-browser.md).

## Install

```bash
npm install @banklink/crypto
```

ESM and CommonJS builds. Node ≥ 20 and modern browsers.

## Development

```bash
npm test                  # unit, ceremony round-trip, attack and frozen-vector tests
npm run build             # dist/ (ESM + CJS + types)
npm run tools -- help     # ceremony-tools: worker host list prepare / assemble / verify
```

`test-vectors/v1.json` is **frozen**. Any implementation of the protocol (including future ports) must open every value in it and reproduce the deterministic ones.

## Licence

MIT
