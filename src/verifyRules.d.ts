import type { V2VerifyRequest } from './v2';
export interface VerifyRecord {
    requestId: string;
    purpose: V2VerifyRequest['purpose'];
    consent: NonNullable<V2VerifyRequest['consent']>;
    dateFrom: string;
    dateTo: string;
    completedAt: string;
    jobId: string;
    bankId: string;
    data: unknown;
}
export interface VerifyCheck {
    id: string;
    answer: 'meets' | 'does_not_meet' | 'cant_tell';
    reason: string;
    note: string;
}
/** Local only. Reuse the saved record, even after its delivery was acknowledged. */
export declare function evaluateRental(template: unknown, record: VerifyRecord, rentCents?: number): VerifyCheck[];
