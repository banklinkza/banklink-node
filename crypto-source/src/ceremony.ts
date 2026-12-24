/**
 * High-level flows (contract 00 §13). These are what the SDK, API tests and worker call.
 * Each one does every check in the contract, in order, so callers can't skip a step.
 */
import { b64u, b64uDecode } from "./encoding.js";
import { fail } from "./errors.js";
import {
  assertAccountMemory, assertMeta, createEnvelope, isChoiceMemory, openC, openW, rotateEnvelope, type AccountMemory, type CredentialPlaintext, type Envelope, type EnvelopeMeta,
} from "./envelope.js";
import type { HostList } from "./hostList.js";
import { assertCustomerPublicKey, publicPart, type ChooserKeys, type ChooserPublicKey, type CustomerKeys, type CustomerPublicKey } from "./keys.js";
import {
  openAccounts, openRelease, openResult, releaseHash, sealAccounts, sealRelease, sealResult, signApproval, verifyApproval,
  type AccountsPayload, type Approval, type Release, type ReleaseRequestParams,
} from "./release.js";
import { type RuntimeOpts } from "./runtime.js";
import { isPostQuantumEncKey } from "./suite.js";
import { assertTicket, ticketHash, verifyTicket, type Operation, type ReleaseMode, type Ticket } from "./ticket.js";

/** API → SDK (00 §12.1). */
export interface ReleaseRequest {
  jobId: string;
  fetchId: string;
  expiresAt: string;
  operation: Operation;
  releaseMode: ReleaseMode;
  profile: { id: string | null; bankId: string };
  credential?: { kid: string; credentialVersion: number; W: string };
  ticket: Ticket;
  ticketSig: string;
}

/** SDK → API (00 §12.2), plus ticketHash which the SDK keeps locally to open the result. */
export interface ReleaseResponse {
  fetchId: string;
  sealedRelease: string;
  approval: Approval;
  approvalSig: string;
}

export interface CustomerReleaseInput {
  orgId: string;
  /** What the caller asked for. The ticket must match it exactly. */
  expect: { profileId: string | null; bankId: string; operation: Operation };
  fields?: Record<string, string>;
  device?: Record<string, unknown>;
  request?: ReleaseRequestParams;
  rekeyTo?: CustomerPublicKey;
  /**
   * Hosted link (08 §7.2): the org's real key, when `keys` is a per-job signer paired with its encPub.
   * A link or fetch that remembers a choice returns its saved login locked to this key. `fields` mode on a saved
   * `link` or a saved fetch (`sync` with a profileId, 0.6.0) only, and required there with a chooser.
   */
  saveTo?: CustomerPublicKey;
  /** Reconnect links (0.7.0): the version of the envelope locked to `saveTo`, 2–2147483647. Only with `saveTo`. Default 2. */
  saveVersion?: number;
  /**
   * Account choice (08 §2.1, §7.2): the worker pauses after sign-in and seals the account list to this key.
   * Sync or link only, and not together with a non-empty `request.accounts`. `max` (1–50, 0.6.0) caps how many
   * accounts may be chosen; it travels inside the sealed release, so the worker enforces it.
   */
  chooser?: ChooserPublicKey;
}

export interface CustomerReleaseOpts extends RuntimeOpts {
  /** From verifyHostList. */
  hosts: HostList;
  /**
   * Refuse workers whose per-job key is classical (X25519). Always on when the customer key itself is
   * post-quantum: sealing its DEK or fields to a classical key would undo the protection (00 §2a).
   */
  requirePostQuantum?: boolean;
}

export async function customerBuildRelease(
  req: ReleaseRequest,
  keys: CustomerKeys,
  input: CustomerReleaseInput,
  opts: CustomerReleaseOpts,
): Promise<{ response: ReleaseResponse; ticket: Ticket; ticketHash: string }> {
  if (!req || typeof req !== "object") fail("format_invalid", "bad release request");
  const mode = req.releaseMode;
  if (mode === "dek" && !req.credential) fail("format_invalid", "dek release request without credential");
  if (mode === "fields" && !input.fields) fail("format_invalid", "fields mode needs fields");
  if (mode === "dek" && input.fields) fail("format_invalid", "dek mode must not send fields");

  const ticket = verifyTicket(req.ticket, req.ticketSig, opts.hosts, {
    orgId: input.orgId,
    profileId: input.expect.profileId,
    bankId: input.expect.bankId,
    operation: input.expect.operation,
    releaseMode: mode,
    credentialVersion: mode === "dek" ? req.credential!.credentialVersion : null,
  }, opts);
  if (ticket.fetchId !== req.fetchId || ticket.jobId !== req.jobId) fail("ticket_invalid", "ticket does not match the request");
  if ((opts.requirePostQuantum || isPostQuantumEncKey(keys.encPub)) && !isPostQuantumEncKey(ticket.workerTempPub)) {
    fail("ticket_invalid", "worker key is not post-quantum");
  }
  const th = ticketHash(ticket);

  let release: Release;
  let dek: Uint8Array | undefined;
  try {
    if (mode === "dek") {
      if (req.credential!.kid !== keys.kid) fail("key_invalid", "credentials are locked to a different customer key");
      const meta: EnvelopeMeta = { orgId: input.orgId, profileId: ticket.profileId!, bankId: ticket.bankId, credentialVersion: ticket.credentialVersion! };
      dek = await openW(req.credential!.W, meta, keys);
      release = {
        v: 1, type: "bl.release", ticketHash: th, mode: "dek", dek: b64u(dek), customer: publicPart(keys),
        ...(ticket.operation === "rekey" ? { rekeyTo: assertCustomerPublicKey(input.rekeyTo) } : {}),
        ...(input.saveTo ? { saveTo: input.saveTo } : {}),
        ...(input.saveVersion !== undefined ? { saveVersion: input.saveVersion } : {}),
        ...(input.request ? { request: input.request } : {}),
        ...(input.chooser ? { chooser: input.chooser } : {}),
      };
    } else {
      release = {
        v: 1, type: "bl.release", ticketHash: th, mode: "fields", fields: input.fields!, customer: publicPart(keys),
        ...(input.device ? { device: input.device } : {}),
        ...(input.saveTo ? { saveTo: input.saveTo } : {}),
        ...(input.saveVersion !== undefined ? { saveVersion: input.saveVersion } : {}),
        ...(input.request ? { request: input.request } : {}),
        ...(input.chooser ? { chooser: input.chooser } : {}),
      };
    }
    const sealedRelease = await sealRelease(release, ticket, opts);
    const { approval, approvalSig } = signApproval({ fetchId: ticket.fetchId, ticketHash: th, releaseHash: releaseHash(sealedRelease) }, keys, opts);
    return { response: { fetchId: ticket.fetchId, sealedRelease, approval, approvalSig }, ticket, ticketHash: th };
  } finally {
    dek?.fill(0);
  }
}

/** Second login step. `ticket` is the one already verified by customerBuildRelease. */
export async function customerBuildOtpRelease(ticket: Ticket, otp: string, opts: RuntimeOpts = {}): Promise<string> {
  const t = assertTicket(ticket);
  return sealRelease({ v: 1, type: "bl.release", ticketHash: ticketHash(t), mode: "otp", otp }, t, opts);
}

export interface ChoiceReleaseOpts extends RuntimeOpts {
  /** 08 §7.2: save (true) or forget (false) the choice on the saved login. Absent = no change on sync. */
  remember?: boolean;
}

/**
 * Account choice (08 §2.3, §7.2): the refs the customer picked, sealed to the same ticket like an OTP.
 * `ticket` is the one already verified by customerBuildRelease.
 */
export async function customerBuildChoiceRelease(ticket: Ticket, refs: string[], opts: ChoiceReleaseOpts = {}): Promise<string> {
  const t = assertTicket(ticket);
  return sealRelease({
    v: 1, type: "bl.release", ticketHash: ticketHash(t), mode: "choice", accounts: refs,
    ...(opts.remember !== undefined ? { remember: opts.remember } : {}),
  }, t, opts);
}

/** Open the account list the worker sealed to this job's chooser key (08 §2.2). Strict shape check; jobId must match. */
export async function customerOpenAccounts(sealed: string, chooser: ChooserKeys, th: string, jobId: string): Promise<AccountsPayload> {
  return openAccounts(sealed, chooser, th, { jobId });
}

export async function customerOpenResult(sealedResult: string, keys: CustomerKeys, th: string, jobId: string): Promise<unknown> {
  return (await openResult(sealedResult, keys, th, { jobId })).data;
}

// ── worker side ──────────────────────────────────────────────────────────────

export interface WorkerSession {
  ticket: Ticket;
  tempPriv: Uint8Array;
}

export interface WorkerRunBody {
  sealedRelease: string;
  approval: unknown;
  approvalSig: string;
  credential?: { C: string; credentialVersion: number; kid: string };
}

export interface OpenedRelease {
  ticket: Ticket;
  ticketHash: string;
  mode: "dek" | "fields";
  plaintext: CredentialPlaintext;
  customer: CustomerPublicKey;
  rekeyTo?: CustomerPublicKey;
  /** Hosted saved link or saved fetch (08 §7.2): where a remembered choice's new saved login is locked. Only from inside the sealed release. */
  saveTo?: CustomerPublicKey;
  /** With `saveTo` (0.7.0): the version that saved login is sealed at. Absent = 2. */
  saveVersion?: number;
  request?: ReleaseRequestParams;
  /** Present when the customer chooses the accounts (08 §2.1), with its `max` if any. Taken only from inside the sealed release. */
  chooser?: ChooserPublicKey;
}

const metaFromTicket = (t: Ticket): EnvelopeMeta =>
  assertMeta({ orgId: t.orgId, profileId: t.profileId!, bankId: t.bankId, credentialVersion: t.credentialVersion! });

/**
 * Worker: everything in 00 §9–10. Metadata for C's AAD comes from the session's ticket, never the body.
 * Throws CeremonyError with release_invalid | approval_invalid | decrypt_failed.
 */
export async function workerOpenRelease(session: WorkerSession, body: WorkerRunBody): Promise<OpenedRelease> {
  const ticket = assertTicket(session.ticket);
  const th = ticketHash(ticket);
  if (!body || typeof body.sealedRelease !== "string") fail("release_invalid");
  const release = await openRelease(body.sealedRelease, session.tempPriv, ticket);
  if (release.mode === "otp" || release.mode === "choice") fail("release_invalid");
  const customer = release.customer!;
  verifyApproval(body.approval, body.approvalSig, customer.sigPub, {
    fetchId: ticket.fetchId, ticketHash: th, releaseHash: releaseHash(body.sealedRelease), kid: customer.kid,
  });

  let plaintext: CredentialPlaintext;
  if (release.mode === "dek") {
    const cred = body.credential;
    if (!cred || typeof cred.C !== "string" || cred.credentialVersion !== ticket.credentialVersion || cred.kid !== customer.kid) fail("release_invalid");
    const dek = b64uDecode(release.dek!, 32);
    try {
      plaintext = openC(cred.C, dek, metaFromTicket(ticket));
    } finally {
      dek.fill(0);
    }
  } else {
    plaintext = { v: 1, fields: release.fields!, ...(release.device ? { device: release.device } : {}) };
  }
  return {
    ticket, ticketHash: th, mode: release.mode, plaintext, customer,
    ...(release.rekeyTo ? { rekeyTo: release.rekeyTo } : {}),
    ...(release.saveTo ? { saveTo: release.saveTo } : {}),
    ...(release.saveVersion !== undefined ? { saveVersion: release.saveVersion } : {}),
    ...(release.request ? { request: release.request } : {}),
    ...(release.chooser ? { chooser: release.chooser } : {}),
  };
}

export async function workerOpenOtp(session: WorkerSession, sealedRelease: string): Promise<string> {
  const release = await openRelease(sealedRelease, session.tempPriv, assertTicket(session.ticket));
  if (release.mode !== "otp") fail("release_invalid");
  return release.otp!;
}

/**
 * Worker: the customer's account choice (mode `choice`) and whether to remember it (08 §7.2).
 * Checking refs against the list and `max` is the worker's job.
 */
export async function workerOpenChoiceRelease(session: WorkerSession, sealedRelease: string): Promise<{ accounts: string[]; remember?: boolean }> {
  const release = await openRelease(sealedRelease, session.tempPriv, assertTicket(session.ticket));
  if (release.mode !== "choice") fail("release_invalid");
  return { accounts: release.accounts!, ...(release.remember !== undefined ? { remember: release.remember } : {}) };
}

/** Worker: the refs only (0.4.0). */
export async function workerOpenChoice(session: WorkerSession, sealedRelease: string): Promise<string[]> {
  return (await workerOpenChoiceRelease(session, sealedRelease)).accounts;
}

/**
 * Worker, after sign-in and before reading any transactions: seal the account list to the chooser key
 * from inside the release, bound to the ticket. jobId comes from the ticket. Fails release_invalid without a chooser.
 */
export async function workerSealAccounts(
  opened: OpenedRelease,
  payload: Omit<AccountsPayload, "v" | "type" | "jobId">,
  opts: RuntimeOpts = {},
): Promise<string> {
  if (!opened.chooser) fail("release_invalid", "release has no chooser");
  if (!payload || typeof payload !== "object") fail("format_invalid", "bad accounts payload");
  return sealAccounts(
    { v: 1, type: "bl.accounts", jobId: opened.ticket.jobId, choiceExpiresAt: payload.choiceExpiresAt, max: payload.max, accounts: payload.accounts },
    opened.chooser, opened.ticketHash, opts,
  );
}

export interface WorkerOutcome {
  data: unknown;
  device?: Record<string, unknown>;
  /** 08 §7.2: the new memory (choice or pending); null = remove it; undefined = keep what the opened plaintext had. */
  accounts?: AccountMemory | null;
}

/**
 * Worker, after the connector ran (or straight away for rekey): seal the result to the customer and,
 * in dek mode, rotate C/W to rekeyTo ?? customer — keys taken only from inside the sealed release.
 * Rotation keeps the remembered choice unless `outcome.accounts` replaces (object) or clears (null) it.
 * In fields mode, a saved `link` or (0.6.0) a saved fetch (`sync` with a profileId) whose release names `saveTo`, given
 * a new choice memory or (0.8.0) new device state, also returns an envelope locked to `saveTo` (08 §7.2: it replaces the
 * client's envelope), at the release's `saveVersion` (0.7.0, reconnect links) or else version 2.
 * Otherwise none. With a chooser in the release a choice is owed, so device state alone is never enough there: the
 * client's envelope, with its pending marker, stays.
 */
export async function workerFinish(
  opened: OpenedRelease,
  outcome: WorkerOutcome,
  opts: RuntimeOpts = {},
): Promise<{ sealedResult: string; rotated?: Envelope }> {
  const { ticket } = opened;
  const memory = outcome.accounts == null ? outcome.accounts : assertAccountMemory(outcome.accounts);
  const sealedResult = await sealResult(
    { jobId: ticket.jobId, operation: ticket.operation, data: ticket.operation === "rekey" ? null : outcome.data },
    opened.customer, opened.ticketHash, opts,
  );
  const device = outcome.device ?? opened.plaintext.device;
  if (opened.mode !== "dek") {
    // A saved link or a saved fetch (a sync for a saved login): the same rule, the same envelope.
    const choice = isChoiceMemory(memory) ? memory : undefined;
    if ((ticket.operation !== "link" && ticket.operation !== "sync") || ticket.profileId === null || !opened.saveTo
      || !(choice || (outcome.device && !opened.chooser))) {
      return { sealedResult };
    }
    const plaintext: CredentialPlaintext = { v: choice ? 2 : 1, fields: opened.plaintext.fields, ...(device ? { device } : {}), ...(choice ? { accounts: choice } : {}) };
    const meta = assertMeta({ orgId: ticket.orgId, profileId: ticket.profileId, bankId: ticket.bankId, credentialVersion: opened.saveVersion ?? 2 });
    return { sealedResult, rotated: await createEnvelope(plaintext, meta, opened.saveTo, opts) };
  }
  const accounts = memory === undefined ? opened.plaintext.accounts : memory ?? undefined;
  const plaintext: CredentialPlaintext = { v: accounts ? 2 : 1, fields: opened.plaintext.fields, ...(device ? { device } : {}), ...(accounts ? { accounts } : {}) };
  const rotated = await rotateEnvelope(plaintext, metaFromTicket(ticket), opened.rekeyTo ?? opened.customer, opts);
  return { sealedResult, rotated };
}
