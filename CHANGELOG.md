# Changelog

## 0.11.0 — 2026-12-24

- Use `verifyRequests.create`, `get` and `revoke` for one-time Verify requests. Use `result` to confirm delivery on opening. Requires a Verify-enabled workspace.
- In Verify-enabled workspaces, `verifyRequests.saveResult` waits for your application to save a result before confirming delivery. Use `collect` and `acknowledge` for separate steps.
- `verifyRequests.evaluate` applies exported rental checks to a collected record locally. Each check returns an answer and an explanation. Decisions remain manual.

## 0.10.0 — 2026-12-24

- **A lost reply no longer loses a paid fetch (v2).** The client asks the API to keep a finished result and confirms it once it has opened it. While a job runs, a status check that fails on the way (no connection, a request timeout, a 5xx, a rate limit) is repeated after a growing wait, about half a minute in total. Before, the first failure ended the job. A job still running when the client gives up is cancelled and refunded, as before.
- **`profiles.result(jobId)`** returns a finished result that never reached you. It contacts no bank and costs nothing. You have 15 minutes after the job finished, or 24 hours for a hosted request. `jobId` is on every `CeremonyError` thrown once a job existed. For a one-off fetch, call it on the same client: its throwaway key stays in memory for this, 25 minutes at most. New code `job_not_finished`.
- `linkRequests.result(id)` and `accessRequests.result(id)` can be called again if they fail on the way.
- `transport_error` has the HTTP `status` if something on the way answered, such as a gateway's 502. It was always 0.
- Deploy the API with `Banklink-Keep-Result` before upgrading. Against an older API a result is read once, as in 0.9.0.
- `verifyWebhookSignature` and `constructWebhookEvent` throw a `TypeError` when the secret is empty. An unset environment variable used to accept webhooks anyone could sign.
- `customization` on `linkRequests.create` / `accessRequests.create` (v2) and `requests.createLink` / `requests.createAccess` (v1): the name of one of your link customizations, which sets how the hosted page looks and reads. Omitted, your `default` applies; an unknown name is `customization_not_found`. Returned requests include `customization`.
- `RedirectStatus` includes `failed` and `bank_not_listed`.
- Test logins `user_one_fails` (one of three accounts can't be read) and `user_password_changed` (every fetch after the link fails with `bank_login_failed`).

## 0.9.0 — 2026-12-12

- Saved hosted links fetch transactions on the first sign-in by default. Call `linkRequests.result(id)` once for the first batch. Call `profiles.sync` only for a later refresh. Each successful live fetch is billed. Use `fetchTransactions: false` for a setup-only link or remembered FNB account selection. Existing setup links still return account details. Deploy the API with migration 056 before upgrading.

- **Several customer keys per workspace.** A workspace may now hold several active keys (one per dashboard browser, plus your own: still one API key, so a second `keys.init` is refused with `key_exists` as before). `linkRequests.create` / `accessRequests.create` without `customerKeyId` now send this client's own key id, so the link is locked to the key this client holds; a seed that isn't one of the workspace's keys throws `KeyMismatchError` and creates nothing. `keys.rotate` re-wraps only the profiles locked to this client's key and leaves logins on other keys where they are (`rollDataKeys` verifies only the moved profiles). `keys.current()` is unchanged: the workspace's default key. `keys.rotate` tells the API it re-wraps only its own key's profiles (`Banklink-Rotate-Scope: own`), so it can rotate in a workspace whose dashboard browsers hold logins on other keys; the API refuses older clients there with `rotation_blocked_by_browser_logins` before creating anything (passed through as its own code).
- **Remembered account choice.** `onAccountChoice` may return `{ accounts, remember? }` as well as a list of refs (new `AccountChoice` type); `remember: true` saves this choice as the saved login's scope; `false` or absent is this fetch only and a saved choice is kept (on a link the choice is always saved). `ChoiceAccount.remembered` marks accounts already in the saved choice. `profiles.create` and `profiles.verify` accept `onAccountChoice` too: a link sends a chooser only when the callback is given and the bank lists `rememberedChoice: true` (new `Bank.rememberedChoice`; `sync` still uses `accountChoice`), otherwise it behaves as before. `profiles.create` with a chooser writes its first envelope as `v: 2` with a pending marker (a choice is owed), so a replayed first envelope never reads everything. New `ChoiceRequiredError` (`choice_required`): the saved choice no longer matches the login and nobody was there to choose, so nothing was read. Answers are validated before anything is sent: a non-boolean `remember` or unknown keys fail `choice_invalid`. Needs crypto 0.5.0 (revised) and an API with remembered choice.
- **Account choice.** `onAccountChoice(accounts, { max, expiresAt })` on `profiles.sync` and `profiles.syncOnce` lets the customer pick which accounts are read. The account list is sealed to a throwaway per-job key that is wiped afterwards. Banks report support as `accountChoice` in `banks.list()`; for a bank without it, or without the option, no chooser is sent and nothing changes. New `ChoiceAccount` type, `awaiting_account_choice` status stage, and `choice_invalid` / `choice_expired` error codes. Needs crypto 0.4.0 and an API with account choice.
- Test logins `user_single` (one account: with account choice on, nothing is asked) and `user_profiles` (a personal and a business profile; the offered accounts carry `profile`).

## 0.8.0 — 2026-12-10

- **Hosted links name their customer key.** `linkRequests.create` / `accessRequests.create` (and `get`) return a `url` ending in `#protocol=v2&kid=ck_…`, written by the client: the `customerKeyId` you passed, otherwise the key the API reported. link.banklink.co.za refuses to lock the customer's login to any other key. Browsers never send a fragment to a server, so the binding can't be changed after you hand the link out. Send the URL unchanged.
- `create` throws `KeyMismatchError` (and revokes the new link) if the API answers with a different key than the `customerKeyId` you passed, or if the client's configured `key` can't open what the link would produce.
- New export `bindHostedUrl(url, kid)` from `@banklink/sdk/v2`, for links stored before this release.
- **v2 sandbox.** A test key (`sk_test_…`) with the `v2` scope now works with every v2 call: same requests, results, progress events and errors as live, on synthetic data. No bank is contacted and nothing is billed. See docs.banklink.co.za/v2/sandbox.
- Test keys trust only the sandbox worker root (`SANDBOX_ROOT_KEYS`, exported) and live keys only the production roots, so a sandbox job can't release anything to a real worker, and a live job never to the sandbox.
- Sandbox host lists never touch `hostVersionCache`, so one cache can serve live and test clients.
- With a test key the customer key is derived from the seed under a sandbox HKDF label, so the same seed gives a different key pair in test mode and a test-key client can never unwrap a live saved login. Use a separate seed for test mode all the same.
- With a test key, `profiles.create` and `profiles.syncOnce` accept only the sandbox test usernames (`SANDBOX_USERNAMES`) and throw `SandboxLoginOnlyError` before any request otherwise, so a real login is never sent to the sandbox. Every other field is replaced with a fixed value derived from the test username (`sandboxFields`) before anything is encrypted, so nothing passed there leaves the process.
- Test logins: `user_locked` fails with `bank_login_failed`, as live; new `user_banking_off` fails with `online_banking_disabled`.
- Hosted request URLs are checked before they're returned: they must be on the hosted page (`hostedOrigin` option, default `https://link.banklink.co.za`) and carry a request token of the right kind whose mode matches the key (live keys `lr2_`/`ar2_`, or pre-December `lr_`/`ar_`; test keys `lr2_test_`/`ar2_test_`). Otherwise `HostedUrlInvalidError` (new export) is thrown and a link just created is revoked. A link without a named key gets `#protocol=v2` from the client.
- `sandbox_limit` (a test-mode quota) is passed through as its own `CeremonyError` code.

## 0.7.0 — 2026-12-03

- **Post-quantum by default.** `postQuantum` is now on unless set to `false`. `keys.init`, `keys.rotate` and one-off jobs use suite-2 keys (X-Wing + Ed25519/ML-DSA-65), and every job refuses a worker whose per-job key is classical. Production workers have issued post-quantum per-job keys since 2026-12-03.
- Existing classical keys keep working unchanged. Run `keys.upgradeToPostQuantum()` once to protect saved profiles; it keeps the same seed. Upgrade every process that uses the key to 0.6.0 or later first, because 0.5.x and earlier can't use a suite-2 key.
- A seed registered by 0.7.0 gets its suite-2 kid, not the suite-1 kid 0.6.0 would register. Clients from 0.6.0 on recognise both.
- `postQuantum: false` restores the 0.6 behaviour, for an API or worker that predates suite 2.

## 0.6.0 — 2026-12-03

- Post-quantum v2 (crypto 0.3.0, suite 2): X-Wing (ML-KEM-768 + X25519) encryption and Ed25519 + ML-DSA-65 signatures, following the December 2026 NSA/CISA guidance and industry statement on NIST post-quantum cryptography.
- `postQuantum: true` registers and rotates to post-quantum keys, uses post-quantum one-off keys, and refuses any worker whose per-job key is classical.
- `keys.upgradeToPostQuantum()` moves the organisation's key and every saved profile to the post-quantum key derived from the **same seed**. It needs no new backup and no bank login, and is safe to repeat.
- The client recognises a seed's registered key in either suite, so mixed fleets keep working during an upgrade.
- Every request sends `Banklink-PQ: 1`, so the API asks workers for post-quantum per-job keys even for classical customer keys. Older APIs ignore the header.
- Recommend Node 24+, which also negotiates post-quantum TLS (X25519MLKEM768) with the API.

## 0.5.1 — 2026-12-01

- Update the README: v2 is available to every organisation with a live API key that has the `v2` scope. No code changes.

## 0.5.0 — 2026-11-27

- Add customer-key hosted link and access requests with creation, status, revocation and one-time sealed-result collection.
- Add local private-seed generation and signed public-key export for named dashboard customer keys.
- Bind saved hosted links to a selected customer key and expose hosted request types.
- Keep completed results collectible with their original key after rotation and reject mismatched keys before collection.
- Preserve safe customer-key error codes in the v2 client.

## 0.4.0 — 2026-11-19

- Capitec QR progress for v1 link and manual sync, with an explicit retry within
  15 seconds. The old Capitec OTP method and session token are removed.
- v2 QR scan statuses and a retry action on `qr_expired`, so Capitec works in v2.
- Add `OnlineBankingDisabledError` (`online_banking_disabled`), a subclass of
  `BankLoginFailedError`, for Capitec profiles with Online Banking switched off.

## 0.3.0 — 2026-11-13

- Add `BanklinkV2` for customer-held keys, encrypted profiles, sealed jobs and local result decryption. V2 requires an enabled organisation and an explicitly scoped live API key.
- One-off `profiles.syncOnce` uses a throwaway key and needs no saved customer seed.
- Add `onStatus` progress events, including bank-app approval deadlines and resends.
- Bundle crypto 0.2.1 with two pinned production worker roots; verify signed worker lists and tickets before releasing credentials.
- Add `FileVersionCache` via `@banklink/sdk/local`. The default export retains v1 compatibility and the 0.2.0 webhook helpers.
- CLI and MCP remain on hold: no executable, MCP export, or CLI/MCP build files are published.

## 0.2.0 — 2026-10-01

### Added
- `constructWebhookEvent()` and `verifyWebhookSignature()` to verify the
  `Banklink-Signature` header on webhook deliveries, with replay protection and
  support for both secrets during a rotation. `WebhookSignatureError` is thrown
  when verification fails.
- `redirectUrl` on `requests.createLink()` and `requests.createAccess()`.
- `OrgNotVerifiedError` (HTTP 403, `org_not_verified`), thrown when creating a
  live link or access request before your link profile is verified.
- `HostedRequest` now types `kind`, `name`, `redirect_url`, `completed_at`,
  `last_error` and `delivery_error`. New `WebhookEvent`, `WebhookEventType` and
  `RedirectStatus` types.

### Fixed
- API errors are parsed from the `{ error: { code, message } }` envelope. Error
  messages previously read `[object Object]` and every error's `code` was
  `api_error`; they now carry the API's message and code.

### Changed
- Live webhook URLs for link and access requests must be https on your verified
  domain (enforced by the API).

## 0.1.0

- Initial release: accounts, transactions, balances, bank linking, hosted link
  and access requests.
