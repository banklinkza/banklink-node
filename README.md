# @banklink/sdk

Official Banklink SDK for TypeScript and Node.js. Version **0.11.0**, Node 20+. The v2 client bundles `@banklink/crypto` with two production worker roots pinned. V2 is available to every organisation. Your live API key needs the `v2` scope, which you can [turn on for a key](https://docs.banklink.co.za/v2/api-keys) in the dashboard. For Python integrations, see the [Python v2 guide](https://docs.banklink.co.za/v2/python).

## Customer-held-key v2

```ts
import { BanklinkV2 } from '@banklink/sdk';
// Also: import { BanklinkV2 } from '@banklink/sdk/v2';
import { FileVersionCache } from '@banklink/sdk/local';
const banklink = new BanklinkV2({
  apiKey: process.env.BANKLINK_API_KEY!,
  keyProvider: async () => loadSeedFromYourSecretManager(),
  hostVersionCache: new FileVersionCache('/private/user-owned-directory/host-version'),
});
const profile = await banklink.profiles.create({ bank: 'fnb', fields: { username, password } });
const result = await banklink.profiles.sync(profile.id, {
  accounts: ['account-id'], fromDate: '2026-10-01',
  onOtp: async () => collectOtpPrivately(),
  signal: abortController.signal,
});
```

`key` and `keyProvider` are mutually exclusive. The provider loads lazily; it must return the same current seed throughout an operation. Fields, account/date parameters and OTP are sealed locally. The API receives only public registration, envelope and sealed ceremony payloads. Results are opaque worker JSON, returned as `unknown` for caller validation. Create returns `{id, bankId, data}`. Never log secrets or whole transport bodies.

Supported: `keys.init(backedUpSeed?)`, `current()`, `pending()`, `rotate(backedUpTargetSeed)`, `banks.list()`, `profiles.create/list/delete/verify/sync/syncOnce`. Verify uses a link job; syncOnce takes `{bank, fields, ...jobOptions}`. Every job method accepts `onOtp` (and `create`/`verify`/`sync`/`syncOnce` accept `onAccountChoice`), `signal`, `timeoutMs` and sealed request options `accounts/fromDate/toDate`. Without `onOtp`, OTP cancels the active job and throws `OtpRequiredError`.

Back up seeds **before** registration/rotation. SDK `keys.init()` returns a generated seed; interactive apps should instead generate/back up a seed with the crypto package before passing it to `keys.init(seed)`. A caller that loses the init return value still needs its prior backup. Lost seed means re-linking; Banklink can't recover it and the portal has no reset.

**Rotating your key** (`keys.rotate(backedUpTargetSeed, {rollDataKeys?})`) re-wraps each profile's data key locally: it fetches the profile's `W` (never `C`), opens it with the old key, seals the same data key to the new key, checks the result, and sends it with an approval signed by the old key. No worker job and no bank login. During a partial rotation keep **both** old and target seeds and call `keys.rotate(theSameTargetSeed)` again; profiles already on the target are skipped using public metadata `kid`. Don't run syncs with the old seed while a rotation is in progress (a profile with a live job can't be re-wrapped and returns `job_exists`; retry after it finishes). The client's seed changes only after completion. The data key itself changes on the next successful job; if the old seed may have leaked, pass `rollDataKeys: true` (one verify job per profile) or call `profiles.verify(id)` for each profile with the new seed.

**IP allowlists:** when an API key is restricted to IP addresses or CIDR ranges, calls from elsewhere fail with `CeremonyError` code `ip_not_allowed`. The [v2 sandbox](https://docs.banklink.co.za/v2/sandbox) requires SDK 0.8.0 or later to use a v2-enabled `sk_test_` key. SDK 0.7.0 supports live v2 and the v1 sandbox.

Default bounds: HTTP 10 seconds/3 MiB, job execution 240 seconds, polling from 250 ms backing off to 2 s, at most three OTP prompts. Options: `requestTimeoutMs`, `timeoutMs`, `pollIntervalMs`. Releases, OTP and collection are never retried, except after a 429 (refused before it was handled, so safe to resend). If a release/collection response is lost, start a fresh job; the result may be unrecoverable. Failures attempt DELETE with an independent HTTP deadline; worker TTL is the fallback. A create response lost before the job id is known cannot be explicitly cancelled. Profile creation may have succeeded even if verification fails; inspect metadata and verify or delete it.

Typed coarse errors from `/v2`: `KeyRequiredError`, `KeyMismatchError`, `TicketInvalidError`, `OtpRequiredError`, `BankLoginFailedError`, `JobExpiredError`, base `CeremonyError` with `code`. HTTP 429 is retried up to four times when `Retry-After` is 15 s or less; a longer `Retry-After` (for example the per-profile limit of 3 bank logins per 10 minutes) fails at once as `rate_limited` with `retryAfterMs`. Limits are per organisation, shared by all its keys: 60 requests a minute (job polls counted separately) and 10 bank logins a minute. No raw transport errors/stacks or remote messages are exposed by v2. HTTPS is required except loopback HTTP. Test roots require explicit constructor `test: {allowTestRoot: true}`;  Production empty pins fail closed. Host-list versions are monotonic in memory. Optional `FileVersionCache` uses private files, serializes writes within its instance and must have one process/instance owner; use a serialized external `VersionCache` for concurrent processes. Protect backups/cache against deletion/rollback with your local security policy.

## Post-quantum by default

Since 0.7.0 the client is post-quantum unless you pass `postQuantum: false`. `keys.init`, `keys.rotate` and one-off jobs use suite-2 keys: X-Wing (ML-KEM-768 + X25519) encryption and Ed25519 + ML-DSA-65 signatures. Every job refuses a worker whose per-job key is classical.

An organisation registered with an older SDK keeps its classical key, and it keeps working. To protect it and all of its saved profiles, call `await banklink.keys.upgradeToPostQuantum()` once. It keeps the **same seed**, so you need no new backup. It re-wraps locally with no bank logins and is safe to repeat after an interruption. Upgrade every process that uses the key to 0.6.0 or later first: 0.5.x and earlier can't use a suite-2 key. Clients in either mode recognise a seed's key in either suite. `postQuantum: false` restores the classical behaviour of 0.6 and earlier; you only need it against an API or worker that predates suite 2.

Use Node 24 or later: its OpenSSL 3.5 also negotiates post-quantum TLS (X25519MLKEM768) with the API. Node 20 and 22 use classical X25519.

## Hosted links and named public keys

With an approved link profile, you can send the customer a link that saves the encrypted login and fetches transactions in one sign-in. The hosted page locks the login to your customer key. Your application can authorise later refreshes with the same key.

```ts
const link = await banklink.linkRequests.create({
  reference: 'customer-4821',
  bankId: 'fnb',
  fetchTransactions: true,
});
// Send link.url to the account holder, then wait for completion.
const { profileId, data } = await banklink.linkRequests.result(link.id);
// data contains the first transactions. Keep profileId for later refreshes.
```

From 0.9.0, `fetchTransactions` defaults to true on saved links. The first fetch and later refreshes respect the accounts selected on the hosted page. A bank without account choice returns all accounts. Each successful live fetch costs one credit per started ten accounts, or one credit for all accounts on trial. Calling `profiles.sync` starts another fetch. To set up a login without fetching, pass `fetchTransactions: false`. Omit this option on access requests. Existing setup links still return account details only.

Pass `customization: 'lending_v1'` to use one of your [link customizations](https://docs.banklink.co.za/v2/hosted-links#customize-the-hosted-page) for the hosted page; without it, your `default` applies.

`linkRequests` and `accessRequests` provide `create`, `get`, `revoke` and `result`. `result` opens the sealed result within 24 hours of completion. If it fails on the way, call it again: the API deletes its copy once the SDK has opened it. A completed result stays encrypted with its original key through rotation, so retain that seed until its outstanding results have been collected or expired. Completion webhooks contain ids only. See [Hosted links](https://docs.banklink.co.za/v2/hosted-links) for bank coverage and account choice.

Use `banklink.keys.generate()` to generate a private seed locally. Back it up in your secret manager and configure the client with `key` or `keyProvider`. `await banklink.keys.publicKey(workspaceId)` exports the signed public registration beginning with `blpub_v1_`, which you can name and add under Settings → Customer keys. Passing the workspace id makes the export local. Omitting it resolves the organisation through the API. The private seed stays in your systems.

Each workspace has one API key (the customer key your systems hold), plus a key the dashboard makes in each team member's browser. The stable `ck_…` id selects a key in the SDK's `customerKeyId` field or `customer_key_id` on `POST /v1/link-requests`. Pending links must be recreated after rotating away from their selected key.

## One-off fetches and progress

A one-off fetch needs a live API key with the `v2` scope, but no saved customer seed or key registration. The SDK creates a throwaway key in memory for the job and wipes its key buffers afterwards. If the connection drops before the result arrives, the key stays in this client's memory for `profiles.result(jobId)`, for 25 minutes at most.

If a fetch ends with `transport_error` or `timeout`, it may have finished without you. `await banklink.profiles.result(error.jobId)` returns its result again within 15 minutes, without contacting the bank and without another charge. See [When a fetch fails](https://docs.banklink.co.za/v2/fetch-errors#timeout-and-transport_error).

```ts
import { BanklinkV2 } from '@banklink/sdk/v2';

const banklink = new BanklinkV2({ apiKey: process.env.BANKLINK_API_KEY! });
const result = await banklink.profiles.syncOnce({
  bank: 'fnb',
  fields: await collectBankLoginPrivately(),
  onOtp: async () => collectOtpPrivately(),
  onStatus(status) {
    // Show coarse progress only; never log credentials, OTPs or results.
    if (status.stage === 'awaiting_approval') showApprovalDeadline(status.expiresAt);
  },
});
```

`onStatus` reports `preparing`, `signing_in`, `awaiting_approval`, `awaiting_otp`, `fetching` and `decrypting`. Stages can be skipped. An approval event includes `expiresAt` and may include `resent` when the bank sends another notification. The callback's errors are ignored so display failures do not break jobs.

## Choosing accounts

Pass `onAccountChoice` to `profiles.create`, `profiles.verify`, `profiles.sync` or `profiles.syncOnce` to let the customer pick which accounts are read. The SDK makes a throwaway key for the job; the worker signs in, then sends the list of accounts on the login sealed to that key, so only your process can read it. Return the `ref`s to read, or `{ accounts, remember }`. Nothing is fetched for the others, and only chosen accounts are billed.

```ts
const result = await banklink.profiles.syncOnce({
  bank: 'fnb',
  fields: await collectBankLoginPrivately(),
  onAccountChoice: async (accounts, { max, expiresAt }) => {
    // accounts: { ref, name, number, type?, profile? }[]. `number` is unmasked: mask it before showing it.
    return await askCustomerToPick(accounts, { max, expiresAt }); // string[] of refs
  },
});
```

- Look for `accountChoice: true` in `banks.list()` (`sync`, `syncOnce`) and `rememberedChoice: true` (`profiles.create`, `profiles.verify`: a link without it behaves as without the option, and nothing is asked). For a bank without the matching flag, no chooser is sent and the fetch reads every account as it does today, and the callback is not called.
- Without `onAccountChoice`, no chooser is sent. A saved login that remembers a choice then reads only those accounts; if none of them is left it, or a choice is still owed, fails with `ChoiceRequiredError` (`choice_required`) and reads nothing. To recover, run `profiles.verify(id, { onAccountChoice })` (a link always saves the choice), or a `sync` whose `onAccountChoice` returns `{ accounts, remember: true }`; returning plain refs does not fix it.
- Remembering: return `{ accounts: string[]; remember?: boolean }` instead of a list. `remember: true` saves this choice as the saved login's scope, so later `sync` calls read only those accounts, with or without the customer present. `false` or absent means this fetch only: a choice already saved is kept. On `profiles.create` and `profiles.verify` the choice is always saved. `profiles.create` with a chooser marks the new login as owing a choice, so it never reads everything before one is made. `syncOnce` has no saved login and remembers nothing. Accounts already in the saved choice have `remembered: true` in the list you are given, so you can pre-tick them. The worker may skip the question (a single account, or the saved choice still matches), so the callback is not always called.
- Answer before `expiresAt` (at most 3 minutes). An empty list, an unknown or repeated `ref`, or more than `max` refs throws `CeremonyError` `choice_invalid`; running out of time throws `choice_expired`.
- Not combinable with `accounts`. `onStatus` also reports `awaiting_account_choice`.
- The chooser's private key is wiped when the job ends. The `ChoiceAccount` type is exported.

The API relays encrypted credentials, releases and results. The Banklink-operated worker decrypts credentials briefly to sign in to the bank and encrypts results to your job key. This is not operator-blind execution. Keep bank login collection and OTP entry in your own private input flow.

The CLI and MCP server are on hold. This release contains neither a `banklink` executable nor an `@banklink/sdk/mcp` export.

## Reproducible local simulator

From the repository root (no `.env`, DB, Redis, Pi, bank, secrets or production entry point):

```sh
npm ci --ignore-scripts --prefix banklink/sdks/crypto
npm run build --prefix banklink/sdks/crypto
(cd banklink/sdks/crypto && npm pack --pack-destination ../node/vendor)
npm ci --ignore-scripts --prefix banklink/dashboard/server
npm ci --ignore-scripts --prefix banklink/sdks/node
npm test --prefix banklink/sdks/node
npm run simulator --prefix banklink/sdks/node
```

The checked-in vendor artifact is identical to the server's crypto artifact. Rebuilding must preserve frozen vectors. The SDK bundles its installed packed crypto dependency so a local SDK tarball installs outside this checkout. The public mirror includes the customer-side crypto source for inspection.

The simulator opens an ephemeral loopback HTTP port, installs the actual API router/service with a memory repository and crypto-backed fake worker, and runs create → sync → sync → rotate (local re-wrap) → sync plus fields/OTP. It closes its listener automatically. This is not API-to-Pi integration. Read [phase 4 readiness](../../../docs/architecture/ceremony/PHASE4-SDK-READINESS.md) for exact validation and deferred production gates.

## Deprecated v1 API (compatibility)

The default and named `Banklink` export keep v1 behaviour and options; the examples below describe that legacy surface. The v1 client itself has no runtime dependencies (native `fetch`); the v2 client adds bundled `@banklink/crypto`. Old callers are never silently routed to v2. Deep source imports were never a supported API and are excluded by the exports map.

## Installation

```bash
npm install @banklink/sdk
```

## Quick Start

```typescript
import Banklink from '@banklink/sdk';

const banklink = new Banklink({ apiKey: 'bkl_live_your_api_key' });

// List all linked accounts
const { data: accounts } = await banklink.accounts.list();
console.log(accounts);

// Get transactions for an account
const { data: transactions } = await banklink.transactions.list('acc_123', { limit: 50 });
console.log(transactions);

// Auto-paginate through all transactions
for await (const txn of banklink.transactions.listAutoPaginate('acc_123', { limit: 100 })) {
  console.log(txn.date, txn.description, txn.amount);
}

// Get the balance for an account
const balance = await banklink.balances.get('acc_123');
console.log(balance.balance, balance.currency);

// Trigger a sync (ingest latest transactions)
const result = await banklink.accounts.sync('acc_123');
console.log(`Synced ${result.synced} new transactions, skipped ${result.skipped} duplicates`);
```

## Configuration

```typescript
const banklink = new Banklink({
  apiKey: 'bkl_live_your_api_key', // Required
  baseUrl: 'https://api.banklink.co.za/v1', // Optional, defaults to production
  timeout: 30000, // Optional, request timeout in ms (default: 30000)
});
```

| Option    | Type     | Default                              | Description                     |
|-----------|----------|--------------------------------------|---------------------------------|
| `apiKey`  | `string` | —                                    | Your Banklink API key (required)|
| `baseUrl` | `string` | `https://api.banklink.co.za/v1`      | API base URL                    |
| `timeout` | `number` | `30000`                              | Request timeout in milliseconds |

## Accounts

```typescript
// List all accounts
const { data: accounts } = await banklink.accounts.list();

// Get a single account
const account = await banklink.accounts.get('acc_123');

// Trigger a sync
const { synced, skipped } = await banklink.accounts.sync('acc_123');
```

## Transactions

```typescript
// List transactions (paginated)
const page = await banklink.transactions.list('acc_123', { limit: 50 });
console.log(page.data);       // Transaction[]
console.log(page.cursor);     // string | null — pass as cursor for next page

// Next page
const nextPage = await banklink.transactions.list('acc_123', {
  limit: 50,
  cursor: page.cursor ?? undefined,
});

// Auto-paginate through all transactions
for await (const txn of banklink.transactions.listAutoPaginate('acc_123')) {
  console.log(txn);
}
```

## Balances

```typescript
const balance = await banklink.balances.get('acc_123');
console.log(balance.balance);       // number | null
console.log(balance.currency);      // e.g. "ZAR"
console.log(balance.last_synced_at); // ISO timestamp or null
```

## Linking a Bank Account

```typescript
// Initiate bank linking
const result = await banklink.link.create({
  bankId: 'fnb',
  credentials: {
    username: 'your_username',
    password: 'your_password',
  },
  nickname: 'My FNB Cheque Account', // Optional
});

if (result.type === 'success') {
  console.log('Linked! Profile ID:', result.profile_id);
}
```

Capitec uses `{ username }` and a QR scan at every sign-in. From 0.4.0, pass
`onProgress` to `link.create` or `accounts.sync` to opt into
the v1 progress stream:

```typescript
await banklink.link.create({
  bankId: 'capitec', credentials: { username: accountNumber },
  onProgress: async progress => {
    if (progress.stage === 'awaiting_qr_scan') showQr(progress.qr.image, progress.qr.expiresAt);
    if (progress.stage === 'qr_expired') {
      // Ask the account holder; only request a replacement when they choose it.
      if (await wantsNewCode(progress.retryUntil)) await banklink.link.requestQrRetry(progress.retryId);
    }
  },
});
```

`showQr` and `wantsNewCode` are your UI functions. Retry offers last 15 seconds;
v1 permits three codes per sign-in. Streaming calls allow 310 seconds by
default; override with `timeoutMs`. Without `onProgress`, live Capitec returns
`qr_handoff_required`. The old `submitOtp` method has been removed.

For v2, `onStatus` receives `awaiting_qr_scan` with `image`, `expiresAt` and
`attempt`, or `qr_expired` with `retryUntil` and a `requestRetry()` action.
Call the action only after the account holder asks. v2 permits two codes.

## Hosted request links

Live requests need a verified link profile: see
[Verify your organisation](https://banklink.co.za/resources/verify-organisation-link-requests).
Until then they throw `OrgNotVerifiedError`; test keys (`sk_test_`) work straight away.
Live webhook and redirect URLs must be https on your verified domain.

```typescript
// Retains encrypted credentials for repeat syncs. The initial transactions are
// also stored in Banklink because saveData is true.
const linkRequest = await banklink.requests.createLink({
  reference: 'customer-4821',
  bankId: 'fnb',
  returnOptions: { dateFrom: '2026-08-01', dateTo: '2026-08-31' },
  destinations: [{ type: 'webhook', url: 'https://example.co.za/banklink' }],
  saveData: true,
  // Optional. Banklink appends banklink_status and banklink_reference.
  redirectUrl: 'https://example.co.za/onboarding/bank-done',
});

// Performs one fetch and delivery without storing credentials or transactions.
const accessRequest = await banklink.requests.createAccess({
  reference: 'affordability-check-774',
  destinations: [{ type: 'webhook', url: 'https://example.co.za/banklink' }],
});

// Send the hosted URL to your customer.
console.log(linkRequest.url, accessRequest.url);
```

## Verify a rental application (enabled workspaces)

In **Verify → Rules**, select the checks, then **Export rules**. Keep that template and the monthly
rent in cents with the application. Use the original registered customer key. A Verify-only key for
this example needs `verify:requests:read`, `verify:results:read` and `verify:results:ack`.
The website creating links can use a separate `verify:requests:create` key and the public customer
key ID. Only send the complete SDK link to the intended applicant.

```js
const request = await client.verifyRequests.create({
  purpose: 'rental_application', reference, dateFrom, dateTo, customerKeyId,
});
// Send request.url privately. Keep request.id with the application.
```

Use `verifyRequests.get` with the request ID to check its status, or `verifyRequests.revoke` to cancel a pending request.
Once the API request is completed, save by job ID. In this example `cases.upsert` is your own durable
database operation. It must finish before the callback returns and raise an error if the write fails.

```js
import { readFile } from 'node:fs/promises';

const template = JSON.parse(await readFile('banklink-rental-rules.json', 'utf8'));
await client.verifyRequests.saveResult(requestId, async record => {
  const checks = client.verifyRequests.evaluate(template, record, rentCents);
  await cases.upsert(record.jobId, { record, template, rentCents, checks });
});
```

The callback receives the opened records, consent, request period and job ID. Treat this as private
data. Evaluation runs locally. Each check returns `meets`, `does_not_meet` or `cant_tell`, with
a reason and note. No decision is made. Evaluate the saved record again without another bank call.
Templates are restricted to the rental purpose and never contain applicant details or a rent amount.

If the write fails, retry `verifyRequests.saveResult` for the same request within 24 hours of completion.
If a saved job only needs confirmation, call `verifyRequests.acknowledge` with its saved job ID.
For separate steps use `collect`, save, then `acknowledge`. The original `result` method still
confirms on opening. Never issue another paid request just to retry saving.

## Verifying webhooks

Every webhook carries a `Banklink-Signature` header signed with your webhook
signing secret (dashboard → Settings → Webhook signing). Verify it against the
**raw** request body before trusting the payload:

```typescript
import express from 'express';
import { constructWebhookEvent, WebhookSignatureError } from '@banklink/sdk';

app.post('/banklink', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const event = constructWebhookEvent(req.body, req.get('Banklink-Signature'), process.env.BANKLINK_WEBHOOK_SECRET!);
    if (event.event === 'link_request.completed') {
      // event.reference, event.account_number, event.transactions
    }
    res.sendStatus(200);
  } catch (err) {
    if (err instanceof WebhookSignatureError) return res.sendStatus(400);
    throw err;
  }
});
```

`verifyWebhookSignature(rawBody, header, secret, toleranceSeconds = 300)` returns
a boolean if you'd rather handle it yourself. Signatures older than the tolerance
are rejected, and either secret is accepted during the 24 hours after a rotation.
Use the `Banklink-Delivery` header to ignore duplicate deliveries.

## Error Handling

```typescript
import Banklink, {
  AuthenticationError,
  InsufficientCreditsError,
  NotFoundError,
  OrgNotVerifiedError,
  RateLimitError,
  BanklinkError,
} from '@banklink/sdk';

try {
  const account = await banklink.accounts.get('acc_doesnt_exist');
} catch (err) {
  if (err instanceof NotFoundError) {
    console.error('Account not found');
  } else if (err instanceof AuthenticationError) {
    console.error('Invalid API key');
  } else if (err instanceof RateLimitError) {
    console.error('Too many requests — back off and retry');
  } else if (err instanceof InsufficientCreditsError) {
    console.error('Account has insufficient credits');
  } else if (err instanceof OrgNotVerifiedError) {
    console.error('Verify your link profile before creating live link requests');
  } else if (err instanceof BanklinkError) {
    console.error(`API error ${err.status}: ${err.message} (code: ${err.code})`);
  } else {
    throw err; // re-throw unexpected errors
  }
}
```

### Error Classes

| Class                    | HTTP Status | Code                    |
|--------------------------|-------------|-------------------------|
| `AuthenticationError`    | 401         | `authentication_error`  |
| `InsufficientCreditsError` | 402       | `insufficient_credits`  |
| `NotFoundError`          | 404         | `not_found`             |
| `OrgNotVerifiedError`    | 403         | `org_not_verified`      |
| `RateLimitError`         | 429         | `rate_limit_exceeded`   |
| `WebhookSignatureError`  | —           | `webhook_signature_invalid` |
| `BanklinkError`          | any         | the API's error code, e.g. `bad_request` |

All error classes extend `BanklinkError`, which extends `Error`.

## Requirements

- **Node.js 18+** (uses native `fetch` and `AbortController`)
- **Zero runtime dependencies**

## License

MIT — Copyright (c) 2026 Aurvex Labs
