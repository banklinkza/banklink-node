import { evaluateRental, type VerifyRecord } from './verifyRules';
export type { VerifyRecord, VerifyCheck } from './verifyRules';
import { hkdfSync, randomUUID } from 'node:crypto';
import * as c from '@banklink/crypto';

export class CeremonyError extends Error {
  /**
   * The job this error is about, once there was one. Keep it with your own record of the fetch: `profiles.result(jobId)`
   * says how the job ended, and returns its result if it finished and you never received it.
   */
  declare readonly jobId?: string;
  constructor(public readonly code: string, public readonly status = 0) { super(code); this.name = new.target.name; }
}
export class KeyRequiredError extends CeremonyError { constructor(){ super('key_required'); } }
export class KeyMismatchError extends CeremonyError { constructor(){ super('kid_mismatch'); } }
export class TicketInvalidError extends CeremonyError { constructor(){ super('ticket_invalid'); } }
export class OtpRequiredError extends CeremonyError { constructor(){ super('otp_required'); } }
export class BankLoginFailedError extends CeremonyError { constructor(code: 'bank_login_failed' | 'online_banking_disabled' = 'bank_login_failed'){ super(code); } }
/**
 * The bank has online banking switched off for this profile (Capitec: Online Banking off in the app).
 * A BankLoginFailedError, so existing handlers still catch it. The account holder switches it on, then retries.
 */
export class OnlineBankingDisabledError extends BankLoginFailedError { constructor(){ super('online_banking_disabled'); } }
/** The bank asked for approval in its app (e.g. Standard Bank) and the customer didn't give it in time. */
export class ApprovalNotGivenError extends CeremonyError { constructor(){ super('approval_not_given'); } }
export class JobExpiredError extends CeremonyError { constructor(){ super('job_expired'); } }
/**
 * The saved login's remembered account choice no longer matches the login (accounts were closed or
 * replaced, or a choice is still owed) and nobody was there to choose again, so nothing was read.
 * To recover, run `profiles.verify(id, { onAccountChoice })` (a link always saves the choice), or a
 * sync whose `onAccountChoice` returns `{ accounts, remember: true }`. Returning plain refs doesn't
 * fix it: the saved choice (or pending marker) stays.
 */
export class ChoiceRequiredError extends CeremonyError { constructor(){ super('choice_required'); } }
const safeCodes = new Set(['unauthorized','forbidden','key_exists','profile_exists','profile_not_found','job_not_found','job_exists','approval_invalid','worker_busy','payload_too_large','rotation_incomplete','rotation_conflict','invalid_request','not_found','bank_unavailable','otp_invalid','decrypt_failed','release_invalid','worker_session_lost','rate_limited','ip_not_allowed','test_key_not_supported','org_not_verified','verify_not_enabled','request_not_completed','result_unavailable','customer_key_required','customer_key_not_found','customer_key_not_active','request_unavailable','sandbox_limit','choice_invalid','choice_expired','rotation_blocked_by_browser_logins']);
function error(code: unknown, status=0): CeremonyError {
  if(code==='key_required') return new KeyRequiredError();
  if(code==='kid_mismatch') return new KeyMismatchError();
  if(code==='job_expired'||code==='ticket_expired') return new JobExpiredError();
  if(code==='bank_login_failed') return new BankLoginFailedError();
  if(code==='online_banking_disabled') return new OnlineBankingDisabledError();
  if(code==='approval_not_given') return new ApprovalNotGivenError();
  if(code==='choice_required') return new ChoiceRequiredError();
  return new CeremonyError(typeof code==='string'&&safeCodes.has(code)?code:'api_error',status);
}
/** Runs `fn`; an error it throws names the job. */
async function aboutJob<T>(jobId: string, fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch(e) { throw e instanceof CeremonyError ? Object.assign(e,{jobId}) : e; }
}
/** The job has ended without a result (or its result is gone): the error that says why. Nothing to throw while it runs. */
function ended(state:any): CeremonyError|undefined {
  if(state.status==='failed') return error(state.error?.code);
  if(state.status==='expired') return new JobExpiredError();
  if(state.status==='cancelled') return new CeremonyError('cancelled');
  if(state.status==='completed'&&!state.sealedResult) return new CeremonyError('result_unavailable');
}
/**
 * Asks the API to keep a finished result until this client confirms it (DELETE /jobs/:id/result), instead of wiping it as
 * it is sent. Reading a job, and cancelling one that turns out to have finished, can then be repeated without losing a
 * fetch that was paid for. An API without this ignores the header, and a result is read once.
 */
const KEEP_RESULT={'Banklink-Keep-Result':'1'};
/** This client can check the ticket of a saved link that also fetched (SDKs before 0.9.0 can't, and are refused). */
const SAVED_FETCH={'Banklink-Hosted-Result':'sync'};
/** How long the API holds an API job's result once it has finished, collected or not. */
const RESULT_MS=900000;
/**
 * How often a look at a job is tried before giving up, with the default poll interval: about half a minute while the job
 * runs, and a few seconds for a result() call, which its caller can simply make again.
 */
const TRIES={running:8,result:4};
/** The call failed on the way, so it says nothing about the job. Anything the API answered (4xx) is final. */
const lost=(e:CeremonyError)=>e.status>=500||(e.status===0&&(e.code==='transport_error'||e.code==='timeout'));
/** Waits, or throws `cancelled` as soon as the signal aborts. */
const pause=(ms:number,signal?:AbortSignal)=>new Promise<void>((resolve,reject)=>{const timer=setTimeout(done,ms);function done(){clearTimeout(timer);signal?.removeEventListener('abort',done);signal?.aborted?reject(new CeremonyError('cancelled')):resolve();}signal?.addEventListener('abort',done,{once:true});});
const wipe=(keys:c.CustomerKeys)=>{keys.encPriv.fill(0);keys.sigPriv.fill(0);};
export interface VersionCache { read(): Promise<number>; write(version: number): Promise<void> }
/**
 * The v2 sandbox's worker root. Test keys (sk_test_) trust this root and nothing else; live keys
 * never trust it. Its private key is derived from a public label: the sandbox runs on synthetic data
 * and a simulated worker, so its signatures only have to keep the two environments apart.
 */
export const SANDBOX_ROOT_KEYS: readonly c.RootKey[] = Object.freeze([
  Object.freeze({ rootKeyId: 'wr_3ayzkIWpoMit2QI5', publicKey: '1rRrD2lgg367OE2a05XvoYkTe2Rbr-rfskzc9KBP6Ls', label: 'sandbox-root' }),
]);
/** A test key works against the v2 sandbox: synthetic data, no bank, not billed. */
export const isTestKey = (apiKey: string) => apiKey.startsWith('sk_test_');
/**
 * The sandbox's test usernames (docs.banklink.co.za/v2/sandbox). With a test key the SDK sends no
 * other login: the sandbox keys are public, so a real login must never be sealed to them.
 */
export const SANDBOX_USERNAMES: ReadonlySet<string> = new Set([
  'user_good', 'user_many', 'user_single', 'user_profiles', 'user_one_fails', 'user_password_changed', 'user_bad', 'user_locked', 'user_banking_off', 'user_approve', 'user_noapprove', 'user_qr_retry', 'user_noscan', 'user_otp', 'user_unavailable',
]);
/**
 * With a test key, the customer key comes from the seed through this HKDF label, not from the seed
 * itself. The same seed gives a different key pair in test mode, so a live seed used with a test key
 * can never unwrap a live saved login's data key, even if a sandbox job asks it to.
 */
const SANDBOX_SEED_INFO = 'banklink v2 sandbox customer key';
const sandboxSeed = (raw: Uint8Array) => new Uint8Array(hkdfSync('sha256', raw, new Uint8Array(0), SANDBOX_SEED_INFO, 32));
/** Thrown (before any request) when a test key is given a login that isn't a sandbox test username. */
export class SandboxLoginOnlyError extends CeremonyError { constructor(){ super('sandbox_login_only'); } }
/**
 * The API returned a hosted link this client won't hand out: not on the hosted page's origin, not a
 * well-formed request token of the right kind, or a token whose mode doesn't match the API key's
 * (a test token for a live key, or a live token for a test key). A new link from `create` is revoked.
 */
export class HostedUrlInvalidError extends CeremonyError { constructor(){ super('hosted_url_invalid'); } }
/** Where customers complete hosted links. */
export const HOSTED_ORIGIN = 'https://link.banklink.co.za';
/** Hosted request tokens by API key mode: live `lr2_`/`ar2_` (and pre-December `lr_`/`ar_`), test `lr2_test_`/`ar2_test_`. */
const HOSTED_TOKENS = {
  live: { link: /^lr2?_[0-9a-f]{48}$/, access: /^ar2?_[0-9a-f]{48}$/ },
  test: { link: /^lr2_test_[0-9a-f]{48}$/, access: /^ar2_test_[0-9a-f]{48}$/ },
} as const;
/** Every non-login field's value in test mode: fixed, derived from the test username only. */
export const sandboxSecret = (login: string) => `sandbox-${login}`;
/**
 * The fields a test key sends for a sandbox login: the test username in the login field
 * (`username`/`identifier`) and sandboxSecret(username) in every other field, whatever was passed
 * there. Throws SandboxLoginOnlyError if the username isn't a sandbox test username. The simulated
 * worker accepts exactly these, so nothing from the caller's fields but the test username is sent.
 */
export function sandboxFields(fields: Record<string, string>): Record<string, string> {
  const login = String(fields?.username ?? fields?.identifier ?? '').trim();
  if (!SANDBOX_USERNAMES.has(login)) throw new SandboxLoginOnlyError();
  return Object.fromEntries(Object.keys(fields).map(name => [name, name === 'username' || name === 'identifier' ? login : sandboxSecret(login)]));
}
export interface V2Options {
  apiKey: string; key?: string; keyProvider?: () => string | Promise<string>; baseUrl?: string;
  timeoutMs?: number; pollIntervalMs?: number; requestTimeoutMs?: number; fetch?: typeof fetch;
  hostVersionCache?: VersionCache;
  /**
   * The hosted page's origin (default `https://link.banklink.co.za`). Hosted request URLs from the API
   * must be on it; anything else is refused. Change it only for a local development stack.
   */
  hostedOrigin?: string;
  /** Explicit simulator-only trust; never enabled by environment variables. Ignored for test keys, which trust only the sandbox root. */
  test?: { allowTestRoot: true };
  /**
   * Post-quantum mode (contract 00 §2a), on unless set to `false`. New and rotated keys use suite 2
   * (X-Wing + Ed25519/ML-DSA-65), one-off keys too, and every job refuses a worker whose per-job key is
   * classical. Seeds stay the same: either suite's registered key is recognised, so an existing suite-1
   * key keeps working until `keys.upgradeToPostQuantum()`. `false` restores the classical suite-1
   * behaviour of SDK ≤ 0.6 (only for an API or worker that predates suite 2).
   */
  postQuantum?: boolean;
}
export interface ProfileMetadata { kid:string; id:string; bankId:string; nickname:string|null; credentialVersion:number; createdAt:string }
export interface Bank { bankId:string; needsOtpEveryLogin:boolean; fields:{name:string;label:string;secret:boolean}[];
  /** Hosted requests can target personal banking, business banking or both. */
  bankingProfiles?: true;
  /** The bank can list the accounts on a login and read only the ones the customer picks. See `onAccountChoice`. */
  accountChoice?:boolean;
  /** The bank remembers the chosen accounts with a saved login. Only then does a link (`profiles.create` / `verify`) send a chooser. */
  rememberedChoice?:boolean }
/** One account on the login, as the worker lists it. `number` is the bank's full formatting; mask it before showing it. `ref` is what you return from `onAccountChoice`. */
export type ChoiceAccount = c.ChoiceAccount;
/**
 * What `onAccountChoice` returns: the `ref`s to read, or `{ accounts, remember }`. `remember: true`
 * saves this choice as the saved login's scope, so later fetches read only those accounts, with or
 * without the customer present. `false` or absent means this fetch only: a choice already saved is
 * kept. On a link (`profiles.create` / `verify`) the choice is always saved. One-off fetches
 * (`syncOnce`) have no saved login and remember nothing.
 */
export type AccountChoice = string[] | { accounts: string[]; remember?: boolean };
/**
 * Where a bank job is, for a progress display. Sent when the stage changes (and again when an
 * approval deadline moves). `awaiting_approval` means: approve the sign-in in the bank's app before
 * `expiresAt`; `resent` means the bank sent a new notification. Stages may be skipped.
 */
export type JobStatus =
  | { stage: 'preparing' }
  | { stage: 'signing_in' }
  | { stage: 'awaiting_approval'; expiresAt: string; resent?: boolean }
  | { stage: 'awaiting_qr_scan'; image: string; expiresAt: string; attempt: number }
  | { stage: 'qr_expired'; retryUntil: string; requestRetry: () => Promise<void> }
  | { stage: 'awaiting_otp' }
  | { stage: 'awaiting_account_choice'; expiresAt: string }
  | { stage: 'fetching' }
  | { stage: 'decrypting' };
export interface JobOptions extends c.ReleaseRequestParams {
  onOtp?: () => Promise<string>;
  /**
   * Let the customer choose which accounts are read. Used by `sync` and `syncOnce` when the bank lists
   * `accountChoice: true` in `banks.list()`, and by `profiles.create` and `profiles.verify` when it lists
   * `rememberedChoice: true` (otherwise a link behaves as without the option). The SDK makes a throwaway
   * key for the job, and the worker pauses after sign-in and sends the account list sealed to it. Only
   * this process can open it. Return the `ref`s to read (at least one, no more than `ctx.max` when set,
   * and none that weren't listed) before `ctx.expiresAt`, or the job fails `choice_expired`. A bad
   * answer fails `choice_invalid`. Return `{ accounts, remember: true }` to save the choice as the saved
   * login's scope; `false` or absent means this fetch only and a saved choice is kept. On a link the
   * choice is always saved. Accounts already in the saved choice carry `remembered: true`, so you can
   * pre-tick them. The worker may skip the question (one account, or the saved choice still matches),
   * so the callback isn't always called. Not allowed together with `accounts`. For a bank without the
   * matching flag, no chooser is sent and the fetch reads every account as it does without this option.
   * Without the option, no chooser is sent either: a saved login with a remembered choice then reads
   * only those accounts, or fails `choice_required` (`ChoiceRequiredError`) if none of them is left or
   * a choice is still owed.
   */
  onAccountChoice?: (accounts: ChoiceAccount[], ctx: { max?: number; expiresAt: string }) => Promise<AccountChoice>;
  signal?: AbortSignal; timeoutMs?: number;
  /** Progress events. Errors thrown here are ignored. */
  onStatus?: (status: JobStatus) => void;
}
export interface CreateOptions extends JobOptions { bank:string; fields:Record<string,string>; nickname?:string }
type KeyInfo = c.CustomerPublicKey & {orgId:string;createdAt:string};
/** A hosted link (`kind: 'link'`, saves a profile) or access request (`'access'`, one fetch), completed on link.banklink.co.za. */
export interface V2HostedRequestInput {
  /** Your internal reference. Customers see your verified organisation name. */
  reference: string;
  /** Fix a supported bank portal. Omit to let the customer choose where available. */
  bankingProfile?: 'personal' | 'business' | 'both';
  /** Fix the bank; otherwise the customer picks one. */
  bankId?: string;
  /**
   * Bind the link to a registered customer key (`ck_…`): any active key of the workspace. Omitted, the
   * client sends its own configured key's id (or, with no key configured, the API uses its default key).
   * The returned `url` names this key even if the API answered otherwise.
   */
  customerKeyId?: string;
  /** Saved links fetch transactions in the same sign-in by default. Set false for setup only. */
  fetchTransactions?: boolean;
  /** Transactions from/to (YYYY-MM-DD), sealed into the fetch like `sync`'s fromDate/toDate. */
  dateFrom?: string; dateTo?: string;
  expiresAt?: string;
  /** Where the customer goes afterwards (https, on your verified domain). */
  redirectUrl?: string;
  /** Signed completion notice (ids only, never bank data), on your verified domain. */
  webhookUrl?: string;
  /**
   * The name of one of your link customizations: how the hosted page looks and reads for this
   * request. Omitted, your `default` customization applies. An unknown name is `customization_not_found`.
   */
  customization?: string;
}
export type VerifyPurpose = 'customer_onboarding' | 'kyc_review' | 'payment_review' | 'application_review' | 'rental_application';
export interface V2VerifyRequestInput {
  purpose: VerifyPurpose;
  reference: string;
  dateFrom: string;
  dateTo: string;
  customerKeyId?: string;
  expiresAt?: string;
}
export interface V2VerifyRequest extends V2HostedRequest {
  kind: 'access';
  customerKeyId: string;
  purpose: VerifyPurpose;
  consent: { agreedAt: string; orgName: string; heading: string; intro: string; lines: string[] } | null;
}
type HostedPath = 'link-requests' | 'access-requests' | 'verify-requests';
export interface V2HostedRequest {
  bankingProfile?: 'personal' | 'business' | 'both';
  id:string; kind:'link'|'access'; status:'pending'|'completed'|'expired'|'revoked'; reference:string; bankId:string|null;
  /** The customer key a saved link is locked to, if any. */
  customerKeyId:string|null;
  /**
   * Send this to your customer, unchanged. It ends in `#protocol=v2&kid=ck_…`, the customer key the
   * hosted page will lock the login to; the page refuses any other key.
   */
  url:string;
  dateRange:{dateFrom?:string;dateTo?:string}; redirectUrl:string|null; webhookUrl:string|null;
  /** True when a saved link reads transactions during the first sign-in. Older links omit it. */
  fetchTransactions?: true;
  /** The link customization's name (null: your default). */
  customization?: string|null;
  /** Once completed: the saved profile (link requests), and the job whose result `result()` opens. */
  profileId:string|null; jobId:string|null;
  /** Why the customer's last attempt failed, e.g. bank_login_failed. The request stays open for a retry. */
  lastError:string|null;
  createdAt:string; expiresAt:string|null; completedAt:string|null;
}
const segment=(id:string)=>encodeURIComponent(id);
/**
 * The hosted link with its key binding: `#protocol=v2&kid=…` in the fragment, which browsers never
 * send to a server. link.banklink.co.za refuses to lock the login to any key but `kid`, so the binding
 * comes from your application, not from whatever the API says when the customer opens the link.
 */
export function bindHostedUrl(url:string, kid:string):string {
  if(!/^ck_[A-Za-z0-9_-]{22}$/.test(kid)) throw new KeyMismatchError();
  const u=new URL(url); u.hash=new URLSearchParams({protocol:'v2',kid}).toString(); return u.toString();
}
/** The API's coarse login stage, reduced to known values; anything else reads as signing in. */
function progress(p:any, requestRetry: () => Promise<void>):JobStatus {
  if(p?.stage==='awaiting_qr_scan' && typeof p.qrImage==='string' && p.qrImage.length<=200000 &&
    /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(p.qrImage) && typeof p.qrExpiresAt==='string' &&
    Number.isFinite(Date.parse(p.qrExpiresAt)) && Number.isSafeInteger(p.qrAttempt) && p.qrAttempt>0)
    return {stage:'awaiting_qr_scan',image:p.qrImage,expiresAt:p.qrExpiresAt,attempt:p.qrAttempt};
  if(p?.stage==='qr_expired' && typeof p.retryUntil==='string' && Number.isFinite(Date.parse(p.retryUntil)))
    return {stage:'qr_expired',retryUntil:p.retryUntil,requestRetry};
  if(p?.stage==='fetching')return {stage:'fetching'};
  if(p?.stage==='awaiting_approval'&&typeof p.approvalExpiresAt==='string'&&Number.isFinite(Date.parse(p.approvalExpiresAt)))
    return {stage:'awaiting_approval',expiresAt:new Date(Date.parse(p.approvalExpiresAt)).toISOString(),...(p.resent===true?{resent:true}:{})};
  return {stage:'signing_in'};
}

/** Customer-held-key v2 client. The default package export remains the deprecated v1 client. */
export class BanklinkV2 {
  private seed?: string;
  private highest=0;
  private readonly base: string;
  private readonly hostedOrigin: string;
  constructor(private readonly options: V2Options) {
    if(options.key&&options.keyProvider) throw new CeremonyError('invalid_options');
    this.seed=options.key;
    this.base=(options.baseUrl??'https://api.banklink.co.za/v2').replace(/\/$/,'');
    const url=new URL(this.base);
    if(url.protocol!=='https:' && !(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname))) throw new CeremonyError('invalid_options');
    let hosted:URL; try{hosted=new URL(options.hostedOrigin??HOSTED_ORIGIN);}catch{throw new CeremonyError('invalid_options');}
    if(hosted.origin==='null'||(hosted.protocol!=='https:'&&!(hosted.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(hosted.hostname)))) throw new CeremonyError('invalid_options');
    this.hostedOrigin=hosted.origin;
    for(const n of [options.timeoutMs,options.requestTimeoutMs,options.pollIntervalMs]) if(n!==undefined&&(!Number.isFinite(n)||n<=0)) throw new CeremonyError('invalid_options');
  }
  private get suite():c.CustomerKeySuite { return this.options.postQuantum===false ? 1 : 2; }
  /**
   * Keys from the seed (with a test key: from its sandbox derivation, see SANDBOX_SEED_INFO). With `kid`, whichever suite's key has that kid (a seed may be registered under
   * suite 1 or 2); otherwise the suite this client registers new keys with.
   */
  private async local(seed?:string, kid?:string, suite?:c.CustomerKeySuite):Promise<c.CustomerKeys> {
    try { const value=seed??this.seed??await this.options.keyProvider?.(); if(!value) throw new KeyRequiredError();
      const decoded=c.decodeSeed(value),raw=isTestKey(this.options.apiKey)?sandboxSeed(decoded):decoded; if(raw!==decoded)decoded.fill(0);
      try {
        if(kid===undefined) return c.deriveCustomerKeys(raw,{suite:suite??this.suite});
        const k=c.deriveCustomerKeysForKid(raw,kid); if(!k) throw new KeyMismatchError(); return k;
      } finally { raw.fill(0); }
    }
    catch(e) { if(e instanceof KeyRequiredError) throw e; throw new KeyMismatchError(); }
  }
  /** 429 means the request was refused before it was handled, so it is safe to resend (even a POST). */
  private async http(path:string, method='GET', body?:unknown, signal?:AbortSignal, headers?:Record<string,string>):Promise<any> {
    for(let attempt=0;;attempt++) {
      try { return await this.request(path,method,body,signal,headers); }
      catch(e) {
        if(!(e instanceof CeremonyError)||e.code!=='rate_limited'||attempt>=4) throw e;
        // A long Retry-After (e.g. the per-profile bank-login limit) won't clear in time: fail now, with retryAfterMs set.
        const after=(e as CeremonyError&{retryAfterMs?:number}).retryAfterMs;
        if(after!==undefined&&after>15000) throw e;
        await pause(Math.max(after??1000,250),signal);
      }
    }
  }
  /** Repeats a call about a job that failed on the way, after a growing wait. Only for calls that are safe to repeat. */
  private async repeat<T>(call:()=>Promise<T>,tries:number,signal?:AbortSignal):Promise<T> {
    const first=this.options.pollIntervalMs??250;
    for(let failures=1;;failures++) {
      try { return await call(); }
      catch(e) {
        if(!(e instanceof CeremonyError)||failures>=tries||signal?.aborted) throw e;
        // Too many requests just now: with a time limit to stop at, wait as long as the API asks.
        const limited=signal&&e.code==='rate_limited';
        if(!lost(e)&&!limited) throw e;
        await pause(Math.max(first,Math.min(8000,first*2**failures),(limited&&(e as CeremonyError&{retryAfterMs?:number}).retryAfterMs)||0),signal);
      }
    }
  }
  /**
   * How a job stands. Reading it changes nothing: a finished result stays until confirm(), or its time limit. `signal`:
   * the time limit of the running job this is a poll of.
   */
  private job(jobId:string,signal?:AbortSignal,headers?:Record<string,string>):Promise<any> {
    return this.repeat(()=>this.http(`/jobs/${segment(jobId)}`,'GET',undefined,signal,{...KEEP_RESULT,...headers}),signal?TRIES.running:TRIES.result,signal);
  }
  /**
   * The result has been opened, so the API can delete its copy now. Best effort: the caller already has the data, so this
   * neither fails the fetch nor holds it up for long, and an unconfirmed copy goes at its time limit.
   */
  private async confirm(jobId:string):Promise<void> {
    const signal=AbortSignal.timeout(5000);
    try{await this.repeat(()=>this.http(`/jobs/${segment(jobId)}/result`,'DELETE',undefined,signal),3,signal);}catch{/* the time limit applies */}
  }
  private async request(path:string, method:string, body?:unknown, signal?:AbortSignal, headers?:Record<string,string>):Promise<any> {
    const timeout=AbortSignal.timeout(this.options.requestTimeoutMs??10000);
    let status=0;
    try {
      const response=await (this.options.fetch??fetch)(this.base+path,{method,redirect:'error',headers:{...headers,Authorization:`Bearer ${this.options.apiKey}`,'Content-Type':'application/json','Banklink-PQ':'1'},body:body===undefined?undefined:JSON.stringify(body),signal:signal?AbortSignal.any([signal,timeout]):timeout});
      if(!response.ok)status=response.status;
      // Read under the same deadline, with a hard response bound.
      const reader=response.body?.getReader(); let size=0; const chunks:Uint8Array[]=[];
      if(reader) { for(;;) { const {done,value}=await reader.read(); if(done) break; size+=value.length; if(size>3*1024*1024){await reader.cancel();throw new CeremonyError('response_too_large');} chunks.push(value); } }
      if(response.status===429) {
        const after=Number(response.headers.get('retry-after')??response.headers.get('ratelimit-reset'));
        const e=new CeremonyError('rate_limited',429) as CeremonyError&{retryAfterMs?:number};
        if(Number.isFinite(after)&&after>=0)e.retryAfterMs=after*1000;throw e;
      }
      const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(!response.ok) { if(data?.error?.code==='key_required'&&typeof data.orgId==='string') { const e=new KeyRequiredError() as KeyRequiredError & {orgId:string}; e.orgId=data.orgId;throw e; } throw error(data?.error?.code,response.status); }
      return data;
    } catch(e) { if(e instanceof CeremonyError)throw e; throw new CeremonyError(signal?.aborted?'cancelled':timeout.aborted?'timeout':'transport_error',status); }
  }
  private async org():Promise<string> { try{return (await this.http('/keys/current')).orgId;}catch(e){if(e instanceof KeyRequiredError && 'orgId' in e)return String(e.orgId);throw e;} }
  private async hosts(signal=AbortSignal.timeout(this.options.requestTimeoutMs??10000)) {
    try {
      // A test key gets the sandbox's list and accepts only the sandbox root: if a sandbox job were ever
      // handed a real worker's ticket, it would fail here, before anything is released. Sandbox list
      // versions never touch the version cache, so they can't raise the live list's rollback floor.
      if(isTestKey(this.options.apiKey)) return c.verifyHostList(await this.http('/worker-hosts?mode=test','GET',undefined,signal),{rootKeys:SANDBOX_ROOT_KEYS});
      this.highest=Math.max(this.highest,await this.options.hostVersionCache?.read()??0);
      const hosts=c.verifyHostList(await this.http('/worker-hosts','GET',undefined,signal),{minVersion:this.highest,allowTestRoot:this.options.test?.allowTestRoot===true});
      this.highest=hosts.version; await this.options.hostVersionCache?.write(this.highest); return hosts;
    }catch{throw new TicketInvalidError();}
  }
  readonly keys={
    /** Make a private customer seed locally. Back it up in your secret manager before using it. */
    generate: (): string => c.encodeSeed(c.generateSeed()),
    /**
     * Export only the signed public registration for Settings → Customer keys.
     * Pass the organisation id shown in Settings to generate it without a network call.
     * The private seed stays in this process and is never included in the export.
     */
    publicKey: async (orgId?: string): Promise<string> => {
      const keys = await this.local();
      const registration = c.signKeyRegistration(keys, orgId ?? await this.org());
      return 'blpub_v1_' + Buffer.from(JSON.stringify(registration), 'utf8').toString('base64url');
    },
    /** Back up the returned seed durably. Interactive callers should pass a seed already backed up. */
    init: async (seed=c.encodeSeed(c.generateSeed())) => { const k=await this.local(seed);const org=await this.org();await this.http('/keys','POST',c.signKeyRegistration(k,org));this.seed=seed;return seed; },
    current: async ():Promise<KeyInfo> => { const info=await this.http('/keys/current');await this.local(undefined,info.kid);return info; },
    pending: async ():Promise<KeyInfo|null> => {try{return await this.http('/keys/pending');}catch(e){if(e instanceof KeyRequiredError)return null;throw e;}},
    /**
     * Rotates the customer key by re-wrapping each profile's data key locally (contract 00 §17):
     * no worker job, no bank login, C and credential versions unchanged. Retry with the SAME
     * backed-up target seed after an interruption; the old seed stays required until completion.
     * The data key itself only changes on the next successful job. If the old seed may have leaked,
     * pass `rollDataKeys: true` to run a verify job per profile straight away (bank logins; OTP banks
     * need `onOtp`).
     */
    rotate: async (newSeed:string, opts:JobOptions&{rollDataKeys?:boolean;suite?:c.CustomerKeySuite}={}) => {
      const current=await this.http('/keys/current'),old=await this.local(undefined,current.kid),next=await this.local(newSeed,undefined,opts.suite);
      let result=current;
      if(current.kid!==next.kid) {
        if(current.kid!==old.kid)throw new KeyMismatchError();
        const pending=await this.keys.pending();if(pending&&pending.kid!==next.kid)throw new KeyMismatchError();
        // Scope "own": this client re-wraps only its own key's profiles, so the API lets it rotate in a
        // workspace whose dashboard browsers hold logins on other keys.
        if(!pending)await this.http('/keys/rotate','POST',c.signKeyRegistration(next,current.orgId),opts.signal,{'Banklink-Rotate-Scope':'own'});
        for(const p of await this.profiles.list()) {
          // Only this key's profiles move. Skip those already on the target after a partial rotation, and
          // those locked to the workspace's other keys (a member's browser key, another API key): they stay.
          if(p.kid!==old.kid)continue;
          const env=await this.http(`/profiles/${segment(p.id)}/envelope`,'GET',undefined,opts.signal);
          if(env.profileId!==p.id||env.kid!==old.kid||env.bankId!==p.bankId||!Number.isSafeInteger(env.credentialVersion))throw new TicketInvalidError();
          let out;
          try{out=await c.customerRewrap({orgId:current.orgId,profileId:p.id,bankId:env.bankId,credentialVersion:env.credentialVersion,W:env.W},old,next);}
          catch{throw new CeremonyError('decrypt_failed');}
          await this.http(`/profiles/${segment(p.id)}/rewrap`,'POST',{credentialVersion:env.credentialVersion,fromKid:old.kid,toKid:next.kid,W:out.W,approval:out.approval,approvalSig:out.approvalSig},opts.signal);
        }
        result=await this.http('/keys/rotate/complete','POST',{},opts.signal);
      }
      this.seed=newSeed;
      if(opts.rollDataKeys) for(const p of await this.profiles.list()) if(p.kid===next.kid) await this.profiles.verify(p.id,opts);
      return result;
    },
    /**
     * Move this organisation's key and every saved profile to the post-quantum suite (00 §2a), keeping
     * the same seed: no new backup, no worker job, no bank login. It is a rotation to the suite-2 key
     * derived from the current seed, so it is safe to call again after an interruption.
     */
    upgradeToPostQuantum: async (opts:JobOptions={}) => {
      const value=this.seed??await this.options.keyProvider?.(); if(!value) throw new KeyRequiredError();
      return this.keys.rotate(value,{...opts,suite:2});
    },
  };
  readonly banks={list:():Promise<Bank[]>=>this.http('/banks')};
  /**
   * Writes the key binding into a hosted request's url from what this client knows. On create: the key
   * id the caller asked for, and the configured seed (`key`) must be able to open what the link
   * produces. Without either, and on get, it binds the key the API reported for the link.
   */
  private async bindHosted(r:V2HostedRequest, kind:'link'|'access', check?:{expected?:string}):Promise<V2HostedRequest> {
    const url=this.hostedPage(r,kind);
    const kid=r.customerKeyId;
    if(check?.expected!==undefined&&kid!==check.expected) throw new KeyMismatchError();
    // Links made before keys were named (migration 040) follow the active key; still v2 only.
    if(!kid) { url.hash='protocol=v2'; return {...r,url:url.toString()}; }
    if(check&&this.seed) await this.local(this.seed,kid);
    return {...r,url:bindHostedUrl(url.toString(),kid)};
  }
  /**
   * The API's hosted URL, accepted only on the hosted page's origin, with nothing but a request token
   * of this kind whose mode is the API key's: a live key never hands out a test link (which the page
   * would run against the sandbox's public root), and a test key never a live one. The API's
   * fragment is dropped; bindHosted writes its own.
   */
  private hostedPage(r:V2HostedRequest, kind:'link'|'access'):URL {
    let u:URL; try{u=new URL(String(r?.url));}catch{throw new HostedUrlInvalidError();}
    const token=u.searchParams.get('request')??'',mode=isTestKey(this.options.apiKey)?'test':'live';
    if(r.kind!==kind||u.origin!==this.hostedOrigin||u.username||u.password||u.pathname!=='/'||[...u.searchParams.keys()].join()!=='request'||!HOSTED_TOKENS[mode][kind].test(token))
      throw new HostedUrlInvalidError();
    u.hash=''; return u;
  }
  /**
   * The key ids the configured seed can have: its suite's first, then the other suite's (a key registered
   * before post-quantum was the default). Empty without a configured key.
   */
  private async ownKids():Promise<string[]> {
    const kids:string[]=[];
    for(const suite of (this.suite===2?[2,1]:[1,2]) as c.CustomerKeySuite[]) {
      let k:c.CustomerKeys;
      try{k=await this.local(undefined,undefined,suite);}catch(e){if(e instanceof KeyRequiredError)return [];throw e;}
      kids.push(k.kid);k.encPriv.fill(0);k.sigPriv.fill(0);
    }
    return kids;
  }
  /**
   * Creates a hosted request locked to `customerKeyId`, or else to this client's own key: a workspace may
   * hold several keys, and the API's default isn't necessarily this one. A seed registered under neither
   * suite's key id is not one of the workspace's keys (KeyMismatchError, nothing created).
   */
  private async createHosted(path:HostedPath, input:V2HostedRequestInput):Promise<[V2HostedRequest,V2HostedRequestInput]> {
    if(input.customerKeyId!==undefined) return [await this.http(`/${path}`,'POST',input),input];
    const kids=await this.ownKids();
    if(!kids.length) return [await this.http(`/${path}`,'POST',input),input];
    for(const kid of kids) {
      const named={...input,customerKeyId:kid};
      try{return [await this.http(`/${path}`,'POST',named),named];}
      catch(e){if(!(e instanceof CeremonyError&&e.code==='customer_key_not_found'))throw e;}
    }
    throw new KeyMismatchError();
  }
  private hostedRequests(path:HostedPath) {
    const kind=path==='link-requests'?'link':'access';
    return {
      create:async(given:V2HostedRequestInput):Promise<V2HostedRequest>=>{
        // Older clients cannot open a sync ticket for a saved link. Request it explicitly so that
        // callers still using those versions keep their original account-list contract.
        const requested = kind === 'link' ? { ...given, fetchTransactions: given.fetchTransactions === undefined ? true : given.fetchTransactions } : given;
        const [r,input]=await this.createHosted(path,requested);
        // A link this client can't vouch for is revoked rather than handed out.
        try {
          const bound = await this.bindHosted(r,kind,{expected:input.customerKeyId});
          // Do not hand out a setup-only link when a fetch was requested, or silently add a charge.
          if (kind === 'link' && (bound.fetchTransactions === true) !== input.fetchTransactions) {
            throw new CeremonyError('hosted_fetch_mismatch');
          }
          if (bound.bankingProfile !== input.bankingProfile) throw new CeremonyError('hosted_profile_mismatch');
          return bound;
        } catch(e){await this.http(`/${path}/${segment(r.id)}`,'DELETE').catch(()=>{});throw e;}
      },
      get:async(id:string):Promise<V2HostedRequest>=>this.bindHosted(await this.http(`/${path}/${segment(id)}`),kind),
      revoke:async(id:string)=>{await this.http(`/${path}/${segment(id)}`,'DELETE');},
      /**
       * Open the first fetch, or the account list for setup-only links, with your own key, within 24 hours of
       * completion. Call it again if it fails on the way: the result is there until this has opened it once.
       */
      result:async(id:string):Promise<{jobId:string;profileId:string|null;bankId:string;data:unknown}>=>{
        return this.openHosted(path, id, await this.hostedRequests(path).get(id), true);
      },
    };
  }
  private async openHosted(path:HostedPath, id:string, r:V2HostedRequest, confirm:boolean) {
    if(r.id!==id||r.status!=='completed'||!r.jobId)throw new CeremonyError('request_not_completed');
    if (path === 'verify-requests' && (!r.customerKeyId || r.profileId !== null || !(r as V2VerifyRequest).consent))
      throw new CeremonyError('verify_request_mismatch');
    const jobId=r.jobId;
    return aboutJob(jobId,async()=>{
      // Results remain locked to the request's original key after a rotation.
      // Check first: an API without Banklink-Keep-Result hands a result out once, and the wrong key must not use that up.
      const keys = await this.local(undefined, r.customerKeyId ?? (await this.keys.current()).kid);
      const orgId = await this.org(), hosts = await this.hosts();
      const syncLink = r.kind === 'link' && r.fetchTransactions === true;
      const state=await this.job(jobId,undefined,syncLink ? SAVED_FETCH : undefined);
      if(state.jobId!==jobId||state.status!=='completed'||!state.sealedResult||!state.ticket)throw new CeremonyError('result_unavailable');
      return this.open(state,keys,hosts,{orgId,profileId:r.profileId,...(r.bankId?{bankId:r.bankId}:{}),operation:r.kind==='link' && !syncLink?'link':'sync',releaseMode:'fields',credentialVersion:null},confirm);
    });
  }

  private async collectVerify(id: string): Promise<VerifyRecord> {
    const r = await this.verifyRequests.get(id);
    if (!r.consent?.agreedAt || !r.completedAt || !r.dateRange?.dateFrom || !r.dateRange.dateTo)
      throw new CeremonyError('request_not_completed');
    const result = await this.openHosted('verify-requests', id, r, false);
    return { requestId: id, purpose: r.purpose, consent: r.consent, completedAt: r.completedAt,
      dateFrom: r.dateRange.dateFrom, dateTo: r.dateRange.dateTo,
      bankId: result.bankId, jobId: result.jobId, data: result.data };
  }

  /**
   * Opens a finished job's result with only the API's reply to go on, then confirms it. The ticket, signed by the worker
   * that ran the job, says whose result it is: it is checked as at its issue time, against what the caller knows (`expect`).
   */
  private async open(state:any,keys:c.CustomerKeys,hosts:c.HostList,expect:Partial<c.TicketExpectations>&{orgId:string},confirm=true):Promise<{jobId:string;profileId:string|null;bankId:string;data:unknown}> {
    let t:c.Ticket,data:unknown;
    try{
      t=c.verifyTicket(state.ticket,state.ticketSig,hosts,{...state.ticket,...expect},{now:()=>new Date(Date.parse(state.ticket.issuedAt))});
      if(t.jobId!==state.jobId)throw new TicketInvalidError();
      data=await c.customerOpenResult(state.sealedResult,keys,c.ticketHash(t),t.jobId);
    }catch{throw new TicketInvalidError();}
    if(confirm) await this.confirm(t.jobId);
    return {jobId:t.jobId,profileId:t.profileId,bankId:t.bankId,data};
  }
  /** Hosted links save a profile and fetch in one sign-in. Use sync only for subsequent refreshes. */
  readonly linkRequests=this.hostedRequests('link-requests');
  /** Hosted one-off fetches: nothing is saved; collect the transactions with `result()`. */
  readonly accessRequests=this.hostedRequests('access-requests');
  /** One-time Verify requests. Purpose and dates are shown before sign-in. Keep local review rules out of the request. */
  readonly verifyRequests = {
    create: async ({ purpose, reference, dateFrom, dateTo, customerKeyId, expiresAt }: V2VerifyRequestInput): Promise<V2VerifyRequest> => {
      const input = { purpose, reference, dateFrom, dateTo, customerKeyId, expiresAt };
      const api = this.hostedRequests('verify-requests');
      const r = await api.create(input) as V2VerifyRequest;
      if (r.purpose !== purpose || !r.customerKeyId || r.dateRange?.dateFrom !== dateFrom || r.dateRange?.dateTo !== dateTo) {
        await api.revoke(r.id).catch(() => {});
        throw new CeremonyError('verify_request_mismatch');
      }
      return r;
    },
    get: async (id: string): Promise<V2VerifyRequest> => this.hostedRequests('verify-requests').get(id) as Promise<V2VerifyRequest>,
    revoke: this.hostedRequests('verify-requests').revoke,
    result: this.hostedRequests('verify-requests').result,
    /** Keeps the encrypted delivery available for retries until acknowledged or expired. */
    collect: (id: string): Promise<VerifyRecord> => this.collectVerify(id),
    evaluate: evaluateRental,
    /** Retry just this step by saved job ID after a lost response. */
    acknowledge: async (jobId: string): Promise<void> => aboutJob(jobId, async () => {
      await this.repeat(() => this.http('/jobs/' + segment(jobId) + '/result', 'DELETE', undefined, undefined, { 'Banklink-Verify-Result': '1' }), 3);
    }),
    /** Upsert by jobId. A rejected save leaves the delivery available for another attempt. */
    saveResult: async (id: string, save: (record: VerifyRecord) => Promise<void> | void): Promise<VerifyRecord> => {
      if (typeof save !== 'function') throw new CeremonyError('invalid_options');
      const record = await this.collectVerify(id);
      const jobId = record.jobId;
      const saved: unknown = await save(record);
      if (saved === false) throw new CeremonyError('save_failed');
      await this.verifyRequests.acknowledge(jobId);
      return record;
    },
  };
  readonly profiles={
    list:():Promise<ProfileMetadata[]>=>this.http('/profiles'),
    delete:async(id:string)=>{await this.http(`/profiles/${segment(id)}`,'DELETE');},
    create:async(input:CreateOptions):Promise<{id:string;bankId:string;data:unknown}>=>{
      input={...input,fields:this.sendable(input.fields)};
      const info=await this.keys.current(),keys=await this.local(undefined,info.kid),id=randomUUID();
      let data;
      try{
        // A choice is owed on a link with a chooser: mark the first envelope so a replay of it never reads everything (08 §7.1).
        const pending=await this.wantsChooser(input.bank,'link',input,input.signal);
        const envelope=await c.createEnvelope(pending?{v:2,fields:input.fields,accounts:{v:1,pending:true}}:{v:1,fields:input.fields},{orgId:info.orgId,profileId:id,bankId:input.bank,credentialVersion:1},keys);
        const req=await this.http('/profiles','POST',{profileId:id,bankId:input.bank,...(input.nickname?{nickname:input.nickname}:{}),envelope},input.signal);
        data=await this.execute(req,keys,info.orgId,{profileId:id,bankId:input.bank,operation:'link',version:1},input,undefined,undefined,false,pending);
      }catch(e){
        // The first link never succeeded: drop the profile so a wrong password isn't kept. Best effort.
        try{await this.http(`/profiles/${segment(id)}`,'DELETE');}catch{}
        throw e;
      }
      return {id,bankId:input.bank,data};
    },
    verify:(id:string,opts:JobOptions={})=>this.saved(id,'link',opts),
    sync:(id:string,opts:JobOptions={})=>this.saved(id,'sync',opts),
    /**
     * One-off fetch. Stores nothing and needs no customer key: a throwaway key is made in memory
     * for this job, the result is sealed to it, and it's wiped when the job ends. If the fetch may have finished without
     * its result reaching you, the key stays in this client's memory for `result(jobId)`, until the API deletes the result.
     */
    syncOnce:async(input:CreateOptions)=>{
      input={...input,fields:this.sendable(input.fields)};
      const orgId=await this.org(),seed=c.generateSeed(),keys=c.deriveCustomerKeys(seed,{suite:this.suite});seed.fill(0);
      let jobId='';
      try{
        const req=await this.http('/sync-once','POST',{bankId:input.bank,ephemeralKey:true},input.signal);jobId=req.jobId;
        return await this.execute(req,keys,orgId,{profileId:null,bankId:input.bank,operation:'sync',version:null},input,input.fields,undefined,true);
      }finally{if(this.oneOffKeys.get(jobId)!==keys)wipe(keys);}
    },
    /**
     * The result of a job that never reached you: `jobId` is on the error that `sync`, `verify`, `syncOnce` or a hosted
     * `result(id)` threw. Contacts no bank and costs nothing. The result is there for 15 minutes after the job finished
     * (24 hours for a hosted one), or until it has been opened once. Throws what ended a job that has none, and
     * `job_not_finished` while it is still running. After `syncOnce`, only the client that made the call can open it.
     */
    result:(jobId:string):Promise<{jobId:string;profileId:string|null;bankId:string;data:unknown}>=>aboutJob(jobId,async()=>{
      const state=await this.job(jobId,undefined,SAVED_FETCH);
      if(state.jobId!==jobId)throw new TicketInvalidError();
      const over=ended(state);
      if(over){this.forget(jobId);throw over;}
      if(state.status!=='completed')throw new CeremonyError('job_not_finished');
      // `kid` names the key the result is sealed to, as rotations leave it behind; none for a one-off fetch.
      const keys=state.kid?await this.local(undefined,state.kid):this.oneOffKeys.get(jobId);
      if(!keys)throw new KeyMismatchError();
      const result=await this.open(state,keys,await this.hosts(),{orgId:await this.org()});
      this.forget(jobId);return result;
    }),
  };
  /**
   * Throwaway keys of one-off fetches whose result may still be waiting (job id → key). Never written anywhere. Wiped once
   * the result is opened, once the API says there is none, and in any case when it would have been deleted.
   */
  private readonly oneOffKeys=new Map<string,c.CustomerKeys>();
  private remember(jobId:string,keys:c.CustomerKeys,until:number) {
    this.oneOffKeys.set(jobId,keys);
    setTimeout(()=>this.forget(jobId),Math.max(0,until-Date.now())).unref?.();
  }
  private forget(jobId:string) { const keys=this.oneOffKeys.get(jobId);if(keys){wipe(keys);this.oneOffKeys.delete(jobId);} }
  /** With a test key, only the synthetic sandbox fields (sandboxFields) are ever sealed; live keys send what they're given. */
  private sendable(fields:Record<string,string>) { return isTestKey(this.options.apiKey)?sandboxFields(fields):fields; }
  /** Whether to send a chooser: a sync needs the bank's `accountChoice`, a link its `rememberedChoice`. */
  private async wantsChooser(bankId:string,operation:c.Operation,opts:JobOptions,signal?:AbortSignal):Promise<boolean> {
    if(!opts.onAccountChoice||(operation!=='sync'&&operation!=='link'))return false;
    if(opts.accounts?.length)throw new CeremonyError('invalid_options');
    const banks:Bank[]=await this.http('/banks','GET',undefined,signal),b=banks.find(x=>x.bankId===bankId);
    return operation==='sync'?b?.accountChoice===true:b?.rememberedChoice===true;
  }
  private async saved(id:string,operation:'link'|'sync',opts:JobOptions) {
    const info=await this.keys.current(),keys=await this.local(undefined,info.kid),p:ProfileMetadata=await this.http(`/profiles/${segment(id)}`);
    if(p.id!==id)throw new TicketInvalidError();
    const req=await this.http(`/profiles/${segment(id)}/${operation==='link'?'verify':'sync'}`,'POST',{},opts.signal);
    return this.execute(req,keys,info.orgId,{profileId:id,bankId:p.bankId,operation,version:p.credentialVersion},opts);
  }
  private async execute(req:c.ReleaseRequest,keys:c.CustomerKeys,orgId:string,expect:{profileId:string|null;bankId:string;operation:c.Operation;version:number|null},opts:JobOptions,fields?:Record<string,string>,rekeyTo?:c.CustomerPublicKey,oneOffKey=false,decided?:boolean):Promise<unknown> {
    let last='';
    const status=(s:JobStatus)=>{const k=JSON.stringify(s);if(k===last)return;last=k;try{opts.onStatus?.(s);}catch{/* a display bug never breaks a job */}};
    const deadline=AbortSignal.timeout(opts.timeoutMs??this.options.timeoutMs??240000),signal=opts.signal?AbortSignal.any([opts.signal,deadline]):deadline;
    const check=()=>{if(signal.aborted)throw new CeremonyError(opts.signal?.aborted?'cancelled':'timeout');};
    const bounded=async<T>(fn:()=>Promise<T>):Promise<T>=>{
      check();let abort!:()=>void;
      const aborted=new Promise<never>((_,reject)=>{
        abort=()=>reject(new CeremonyError(opts.signal?.aborted?'cancelled':'timeout'));
        signal.addEventListener('abort',abort,{once:true});
        if(signal.aborted)abort();
      });
      try{return await Promise.race([aborted,Promise.resolve().then(()=>{check();return fn();})]);}
      finally{signal.removeEventListener('abort',abort);}
    };
    let chooser:c.ChooserKeys|undefined,until=0;
    try {
      status({stage:'preparing'});check();
      if(opts.onAccountChoice&&(expect.operation==='sync'||expect.operation==='link')) {
        // `decided`: the caller already settled it (create's pending marker must agree with the chooser).
        if(decided??await this.wantsChooser(expect.bankId,expect.operation,opts,signal))chooser=c.generateChooserKeys({postQuantum:this.options.postQuantum!==false});
      }
      const hosts=await this.hosts(signal);let built;
      try {
        if(req.profile?.id!==expect.profileId||req.profile?.bankId!==expect.bankId||req.operation!==expect.operation||req.releaseMode!==(fields?'fields':'dek')||req.credential?.credentialVersion!==(expect.version??undefined)||req.expiresAt!==req.ticket.expiresAt)throw new TicketInvalidError();
        built=await c.customerBuildRelease(req,keys,{orgId,expect,fields,rekeyTo,...(chooser?{chooser:{encPub:chooser.encPub}}:{}),request:expect.operation==='rekey'?undefined:{...(opts.accounts?{accounts:opts.accounts}:{}),...(opts.fromDate?{fromDate:opts.fromDate}:{}),...(opts.toDate?{toDate:opts.toDate}:{})}},{hosts,requirePostQuantum:this.options.postQuantum!==false});
      }catch{throw new TicketInvalidError();}
      // From here there can be a result: until the ticket expires the job can still finish, and the API holds what it brought.
      until=Date.parse(built.ticket.expiresAt)+RESULT_MS;
      // A throwaway key isn't registered, so the API checks the approval against the key sent here.
      await this.http(`/jobs/${segment(req.jobId)}/release`,'POST',oneOffKey?{...built.response,customer:c.publicPart(keys)}:built.response,signal);
      status({stage:'signing_in'});
      // Poll fast at first, then back off to 2 s so long jobs stay well inside API rate limits.
      let otpCount=0,chosen=false,poll=this.options.pollIntervalMs??250;const maxPoll=Math.max(poll,2000);
      for(;;) {
        check();if(Date.parse(built.ticket.expiresAt)<=Date.now())throw new JobExpiredError();
        const state=await this.job(req.jobId,signal);
        if(state.jobId!==req.jobId)throw new TicketInvalidError();
        const over=ended(state);if(over)throw over;
        if(state.status==='completed') {
          status({stage:'decrypting'});
          let data;try{data=await c.customerOpenResult(state.sealedResult,keys,built.ticketHash,req.jobId);}catch{throw new TicketInvalidError();}
          await this.confirm(req.jobId);return data;
        }
        if(state.status==='running')status(progress(state.progress,async()=>{check();await this.http(`/jobs/${segment(req.jobId)}/qr-retry`,'POST',{},signal);}));
        if(state.status==='awaiting_otp') {
          status({stage:'awaiting_otp'});
          if(!opts.onOtp)throw new OtpRequiredError();if(++otpCount>3)throw new CeremonyError('otp_limit');
          const otp=await bounded(opts.onOtp);check();const sealedRelease=await c.customerBuildOtpRelease(built.ticket,otp);
          await this.http(`/jobs/${segment(req.jobId)}/otp`,'POST',{sealedRelease},signal);
        } else if(state.status==='awaiting_account_choice'&&chooser&&opts.onAccountChoice) {
          // The POST is answered 202 and the job may still read as waiting for a poll or two: choose once.
          if(!chosen) {
            let list;try{list=await c.customerOpenAccounts(state.sealedAccounts,chooser,built.ticketHash,req.jobId);}catch{throw new TicketInvalidError();}
            const expiresAt=list.choiceExpiresAt;status({stage:'awaiting_account_choice',expiresAt});
            const left=Date.parse(expiresAt)-Date.now();if(!(left>0))throw new CeremonyError('choice_expired');
            let timer:ReturnType<typeof setTimeout>|undefined;
            const answer=await Promise.race([bounded(()=>opts.onAccountChoice!(list.accounts.map(a=>({...a})),{...(list.max!==undefined?{max:list.max}:{}),expiresAt})),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new CeremonyError('choice_expired')),left);})]).finally(()=>clearTimeout(timer));
            check();
            const known=new Set(list.accounts.map(a=>a.ref));
            const isObj=typeof answer==='object'&&answer!==null&&!Array.isArray(answer);
            const refs:unknown=isObj?(answer as {accounts?:unknown}).accounts:answer;
            const remember:unknown=isObj?(answer as {remember?:unknown}).remember:undefined;
            if(isObj&&Object.keys(answer as object).some(k=>k!=='accounts'&&k!=='remember'))throw new CeremonyError('choice_invalid');
            if(remember!==undefined&&typeof remember!=='boolean')throw new CeremonyError('choice_invalid');
            if(!Array.isArray(refs)||!refs.length||new Set(refs).size!==refs.length||refs.some(r=>typeof r!=='string'||!known.has(r))||(list.max!==undefined&&refs.length>list.max))throw new CeremonyError('choice_invalid');
            const sealedRelease=await c.customerBuildChoiceRelease(built.ticket,refs as string[],remember===undefined?{}:{remember});
            await this.http(`/jobs/${segment(req.jobId)}/choice`,'POST',{sealedRelease},signal);chosen=true;
          }
        } else if(state.status!=='running'&&state.status!=='awaiting_release')throw new CeremonyError('invalid_response');
        await bounded(()=>new Promise<void>(resolve=>{const timer=setTimeout(done,poll);function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve();}signal.addEventListener('abort',done,{once:true});}));
        poll=Math.min(maxPoll,Math.ceil(poll*1.5));
      }
    } catch(e) {
      const reason=signal.aborted?new CeremonyError(opts.signal?.aborted?'cancelled':'timeout'):e instanceof CeremonyError?e:new CeremonyError('operation_failed');
      if(typeof req?.jobId!=='string')throw reason;
      // Stops a job that is still running, and its fetch is refunded. One that finished first was charged: the header
      // leaves its result for profiles.result(). (An API without it wipes that result, and doesn't say how the job ended.)
      let outcome:string|undefined;
      try{outcome=(await this.http(`/jobs/${segment(req.jobId)}`,'DELETE',undefined,undefined,KEEP_RESULT)).status??'cancelled';}catch{/* no answer: it may still finish */}
      if(oneOffKey&&until&&(outcome===undefined||outcome==='completed'))this.remember(req.jobId,keys,until);
      throw Object.assign(reason,{jobId:req.jobId});
    } finally { chooser?.encPriv.fill(0); }
  }
}
export default BanklinkV2;
