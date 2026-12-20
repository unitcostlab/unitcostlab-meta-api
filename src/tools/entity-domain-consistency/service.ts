import type { BoundedTtlCache } from '../../core/cache.js';
import { UnsafeTargetError } from '../../core/safe-http.js';
import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { domainComparison, replaySpf, screenObservedDomains } from './identity.js';
import {
  defaultDnsMailResolver, defaultRdapFetcher, defaultWebsiteProbeFetcher, evaluateEntityDomainConsistency,
  UNAVAILABLE_DNS, UNAVAILABLE_RDAP, UNAVAILABLE_SITE,
  type DnsMailResolver, type LiveDomainCheckBundle, type RdapFetcher, type WebsiteProbeFetcher,
} from './engine.js';
import type { EntityDomainConsistencyInput, EntityDomainConsistencyOutput } from './schema.js';

export interface EntityDomainServiceDeps {
  sanctionsStore: SanctionsStore;
  domainCache: BoundedTtlCache<LiveDomainCheckBundle>;
  rdapFetcher?: RdapFetcher;
  dnsResolver?: DnsMailResolver;
  websiteProbeFetcher?: WebsiteProbeFetcher;
}

export interface EntityDomainExecutionResult {
  output: EntityDomainConsistencyOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

// Public sources can fail independently. Policy errors must never become paid partial reports.
async function lookup<T>(fetcher: (domain: string) => Promise<T>, domain: string, fallback: T): Promise<T> {
  try {
    return await fetcher(domain);
  } catch (err) {
    if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
    if (err instanceof DomainNotFoundError) throw err;
    return fallback;
  }
}

function compact(out: EntityDomainConsistencyOutput) {
  const size = () => Buffer.byteLength(JSON.stringify(out));
  if (size() <= 3072) return;
  out.meta.compacted = true;
  out.website_probe.page_title = null;
  out.domain_evidence.registrar = null;
  if (size() <= 3072) return;
  if (out.sanctions_check.top_match && out.sanctions_check.top_match.length > 32) {
    out.sanctions_check.top_match = Array.from(out.sanctions_check.top_match).slice(0, 30).join('') + '…';
  }
  out.needs_verification = out.needs_verification.slice(0, 2);
  // Keep all machine-readable signals when a long hostname or many simultaneous conflicts dominate the budget.
  while (size() > 3072 && out.findings.length > 1) {
    const removed = out.findings.pop()!;
    (out.additional_finding_codes ??= []).unshift(removed.code);
  }
  if (size() > 3072) {
    out.needs_verification = out.needs_verification.slice(0, 1);
    out.sanctions_check.top_match = null; // keep every list, record ID and match method
    out.disclaimer = 'Screening only. Never authorizes payment.';
  }
  if (size() > 3072) throw new DomainNotFoundError('EVIDENCE_TOO_LARGE', 'Unable to safely encode the report.', 503);
}

export class EntityDomainConsistencyService {
  constructor(private readonly deps: EntityDomainServiceDeps) {}

  async check(input: EntityDomainConsistencyInput): Promise<EntityDomainExecutionResult> {
    const started = performance.now();
    const { site, dnsDomain } = domainComparison(input);
    if (input.website_domain && !site) {
      throw new DomainNotFoundError('INVALID_DOMAIN', 'website_domain must be a registrable public domain.', 400);
    }

    let liveBundle: LiveDomainCheckBundle | null = null;
    let cacheHit = false, cacheKey = '';
    if (input.include_live_checks && site && dnsDomain) {
      // Cache public evidence only. Re-evaluate private claims and previous payment data on every call.
      cacheKey = `${site.host}|${dnsDomain}|web:${input.include_website_probe ? '1' : '0'}`;
      const cached = input.require_live_evidence ? undefined : this.deps.domainCache.get(cacheKey);
      if (cached) {
        liveBundle = cached;
        cacheHit = true;
      } else {
        const [rdap, dns, website] = await Promise.all([
          lookup(this.deps.rdapFetcher ?? defaultRdapFetcher, site.registry, UNAVAILABLE_RDAP),
          lookup(this.deps.dnsResolver ?? defaultDnsMailResolver, dnsDomain, UNAVAILABLE_DNS),
          input.include_website_probe
            ? lookup(this.deps.websiteProbeFetcher ?? defaultWebsiteProbeFetcher, site.host, UNAVAILABLE_SITE) : null,
        ]);
        liveBundle = { rdap, dns, website, checkedAt: new Date().toISOString() };
      }
    }

    const output = evaluateEntityDomainConsistency({
      input, sanctionsStore: this.deps.sanctionsStore, liveBundle, cacheHit, latencyMs: 0,
    });
    if (input.spf_snapshot) output.spf_budget = replaySpf(input);
    if (input.brand_watch) output.brand_screen = screenObservedDomains(input);
    const complete = output.meta.live_checks_status === 'COMPLETE';
    if (input.require_live_evidence && !complete) {
      throw new DomainNotFoundError('LIVE_EVIDENCE_INCOMPLETE', 'A required live check was unavailable. Retry before payment.', 503);
    }
    if (output.sanctions_check.status === 'UNAVAILABLE' && !complete && !input.payee_or_beneficiary_name
        && !(site && input.contact_email) && !input.bank_details_changed && !input.previous_verified_domain) {
      throw new DomainNotFoundError('NO_SCREENING_EVIDENCE', 'No independent checks could be completed.', 503);
    }
    if (complete && liveBundle && !cacheHit) this.deps.domainCache.set(cacheKey, liveBundle, 6 * 3600_000);
    output.meta.latency_ms = Math.max(1, Math.round(performance.now() - started));
    compact(output);
    return { output, upstreamCostUsd: 0, responseBytes: Buffer.byteLength(JSON.stringify(output)) };
  }
}
