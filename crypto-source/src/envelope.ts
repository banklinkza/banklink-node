import { gcm } from "@noble/ciphers/aes.js";
import { b64u, b64uDecode, concatBytes, compact, fromUtf8, signingBytes, utf8 } from "./encoding.js";
import { fail } from "./errors.js";
import { hpkeOpen, hpkeSeal } from "./hpke.js";
import { assertCustomerPublicKey, type CustomerKeys, type CustomerPublicKey } from "./keys.js";
import { defaultRng, isTimestamp, type RuntimeOpts } from "./runtime.js";

export const ENVELOPE_FORMAT = "ceremony-v1";
export const PAD_BUCKETS = [512, 2048, 8192, 32768] as const;

/**
 * What is inside C (contract 00 §5, 08 §7.1). `v` is 2 exactly when `accounts` is present, so a worker older than
 * 0.5.0 (which accepts only v 1) fails on a login with a memory instead of dropping it. Writers derive `v`
 * from `accounts`; readers require it to match.
 */
export interface CredentialPlaintext {
  v: 1 | 2;
  fields: Record<string, string>;
  device?: Record<string, unknown>;
  /** Remembered account choice (08 §7.1). Locked inside C with the credentials; BankLink never sees it. */
  accounts?: AccountMemory;
}

/** 08 §7.1: a choice, or a pending marker ("a choice is owed"). */
export type AccountMemory = ChoiceMemory | PendingMemory;

/** Which accounts the customer chose on this saved login, and which were offered then. */
export interface ChoiceMemory {
  v: 1;
  /** When the customer chose. */
  at: string;
  /** 1–50, every one also in `offered`. */
  chosen: MemoryAccount[];
  /** 1–50: every account listed on the login (every profile) when the customer chose. */
  offered: MemoryAccount[];
}

/** Written by a client into a saved login it creates with a chooser: nothing is read until the customer chooses. */
export interface PendingMemory {
  v: 1;
  pending: true;
}

export const isPendingMemory = (m: AccountMemory | null | undefined): m is PendingMemory => !!m && "pending" in m && m.pending === true;
export const isChoiceMemory = (m: AccountMemory | null | undefined): m is ChoiceMemory => !!m && !isPendingMemory(m);

export interface MemoryAccount {
  /** 4–40 chars with at least 4 digits (the bank's own formatting). */
  number: string;
  /** ≤ 120 chars, only when the login has several profiles. */
  profile?: string;
}

/** AAD metadata for C. credentialVersion starts at 1. */
export interface EnvelopeMeta {
  orgId: string;
  profileId: string;
  bankId: string;
  credentialVersion: number;
}

export interface Envelope {
  kid: string;
  credentialVersion: number;
  C: string;
  W: string;
}

// ── validation ───────────────────────────────────────────────────────────────

export function assertFields(fields: unknown): Record<string, string> {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) fail("format_invalid", "fields must be an object");
  const entries = Object.entries(fields as Record<string, unknown>);
  if (entries.length === 0 || entries.length > 16) fail("format_invalid", "fields must have 1–16 entries");
  for (const [k, v] of entries) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(k) || typeof v !== "string" || v.length > 1024) fail("format_invalid", "bad field");
  }
  return fields as Record<string, string>;
}

export const MAX_MEMORY_ACCOUNTS = 50;

/**
 * 08 §7.1 matching key: the number's digits and the profile. null when the number has fewer than 4 digits:
 * such an account can't be remembered and always counts as new.
 */
export function memoryKey(number: string, profile?: string): string | null {
  const digits = number.replace(/\D/g, "");
  return digits.length < 4 ? null : `${digits}\u0000${profile ?? ""}`;
}

const isPlainObject = (o: unknown): o is Record<string, unknown> => !!o && typeof o === "object" && !Array.isArray(o);
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k));

function assertMemoryList(a: unknown): { list: MemoryAccount[]; keys: Set<string> } {
  if (!Array.isArray(a) || a.length < 1 || a.length > MAX_MEMORY_ACCOUNTS) fail("format_invalid", "bad account memory");
  const keys = new Set<string>();
  const list = a.map((e): MemoryAccount => {
    if (!isPlainObject(e) || !onlyKeys(e, ["number", "profile"]) || typeof e.number !== "string" || e.number.length < 4 || e.number.length > 40
      || (e.profile !== undefined && (typeof e.profile !== "string" || e.profile.length > 120))) fail("format_invalid", "bad account memory");
    const key = memoryKey(e.number, e.profile as string | undefined);
    if (key === null || keys.has(key)) fail("format_invalid", "bad account memory");
    keys.add(key);
    return compact({ number: e.number, profile: e.profile as string | undefined });
  });
  return { list, keys };
}

/**
 * Strict (08 §7.1): exactly `{ v: 1, pending: true }`, or a choice with no other keys at any level, limits,
 * unique keys and chosen ⊆ offered. Returns a clean copy.
 */
export function assertAccountMemory(m: unknown): AccountMemory {
  if (isPlainObject(m) && "pending" in m) {
    if (!onlyKeys(m, ["v", "pending"]) || m.v !== 1 || m.pending !== true) fail("format_invalid", "bad account memory");
    return { v: 1, pending: true };
  }
  if (!isPlainObject(m) || !onlyKeys(m, ["v", "at", "chosen", "offered"]) || m.v !== 1 || !isTimestamp(m.at)) fail("format_invalid", "bad account memory");
  const chosen = assertMemoryList(m.chosen);
  const offered = assertMemoryList(m.offered);
  for (const k of chosen.keys) if (!offered.keys.has(k)) fail("format_invalid", "bad account memory");
  return { v: 1, at: m.at, chosen: chosen.list, offered: offered.list };
}

/** Reader's check: v 1 without `accounts`, v 2 with it. Other unknown keys are still dropped (as before 0.5.0). */
export function assertPlaintext(p: unknown): CredentialPlaintext {
  const x = p as CredentialPlaintext;
  if (!x || (x.v !== 1 && x.v !== 2) || (x.v === 2) !== (x.accounts !== undefined)) fail("format_invalid", "bad credential plaintext");
  assertFields(x.fields);
  if (x.device !== undefined && (typeof x.device !== "object" || x.device === null || Array.isArray(x.device))) fail("format_invalid", "bad device state");
  const accounts = x.accounts === undefined ? undefined : assertAccountMemory(x.accounts);
  return compact({ v: x.v, fields: x.fields, device: x.device, accounts });
}

/** Writer's view: the version follows from `accounts` (08 §7.1), whatever `v` the caller passed (1 or 2). */
function plaintextToWrite(p: CredentialPlaintext): CredentialPlaintext {
  if (!p || typeof p !== "object" || (p.v !== 1 && p.v !== 2)) fail("format_invalid", "bad credential plaintext");
  return assertPlaintext({ ...p, v: p.accounts === undefined ? 1 : 2 });
}

export function assertMeta(m: EnvelopeMeta): EnvelopeMeta {
  if (!m || typeof m.orgId !== "string" || !m.orgId || typeof m.profileId !== "string" || !m.profileId || typeof m.bankId !== "string" || !m.bankId
    || !Number.isSafeInteger(m.credentialVersion) || m.credentialVersion < 1) {
    fail("format_invalid", "bad envelope metadata");
  }
  return { orgId: m.orgId, profileId: m.profileId, bankId: m.bankId, credentialVersion: m.credentialVersion };
}

// ── padding ──────────────────────────────────────────────────────────────────

export function padPlaintext(json: Uint8Array): Uint8Array {
  const need = 4 + json.length;
  const bucket = PAD_BUCKETS.find((b) => b >= need);
  if (!bucket) fail("format_invalid", "credential plaintext too large");
  const out = new Uint8Array(bucket);
  new DataView(out.buffer).setUint32(0, json.length, false);
  out.set(json, 4);
  return out;
}

export function unpadPlaintext(padded: Uint8Array): Uint8Array {
  if (!PAD_BUCKETS.includes(padded.length as (typeof PAD_BUCKETS)[number])) fail("decrypt_failed");
  const len = new DataView(padded.buffer, padded.byteOffset, padded.byteLength).getUint32(0, false);
  if (len > padded.length - 4) fail("decrypt_failed");
  for (let i = 4 + len; i < padded.length; i++) if (padded[i] !== 0) fail("decrypt_failed");
  return padded.slice(4, 4 + len);
}

// ── C ────────────────────────────────────────────────────────────────────────

const cAad = (meta: EnvelopeMeta) => signingBytes("bl/c/v1", assertMeta(meta));
const wAad = (kid: string, meta: EnvelopeMeta) =>
  signingBytes("bl/w/v1", { kid, orgId: meta.orgId, profileId: meta.profileId, credentialVersion: meta.credentialVersion });

export function encryptC(plaintext: CredentialPlaintext, dek: Uint8Array, meta: EnvelopeMeta, opts: RuntimeOpts = {}): string {
  if (dek.length !== 32) fail("format_invalid", "dek must be 32 bytes");
  // Plain JSON (not JCS): device state may hold floats such as cookie expiry times, and nobody signs this.
  const padded = padPlaintext(utf8(JSON.stringify(plaintextToWrite(plaintext))));
  const nonce = (opts.rng ?? defaultRng)(12);
  const ct = gcm(dek, nonce, cAad(meta)).encrypt(padded);
  padded.fill(0);
  return b64u(concatBytes(nonce, ct));
}

export function openC(C: string, dek: Uint8Array, meta: EnvelopeMeta): CredentialPlaintext {
  let bytes: Uint8Array;
  try {
    bytes = b64uDecode(C);
  } catch {
    fail("decrypt_failed");
  }
  if (bytes.length < 12 + 16 + PAD_BUCKETS[0]) fail("decrypt_failed");
  let padded: Uint8Array;
  try {
    padded = gcm(dek, bytes.subarray(0, 12), cAad(meta)).decrypt(bytes.subarray(12));
  } catch {
    fail("decrypt_failed");
  }
  try {
    const json = unpadPlaintext(padded);
    return assertPlaintext(JSON.parse(fromUtf8(json)));
  } catch {
    fail("decrypt_failed");
  } finally {
    padded.fill(0);
  }
}

// ── W ────────────────────────────────────────────────────────────────────────

export async function lockDek(dek: Uint8Array, target: CustomerPublicKey, meta: EnvelopeMeta, opts: RuntimeOpts = {}): Promise<string> {
  const t = assertCustomerPublicKey(target);
  return hpkeSeal(t.encPub, "bl/w/v1", wAad(t.kid, assertMeta(meta)), dek, opts.rng ?? defaultRng);
}

export async function openW(W: string, meta: EnvelopeMeta, keys: CustomerKeys): Promise<Uint8Array> {
  const dek = await hpkeOpen(keys.encPriv, keys.encPub, "bl/w/v1", wAad(keys.kid, assertMeta(meta)), W, "decrypt_failed");
  if (dek.length !== 32) fail("decrypt_failed");
  return dek;
}

// ── whole envelope ───────────────────────────────────────────────────────────

/** Customer side, at link time: fresh DEK, C and W locked to the customer's own public key. */
export async function createEnvelope(plaintext: CredentialPlaintext, meta: EnvelopeMeta, target: CustomerPublicKey, opts: RuntimeOpts = {}): Promise<Envelope> {
  const dek = (opts.rng ?? defaultRng)(32);
  try {
    const C = encryptC(plaintext, dek, meta, opts);
    const W = await lockDek(dek, target, meta, opts);
    return { kid: target.kid, credentialVersion: meta.credentialVersion, C, W };
  } finally {
    dek.fill(0);
  }
}

/** Worker side, after a successful job: new DEK, version + 1, locked to `target` (from inside the sealed release). */
export async function rotateEnvelope(plaintext: CredentialPlaintext, meta: EnvelopeMeta, target: CustomerPublicKey, opts: RuntimeOpts = {}): Promise<Envelope> {
  const next = { ...assertMeta(meta), credentialVersion: meta.credentialVersion + 1 };
  return createEnvelope(plaintext, next, target, opts);
}
