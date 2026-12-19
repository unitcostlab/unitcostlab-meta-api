import type { UsccVerificationResult } from './schema.js';

// Official GB 32100-2015 31-character code set (excludes I, O, Z, S, V)
const USCC_CHARSET = '0123456789ABCDEFGHJKLMNPQRTUWXY';
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28] as const;

export function computeUsccCheckChar(prefix17: string): string | null {
  const upper = prefix17.trim().toUpperCase();
  if (upper.length !== 17) return null;

  let sum = 0;
  for (let i = 0; i < 17; i += 1) {
    const idx = USCC_CHARSET.indexOf(upper[i]!);
    if (idx === -1) return null;
    sum += idx * USCC_WEIGHTS[i]!;
  }

  const checkIdx = (31 - (sum % 31)) % 31;
  return USCC_CHARSET[checkIdx] ?? null;
}

export function verifyChinaUscc(
  rawUscc: string | undefined,
  authorities: Record<string, string>,
  amrEntityTypes: Record<string, string>,
): UsccVerificationResult {
  if (!rawUscc) {
    return {
      provided: false,
      uscc: null,
      checksum_valid: null,
      registration_authority: null,
      entity_type: null,
      admin_division_code: null,
      note: 'No 18-digit China USCC supplied; request a business license (营业执照) copy to verify registration identity.',
    };
  }

  const uscc = rawUscc.trim().toUpperCase();
  if (uscc.length !== 18) {
    return {
      provided: true,
      uscc,
      checksum_valid: false,
      registration_authority: null,
      entity_type: null,
      admin_division_code: null,
      note: 'Invalid USCC length: GB 32100-2015 requires exactly 18 characters.',
    };
  }

  const expectedCheck = computeUsccCheckChar(uscc.slice(0, 17));
  const actualCheck = uscc[17]!;
  const checksumValid = expectedCheck !== null && expectedCheck === actualCheck;

  const authCode = uscc[0]!;
  const entityCode = uscc[1]!;
  const adminDiv = uscc.slice(2, 8);
  const authority = authorities[authCode] ?? `Unknown Authority (${authCode})`;
  const entityType =
    authCode === '9'
      ? (amrEntityTypes[entityCode] ?? `AMR Subtype (${entityCode})`)
      : `Non-AMR Entity Type (${entityCode})`;

  const validAdminDigits = /^\d{6}$/.test(adminDiv);
  const overallValid = checksumValid && validAdminDigits;

  return {
    provided: true,
    uscc,
    checksum_valid: overallValid,
    registration_authority: authority,
    entity_type: entityType,
    admin_division_code: adminDiv,
    note: overallValid
      ? `Valid GB 32100-2015 checksum (${authority} · ${entityType}, division ${adminDiv}). Cross-check live registration status via GSXT before wiring deposits.`
      : `GB 32100-2015 check failed (expected check char "${expectedCheck ?? 'INVALID_CHAR'}", got "${actualCheck}"); verify the supplier's business license for typos or forgery.`,
  };
}
