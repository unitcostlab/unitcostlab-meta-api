import { FULL_PGA_FIELDS, REFERENCE_PGA_FIELDS, type UsComplianceGuardInput, type UsComplianceGuardOutput } from './schema.js';
import type { ComplianceEfilingRules } from './engine.js';

type Filing = UsComplianceGuardOutput['cpsc_efiling'];

// CPSC eFiling FAQ and 16 CFR 1110.13. Filing attaches to certification,
// not to an HTS match. Full PGA does not require a registry account.
export function planFiling(
  input: UsComplianceGuardInput,
  rules: ComplianceEfilingRules,
  certificate: boolean,
  reviewScope: boolean,
): Filing {
  const route = input.entry_route ?? (input.origin_country === 'US' ? 'domestic' : 'standard');
  const ftz = route === 'ftz_withdrawal';
  const date = input.entry_date ?? new Date().toISOString().slice(0, 10);
  const effective = ftz ? rules.ftz_withdrawal_mandatory_date : rules.cpsc_efiling_mandatory_date;
  const filing: Filing = {
    entry_date: date,
    entry_route: route,
    mandatory_effective_date: effective,
    filing_method: null,
    missing_fields: [],
    status: 'NOT_TRIGGERED',
    cbp_pga_message_set_required: false,
    summary: 'No certificate trigger detected. Confirm product scope.',
  };
  if (route === 'domestic') {
    filing.status = 'DOMESTIC_NO_ENTRY';
    filing.summary = 'No import filing. Issue applicable certificate before distribution.';
  } else if (date < effective) {
    filing.status = 'BEFORE_EFFECTIVE_DATE';
    filing.summary = 'Before route cutover. Existing testing and certification still apply.';
  } else if (certificate) {
    const mail = route === 'international_mail';
    filing.status = mail ? 'MAIL_REGISTRY_REQUIRED' : ftz ? 'FTZ_REQUIRED_SINCE_2027_01_08' : 'REQUIRED_SINCE_2026_07_08';
    filing.cbp_pga_message_set_required = !mail;
    filing.filing_method = mail ? 'registry' : input.pga_mode;
    const required = filing.filing_method === 'reference' ? REFERENCE_PGA_FIELDS : FULL_PGA_FIELDS;
    filing.missing_fields = required.filter((key) => !input.pga_fields.includes(key));
    filing.summary = mail
      ? 'Enter certificate in CPSC Product Registry before US arrival.'
      : filing.filing_method === 'reference'
        ? 'Give broker all three Registry IDs for ACE at entry.'
        : 'File seven fields in ACE at entry. Registry optional.';
  } else if (reviewScope) {
    filing.status = 'LIKELY_REQUIRED_VERIFY_AGE';
    filing.summary = 'Check scope and age. An HTS flag alone never requires a certificate.';
  }
  return filing;
}

export function prioritize(
  recall: UsComplianceGuardOutput['recall_screening'],
  copy: UsComplianceGuardOutput['listing_copy_audit'],
  filing: Filing,
  risk: UsComplianceGuardOutput['risk_level'],
): UsComplianceGuardOutput['decision'] {
  if (recall.status === 'MATCHES_FOUND' && ['UPC', 'BRAND_MODEL'].includes(recall.match_basis)) {
    return { action: 'HOLD_RECALL', next_step: 'Pause sales. Compare item, lot and dates with CPSC notices.' };
  }
  if (copy.violations.length) {
    return { action: 'FIX_LISTING', next_step: 'Remove or substantiate flagged claims before publishing.' };
  }
  if (filing.missing_fields.length) {
    return { action: 'PREPARE_FILING', next_step: 'Verify certificate scope and supply missing fields.' };
  }
  if (recall.status === 'UNAVAILABLE_TIMEOUT_FALLBACK' || recall.partial) {
    return { action: 'REVIEW', next_step: 'Recall coverage incomplete. Recheck before sale.' };
  }
  if (recall.status === 'MATCHES_FOUND') {
    return { action: 'REVIEW', next_step: 'Compare affected brands, models and lot ranges. No SKU match established.' };
  }
  if (copy.prop65_exposure.matched_materials.length) {
    return { action: 'REVIEW', next_step: 'Verify California exposure. Material alone does not prove a warning is due.' };
  }
  if (risk !== 'LOW' || filing.filing_method || filing.status === 'LIKELY_REQUIRED_VERIFY_AGE') {
    return { action: 'REVIEW', next_step: 'Confirm applicable rules, evidence and certificate scope.' };
  }
  return { action: 'NO_FLAGS', next_step: 'No flags in screened inputs. Confirm scope and omissions.' };
}
