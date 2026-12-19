import type { AppConfig } from '../../config.js';
import type { BoundedTtlCache } from '../../core/cache.js';
import type { CpscLabSnapshot } from './cpsc-labs.js';
import { lookupDeviceEvidence } from './device-evidence.js';
import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import {
  compileCertLabRules,
  evaluateCertLabForensics,
  type CertLabRules,
  type CompiledCertLabRules,
} from './engine.js';
import {
  lookupOpenFdaWithCache,
  type OpenFda510kFetcher,
  type OpenFdaCacheEntry,
  type OpenFdaRegistrationFetcher,
} from './live-fda.js';
import type { CertLabVerifyInput, CertLabVerifyOutput } from './schema.js';

export interface CertLabVerifyServiceDeps {
  config: AppConfig;
  certLabRules: CertLabRules;
  cpscLabs?: CpscLabSnapshot;
  sanctionsStore: SanctionsStore;
  fdaCache: BoundedTtlCache<OpenFdaCacheEntry>;
  fdaRegFetcher?: OpenFdaRegistrationFetcher;
  fda510kFetcher?: OpenFda510kFetcher;
}

export interface CertLabVerifyExecutionResult {
  output: CertLabVerifyOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER = 'Screening only. Confirm original records, parties and scope.';

// Preserve all typed decisions, scope indices and evidence dates. Trim display text before secondary links.
function fitResponse(out: CertLabVerifyOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(out));
  const original = bytes();
  if (original <= 3072) return original;
  out.meta.compacted = true;
  const fda = out.fda_verification, audit = out.lab_and_entity_audit;
  fda.establishment_types = [];
  fda.listed_products_sample = [];
  delete out.manual_verification_links.fda_udi;
  const shorten = (value: string, max: number) => {
    const chars = Array.from(value);
    return chars.length > max ? chars.slice(0, max).join('') + '…' : value;
  };
  for (const key of ['k510_device_name', 'k510_applicant', 'registered_firm_name'] as const) {
    if (fda[key]) fda[key] = shorten(fda[key], 36);
  }
  if (audit.cpsc?.name) audit.cpsc.name = shorten(audit.cpsc.name, 36);
  audit.sanctions_cross_check.matched_entities = audit.sanctions_cross_check.matched_entities.slice(0, 1).map(n => shorten(n, 44));
  const compact = bytes();
  if (compact <= 3072) return compact;
  out.ul_verification.summary = '';
  out.fcc_verification.summary = '';
  audit.manufacturer_mismatch.note = '';
  out.actionable_checklist = [out.fda_verification.recall?.notice
    ? 'Hold and verify FDA notice, DI and lot.'
    : 'Resolve flagged records with issuer before payment.'];
  delete out.manual_verification_links.fcc_test_firms;
  delete out.manual_verification_links.fda_recall;
  const concise = bytes();
  if (concise <= 3072) return concise;
  // Keep every flag. Typed FDA fields and source dates survive even when display names must be elided.
  audit.manufacturer_mismatch.compared_entities = [];
  delete out.manual_verification_links.fda_registration;
  delete out.manual_verification_links.fda_510k;
  if (bytes() > 3072) {
    fda.k510_device_name = fda.k510_applicant = fda.registered_firm_name = null;
    if (audit.cpsc) delete audit.cpsc.name;
    if (bytes() > 3072) {
      out.manual_verification_links = {};
      out.disclaimer = 'Screen only.';
      if (bytes() > 3072) {
        // Detailed per-source outcomes remain in the typed blocks.
        out.red_flags = ['Multiple findings. See FDA, FCC, UL, lab and entity statuses.'];
      }
    }
  }
  const final = bytes();
  if (final > 3072) throw new Error('Unable to safely serialize certificate evidence within response limit.');
  return final;
}

export class CertLabVerifyService {
  private readonly deps: CertLabVerifyServiceDeps;
  private readonly compiled: CompiledCertLabRules;

  constructor(deps: CertLabVerifyServiceDeps) {
    this.deps = deps;
    this.compiled = compileCertLabRules(deps.certLabRules);
  }

  async verify(input: CertLabVerifyInput): Promise<CertLabVerifyExecutionResult> {
    const startMs = performance.now();
    const { config, sanctionsStore, fdaCache, fdaRegFetcher, fda510kFetcher } = this.deps;

    let liveFdaReg = null;
    let liveFda510k = null;
    let deviceEvidence = null;
    let fdaCacheHit = false;

    const premarket = input.fda_510k_number?.startsWith('BK') ? undefined : input.fda_510k_number;
    if (input.cpsc_lab_id && !this.deps.cpscLabs) throw new Error('CPSC lab snapshot unavailable.');
    if (input.include_live_fda_lookup && (input.fda_registration_number || premarket)) {
      const timeoutMs = config.certVerify.fdaTimeoutMs;
      const [fdaLookup, deviceLookup] = await Promise.all([
        lookupOpenFdaWithCache({
          registrationNumber: input.fda_registration_number, kNumber: premarket, cache: fdaCache, timeoutMs,
          regFetcher: fdaRegFetcher, k510Fetcher: fda510kFetcher,
        }),
        lookupDeviceEvidence(input, fdaCache, timeoutMs).catch(() => {
          throw new Error('Official openFDA API temporarily unavailable for UDI or recalls (zero charge, retry shortly).');
        }),
      ]);
      liveFdaReg = fdaLookup.registration;
      liveFda510k = fdaLookup.k510;
      deviceEvidence = deviceLookup?.decision ?? null;
      fdaCacheHit = fdaLookup.cacheHit && (deviceLookup?.cacheHit ?? true);
    }

    const evaluated = evaluateCertLabForensics({
      input,
      compiled: this.compiled,
      cpscLabs: this.deps.cpscLabs,
      sanctionsStore,
      liveFdaReg,
      liveFda510k,
      deviceEvidence,
    });

    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));
    const output: CertLabVerifyOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.compiled.raw.version,
        data_as_of: this.compiled.raw.effective_as_of,
        live_fda_cache_hit: fdaCacheHit,
        latency_ms: latencyMs,
      },
      ...evaluated,
      disclaimer: DISCLAIMER,
    };

    const responseBytes = fitResponse(output);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
