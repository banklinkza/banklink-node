import { b64uDecode, compact, fromUtf8, sha256b64u, utf8 } from "./encoding.js";
import { fail } from "./errors.js";
import { assertFields } from "./envelope.js";
import { hpkeOpen, hpkeSeal } from "./hpke.js";
import { decodeEncPublicKey, isPostQuantumEncKey } from "./suite.js";
import {
  assertCustomerPublicKey, signDomain, verifyDomain, type ChooserKeys, type ChooserPublicKey, type CustomerKeys, type CustomerPublicKey,
} from "./keys.js";
import { defaultClock, defaultRng, isTimestamp, toTimestamp, type RuntimeOpts } from "./runtime.js";
import { assertTicket, ticketHash, type Ticket } from "./ticket.js";

export type ReleasePayloadMode = "dek" | "fields" | "otp" | "choice";

/** Sync parameters travel inside the sealed release, so the API never learns them. */
export interface ReleaseRequestParams {
  accounts?: string[];
  fromDate?: string;
  toDate?: string;
}

export interface Release {
  v: 1;
  type: "bl.release";
  ticketHash: string;
  mode: ReleasePayloadMode;
  dek?: string;
  fields?: Record<string, string>;
  device?: Record<string, unknown>;
  otp?: string;
  customer?: CustomerPublicKey;
  rekeyTo?: CustomerPublicKey;
  /**
   * 08 §7.2: the key a hosted link's saved login is locked to. `fields` mode on a `link` or `sync` ticket with a profileId
   * only (a saved link or, from 0.6.0, a saved fetch), and required there with a chooser; `encPub` must equal
   * `customer.encPub`, so a release can't send the login to any key but the one the result is sealed to.
   */
  saveTo?: CustomerPublicKey;
  /**
   * Reconnect links (0.7.0, link-reconnect §8.1): the credential version of the envelope locked to `saveTo`. Only with
   * `saveTo`; an integer from 2 to 2147483647. Absent = 2 (a new link's page envelope is version 1).
   */
  saveVersion?: number;
  request?: ReleaseRequestParams;
  /**
   * Account choice (08 §2.1, §7.2): the key the account list is sealed to, and optionally the most accounts that may be
   * chosen (`max`, 1–50). `dek`/`fields` on `sync` or `link` only.
   */
  chooser?: ChooserPublicKey;
  /** Mode `choice` only (08 §2.3): the refs the customer chose. */
  accounts?: string[];
  /** Mode `choice` only (08 §7.2): save (true) or forget (false) the choice on the saved login; absent = no change. */
  remember?: boolean;
}

/** Account refs are opaque, worker-chosen ids (08 §2.2). */
export const ACCOUNT_REF_RE = /^[a-z0-9]{1,16}$/;
export const MAX_CHOICE_ACCOUNTS = 50;

/** 1–50 unique refs, each matching ACCOUNT_REF_RE. */
const isRefList = (a: unknown): a is string[] =>
  Array.isArray(a) && a.length >= 1 && a.length <= MAX_CHOICE_ACCOUNTS
  && a.every((r) => typeof r === "string" && ACCOUNT_REF_RE.test(r)) && new Set(a).size === a.length;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertRequestParams(r: unknown): ReleaseRequestParams {
  const x = r as ReleaseRequestParams;
  if (!x || typeof x !== "object" || Array.isArray(x)) fail("release_invalid");
  if (x.accounts !== undefined && (!Array.isArray(x.accounts) || x.accounts.length > 50 || !x.accounts.every((a) => typeof a === "string" && a.length > 0 && a.length <= 64))) fail("release_invalid");
  if (x.fromDate !== undefined && !(typeof x.fromDate === "string" && DATE_RE.test(x.fromDate))) fail("release_invalid");
  if (x.toDate !== undefined && !(typeof x.toDate === "string" && DATE_RE.test(x.toDate))) fail("release_invalid");
  return compact({ accounts: x.accounts, fromDate: x.fromDate, toDate: x.toDate });
}

const keyOrFail = (k: unknown): CustomerPublicKey => {
  try {
    return assertCustomerPublicKey(k);
  } catch {
    fail("release_invalid");
  }
};

/**
 * 08 §2.1, §7.2: a chooser only on sync or link, never with named accounts, and never a downgrade: when the customer's
 * encryption key is post-quantum, the account list must not travel under X25519. W4a: an optional `max`, an integer
 * from 1 to MAX_CHOICE_ACCOUNTS.
 */
function assertChooser(c: unknown, ticket: Ticket, customer: CustomerPublicKey, request: ReleaseRequestParams | undefined): ChooserPublicKey {
  const x = c as ChooserPublicKey;
  if (!x || typeof x !== "object" || Array.isArray(x) || typeof x.encPub !== "string") fail("release_invalid");
  try {
    decodeEncPublicKey(x.encPub);
  } catch {
    fail("release_invalid");
  }
  if (x.max !== undefined && !(Number.isInteger(x.max) && x.max >= 1 && x.max <= MAX_CHOICE_ACCOUNTS)) fail("release_invalid");
  if (ticket.operation !== "sync" && ticket.operation !== "link") fail("release_invalid");
  if (request?.accounts !== undefined && request.accounts.length > 0) fail("release_invalid");
  if (isPostQuantumEncKey(customer.encPub) && !isPostQuantumEncKey(x.encPub)) fail("release_invalid");
  return compact({ encPub: x.encPub, max: x.max });
}

/** Validate a release against the ticket it was sealed to (00 §9). Returns a clean copy. */
export function assertRelease(r: unknown, ticket: Ticket): Release {
  const x = r as Release;
  const th = ticketHash(ticket);
  if (!x || x.v !== 1 || x.type !== "bl.release" || x.ticketHash !== th) fail("release_invalid");
  const base = { v: 1 as const, type: "bl.release" as const, ticketHash: th };

  if (x.mode === "otp") {
    if (typeof x.otp !== "string" || x.otp.length < 1 || x.otp.length > 32) fail("release_invalid");
    if (x.dek !== undefined || x.fields !== undefined || x.customer !== undefined || x.rekeyTo !== undefined || x.request !== undefined
      || x.chooser !== undefined || x.accounts !== undefined || x.remember !== undefined || x.saveTo !== undefined
      || x.saveVersion !== undefined) fail("release_invalid");
    return { ...base, mode: "otp", otp: x.otp };
  }
  if (x.mode === "choice") {
    // Bound to the ticket like otp; no approval, so nothing else may ride along.
    if (!isRefList(x.accounts)) fail("release_invalid");
    if (x.remember !== undefined && typeof x.remember !== "boolean") fail("release_invalid");
    if (x.dek !== undefined || x.fields !== undefined || x.device !== undefined || x.otp !== undefined || x.customer !== undefined
      || x.rekeyTo !== undefined || x.request !== undefined || x.chooser !== undefined || x.saveTo !== undefined
      || x.saveVersion !== undefined) fail("release_invalid");
    return compact({ ...base, mode: "choice" as const, accounts: [...x.accounts], remember: x.remember });
  }
  if (x.mode !== ticket.releaseMode) fail("release_invalid");
  const customer = keyOrFail(x.customer);
  const request = x.request === undefined ? undefined : assertRequestParams(x.request);
  if (x.otp !== undefined || x.accounts !== undefined || x.remember !== undefined) fail("release_invalid");
  const chooser = x.chooser === undefined ? undefined : assertChooser(x.chooser, ticket, customer, request);

  if (x.mode === "dek") {
    if (typeof x.dek !== "string") fail("release_invalid");
    try {
      b64uDecode(x.dek, 32);
    } catch {
      fail("release_invalid");
    }
    if (x.fields !== undefined || x.device !== undefined || x.saveTo !== undefined || x.saveVersion !== undefined) fail("release_invalid");
    let rekeyTo: CustomerPublicKey | undefined;
    if (ticket.operation === "rekey") {
      rekeyTo = keyOrFail(x.rekeyTo);
      if (rekeyTo.kid === customer.kid) fail("release_invalid");
      // No downgrade: credentials locked to a post-quantum key never move to a classical one.
      if (isPostQuantumEncKey(customer.encPub) && !isPostQuantumEncKey(rekeyTo.encPub)) fail("release_invalid");
      if (request !== undefined) fail("release_invalid");
    } else if (x.rekeyTo !== undefined) {
      fail("release_invalid");
    }
    return compact({ ...base, mode: "dek" as const, dek: x.dek, customer, rekeyTo, request, chooser });
  }

  // fields
  try {
    assertFields(x.fields);
  } catch {
    fail("release_invalid");
  }
  if (x.dek !== undefined || x.rekeyTo !== undefined) fail("release_invalid");
  if (x.device !== undefined && (typeof x.device !== "object" || x.device === null || Array.isArray(x.device))) fail("release_invalid");
  // A saved link (08 §7.2) or, from 0.6.0, a saved fetch: a fields-mode sync for a saved login (link-account-modes §2).
  const saved = (ticket.operation === "link" || ticket.operation === "sync") && ticket.profileId !== null;
  let saveTo: CustomerPublicKey | undefined;
  if (x.saveTo !== undefined) {
    if (!saved) fail("release_invalid");
    saveTo = keyOrFail(x.saveTo);
    // The saved login goes only to the key the result is sealed to (which also rules out a suite downgrade).
    if (saveTo.encPub !== customer.encPub) fail("release_invalid");
    if (isPostQuantumEncKey(customer.encPub) && !isPostQuantumEncKey(saveTo.encPub)) fail("release_invalid");
  }
  // 08 §7.2, link-account-modes §8.1: a choice on a saved fields-mode link or fetch can only be kept by locking the new
  // login to saveTo.
  if (chooser && saved && !saveTo) fail("release_invalid");
  // link-reconnect §8.1: the version the saved login is re-locked at, for a reconnect of a profile already at N > 0.
  const saveVersion = x.saveVersion;
  if (saveVersion !== undefined && (!saveTo || !Number.isSafeInteger(saveVersion) || saveVersion < 2 || saveVersion > 2147483647)) {
    fail("release_invalid");
  }
  return compact({ ...base, mode: "fields" as const, fields: x.fields, device: x.device, customer, saveTo, saveVersion, request, chooser });
}

/** Seal a release to the worker's temporary key from the ticket. Payload is plain JSON (it may carry floats in device state). */
export async function sealRelease(release: Release, ticket: Ticket, opts: RuntimeOpts = {}): Promise<string> {
  const t = assertTicket(ticket);
  const clean = assertRelease(release, t);
  return hpkeSeal(t.workerTempPub, "bl/release/v1", utf8(clean.ticketHash), utf8(JSON.stringify(clean)), opts.rng ?? defaultRng);
}

export async function openRelease(sealed: string, tempPriv: Uint8Array, ticket: Ticket): Promise<Release> {
  const t = assertTicket(ticket);
  const th = ticketHash(t);
  const pt = await hpkeOpen(tempPriv, t.workerTempPub, "bl/release/v1", utf8(th), sealed, "release_invalid");
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromUtf8(pt));
  } catch {
    fail("release_invalid");
  } finally {
    pt.fill(0);
  }
  return assertRelease(parsed, t);
}

export function releaseHash(sealed: string): string {
  try {
    return sha256b64u(b64uDecode(sealed));
  } catch {
    fail("release_invalid");
  }
}

// ── approval (00 §10) ────────────────────────────────────────────────────────

export const APPROVAL_DOMAIN = "bl/approval/v1";

export interface Approval {
  v: 1;
  type: "bl.approval";
  fetchId: string;
  ticketHash: string;
  releaseHash: string;
  kid: string;
  decidedAt: string;
}

export function signApproval(input: { fetchId: string; ticketHash: string; releaseHash: string }, keys: CustomerKeys, opts: RuntimeOpts = {}): { approval: Approval; approvalSig: string } {
  const approval: Approval = {
    v: 1, type: "bl.approval", fetchId: input.fetchId, ticketHash: input.ticketHash, releaseHash: input.releaseHash,
    kid: keys.kid, decidedAt: toTimestamp((opts.now ?? defaultClock)()),
  };
  return { approval, approvalSig: signDomain(APPROVAL_DOMAIN, approval, keys.sigPriv) };
}

/** Throws approval_invalid unless the approval is signed by `sigPub` and binds exactly these values. */
export function verifyApproval(
  approval: unknown,
  signature: string,
  sigPub: string,
  expect: { fetchId: string; ticketHash: string; releaseHash: string; kid: string },
): Approval {
  const a = approval as Approval;
  if (!a || a.v !== 1 || a.type !== "bl.approval" || !isTimestamp(a.decidedAt)) fail("approval_invalid");
  for (const k of ["fetchId", "ticketHash", "releaseHash", "kid"] as const) if (a[k] !== expect[k]) fail("approval_invalid");
  const clean: Approval = { v: 1, type: "bl.approval", fetchId: a.fetchId, ticketHash: a.ticketHash, releaseHash: a.releaseHash, kid: a.kid, decidedAt: a.decidedAt };
  if (typeof signature !== "string" || !verifyDomain(APPROVAL_DOMAIN, clean, signature, sigPub)) fail("approval_invalid");
  return clean;
}

// ── sealed result (00 §11) ───────────────────────────────────────────────────

export interface ResultPayload {
  v: 1;
  type: "bl.result";
  jobId: string;
  operation: Ticket["operation"];
  data: unknown;
}

export async function sealResult(payload: Omit<ResultPayload, "v" | "type">, customer: CustomerPublicKey, th: string, opts: RuntimeOpts = {}): Promise<string> {
  const c = assertCustomerPublicKey(customer);
  const body: ResultPayload = { v: 1, type: "bl.result", jobId: payload.jobId, operation: payload.operation, data: payload.data ?? null };
  return hpkeSeal(c.encPub, "bl/result/v1", utf8(th), utf8(JSON.stringify(body)), opts.rng ?? defaultRng);
}

export async function openResult(sealed: string, keys: CustomerKeys, th: string, expect: { jobId: string }): Promise<ResultPayload> {
  const pt = await hpkeOpen(keys.encPriv, keys.encPub, "bl/result/v1", utf8(th), sealed, "decrypt_failed");
  let r: ResultPayload;
  try {
    r = JSON.parse(fromUtf8(pt));
  } catch {
    fail("decrypt_failed");
  }
  if (!r || r.v !== 1 || r.type !== "bl.result" || r.jobId !== expect.jobId) fail("decrypt_failed");
  return r;
}

// ── sealed account list (08 §2.2) ────────────────────────────────────────────

export const ACCOUNTS_INFO = "bl/accounts/v1";

/** One account on the login, as the worker lists it for the chooser. `number` is the bank's full formatting; mask it for display. */
export interface ChoiceAccount {
  ref: string;
  name: string;
  number: string;
  type?: string;
  profile?: string;
  /** 08 §7.2: the account is in the saved choice, so a UI can pre-tick it. Only ever the literal true. */
  remembered?: true;
}

export interface AccountsPayload {
  v: 1;
  type: "bl.accounts";
  jobId: string;
  choiceExpiresAt: string;
  /** Cap on how many accounts may be chosen (documents use 1). */
  max?: number;
  accounts: ChoiceAccount[];
}

const isStr = (s: unknown, max: number): s is string => typeof s === "string" && s.length <= max;

/** Strict shape check. Returns a clean copy (unknown keys dropped); throws `code` on anything else. */
export function assertAccountsPayload(p: unknown, code: "format_invalid" | "decrypt_failed" = "format_invalid"): AccountsPayload {
  const x = p as AccountsPayload;
  if (!x || typeof x !== "object" || Array.isArray(x) || x.v !== 1 || x.type !== "bl.accounts"
    || typeof x.jobId !== "string" || x.jobId.length < 1 || x.jobId.length > 128 || !isTimestamp(x.choiceExpiresAt)) fail(code);
  if (x.max !== undefined && !(Number.isSafeInteger(x.max) && x.max >= 1)) fail(code);
  if (!Array.isArray(x.accounts) || x.accounts.length < 1 || x.accounts.length > MAX_CHOICE_ACCOUNTS) fail(code);
  const accounts = x.accounts.map((a): ChoiceAccount => {
    if (!a || typeof a !== "object" || Array.isArray(a) || typeof a.ref !== "string" || !ACCOUNT_REF_RE.test(a.ref)
      || !isStr(a.name, 120) || !isStr(a.number, 40)
      || (a.type !== undefined && !isStr(a.type, 40)) || (a.profile !== undefined && !isStr(a.profile, 120))
      || (a.remembered !== undefined && a.remembered !== true)) fail(code);
    return compact({ ref: a.ref, name: a.name, number: a.number, type: a.type, profile: a.profile, remembered: a.remembered });
  });
  if (new Set(accounts.map((a) => a.ref)).size !== accounts.length) fail(code);
  return compact({ v: 1 as const, type: "bl.accounts" as const, jobId: x.jobId, choiceExpiresAt: x.choiceExpiresAt, max: x.max, accounts });
}

export async function sealAccounts(payload: AccountsPayload, chooser: ChooserPublicKey, th: string, opts: RuntimeOpts = {}): Promise<string> {
  const body = assertAccountsPayload(payload);
  return hpkeSeal(chooser.encPub, ACCOUNTS_INFO, utf8(th), utf8(JSON.stringify(body)), opts.rng ?? defaultRng);
}

export async function openAccounts(sealed: string, chooser: ChooserKeys, th: string, expect: { jobId: string }): Promise<AccountsPayload> {
  const pt = await hpkeOpen(chooser.encPriv, chooser.encPub, ACCOUNTS_INFO, utf8(th), sealed, "decrypt_failed");
  let parsed: unknown;
  try {
    parsed = JSON.parse(fromUtf8(pt));
  } catch {
    fail("decrypt_failed");
  }
  const r = assertAccountsPayload(parsed, "decrypt_failed");
  if (r.jobId !== expect.jobId) fail("decrypt_failed");
  return r;
}
