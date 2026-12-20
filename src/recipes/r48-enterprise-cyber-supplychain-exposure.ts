import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  normalizeDomainToken,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Target enterprise external web domain to scan for tech stack, TLS/SSL posture and DNS security records (e.g. "okta.com", "cloudflare.com").'),
  npm_packages: z.array(z.string().trim().min(1).max(80)).max(3).optional()
    .describe('Optional list of up to 3 public npm dependencies (e.g. ["lodash", "next"]) to cross-check live OSV.dev advisories.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'LOW_EXTERNAL_EXPOSURE',
    'MODERATE_HYGIENE_GAPS',
    'ELEVATED_SUPPLYCHAIN_OR_TLS_RISK',
    'CRITICAL_TLS_OR_CVE_ACTION',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  exposure_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  external_posture: z.object({
    technologies_detected: z.number().int(),
    key_stack_sample: z.array(z.string()).max(8),
    ssl_valid: z.boolean().nullable(),
    ssl_days_remaining: z.number().int().nullable(),
    ssl_issuer: z.string().nullable(),
    dns_has_spf: z.boolean().nullable(),
    dns_has_dmarc: z.boolean().nullable(),
    dns_nameserver_count: z.number().int(),
  }),
  supply_chain_advisories: z.object({
    packages_requested: z.array(z.string()).max(3),
    packages_checked: z.array(z.string()).max(3),
    packages_unavailable: z.array(z.string()).max(3),
    osv_advisories_found: z.number().int().nullable(),
    sample_advisory_ids: z.array(z.string()).max(5),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function parseVersionedPackage(spec: string): { name: string; version: string | null } {
  const trimmed = spec.trim();
  // Support scoped (@scope/pkg@1.2.3) and unscoped (lodash@4.17.20)
  const atIdx = trimmed.lastIndexOf('@');
  if (atIdx > 0) {
    const name = trimmed.slice(0, atIdx).trim();
    const version = trimmed.slice(atIdx + 1).trim();
    if (name && /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(version)) {
      return { name, version };
    }
  }
  return { name: trimmed, version: null };
}

function inferVersionedPackagesFromStack(stackEntries: Array<{ name: string; version: string | null }>): Array<{ name: string; version: string | null }> {
  const map: Array<[RegExp, string]> = [
    [/\bnext\.?js\b/i, 'next'],
    [/\breact\b/i, 'react'],
    [/\bjquery\b/i, 'jquery'],
    [/\bvue\.?js\b|\bvue\b/i, 'vue'],
    [/\bangular\b/i, '@angular/core'],
    [/\bexpress\b/i, 'express'],
    [/\blodash\b/i, 'lodash'],
  ];
  const found: Array<{ name: string; version: string | null }> = [];
  for (const entry of stackEntries) {
    // Also detect inline version strings like "jQuery 3.5.1" or "React 18.2.0"
    const inlineVer = entry.version ?? entry.name.match(/\b(\d+\.\d+(?:\.\d+)?)\b/)?.[1] ?? null;
    for (const [re, pkg] of map) {
      if (re.test(entry.name) && !found.some((f) => f.name === pkg)) {
        found.push(parseVersionedPackage(inlineVer ? pkg + '@' + inlineVer : pkg));
      }
    }
    if (found.length >= 2) break;
  }
  return found;
}

export const r48 = defineRecipe({
  id: 'R48',
  slug: 'enterprise-cyber-supplychain-exposure',
  mcpName: 'audit_enterprise_techstack_cve_exposure',
  shortLabel: 'Cyber & CVE Exposure',
  title: 'Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit',
  domain: 'Third-Party Cyber Risk & Vendor Security',
  audience: 'CISOs, TPRM vendor-security analysts, and cyber insurance underwriters',
  matrixGroup: 'devops-software',
  creditsPerCall: 55,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–18s live DataForSEO Tech × Strale SSL/DNS × OSV.dev',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'cybersecurity', 'tprm', 'ssl', 'dns', 'cve', 'osv', 'dataforseo'],
  requiredIngredients: ['dataforseo_domain_tech', 'strale_ssl_check', 'strale_dns_lookup'],
  optionalIngredients: [],
  freeSources: ['Google OSV.dev Open Source Vulnerability API'],
  description: 'Audits an enterprise domain external attack surface by fusing DataForSEO tech-stack detection, Strale SSL/TLS & DNS SPF/DMARC telemetry and live OSV.dev dependency advisories.',
  inputExample: {
    domain: 'cloudflare.com',
    npm_packages: ['react'],
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'enterprise-cyber-supplychain-exposure',
    mcpName: 'audit_enterprise_techstack_cve_exposure',
    useWhen: 'Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs.',
    minimumInput: 'Requires enterprise domain (optional up to 3 npm_packages).',
    valueAndOutput: 'Fuses DataForSEO tech stack, Strale SSL/DNS checks and OSV.dev advisories into a 0-100 exposure score.',
    scopeBoundary: 'Not for active penetration testing, port scanning, or private-repo SBOM audits.',
    llmsRoutingTask: 'Audit an enterprise domain external cyber posture across DataForSEO tech stack, Strale SSL/DNS and live OSV.dev CVEs',
    registryTitle: 'Enterprise Tech-Stack CVE & Cyber Exposure | UnitCostLab',
    registryDescription: 'DataForSEO tech × Strale SSL/DNS × OSV.dev enterprise cyber exposure audit — $0.55/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanDomain = normalizeDomainToken(input.domain) ?? input.domain;
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [techRes, sslRes, dnsRes] = await Promise.all([
      scope.callMonid('dataforseo_domain_tech', { target: cleanDomain }, { required: false }),
      scope.callMonid('strale_ssl_check', { domain: cleanDomain }, { required: false }),
      scope.callMonid('strale_dns_lookup', { domain: cleanDomain }, { required: false }),
    ]);

    if (!techRes && !sslRes && !dnsRes) {
      throw new RecipeUpstreamError('All live DataForSEO tech-stack and Strale SSL/DNS cyber feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R48 enterprise-cyber-supplychain-exposure');

    // Parse DataForSEO domain technologies (supports top-level array [{ technologies: {...} }] or tasks[0].result[0])
    const stackSet = new Set<string>();
    const stackEntries: Array<{ name: string; version: string | null }> = [];
    const addStackItem = (name: string, version: string | null = null) => {
      const clean = name.trim();
      if (!clean) return;
      if (!stackSet.has(clean)) {
        stackSet.add(clean);
        stackEntries.push({ name: clean, version });
      }
    };
    const tRoot = Array.isArray(techRes?.value) ? asRecord(techRes.value[0]) : asRecord(techRes?.value);
    const tasks = asArray(tRoot?.tasks);
    const firstTask = asRecord(tasks[0]);
    const taskResult = asRecord(asArray(firstTask?.result)[0]) ?? tRoot;
    const techObj = asRecord(taskResult?.technologies);
    if (techObj) {
      for (const group of Object.values(techObj)) {
        if (Array.isArray(group)) {
          for (const item of group) {
            if (typeof item === 'string') addStackItem(item);
            else {
              const ir = asRecord(item);
              const n = pickString(ir, ['name', 'technology']);
              if (n) addStackItem(n, pickString(ir, ['version']));
            }
          }
          continue;
        }
        const gRec = asRecord(group);
        if (gRec) {
          for (const sub of Object.values(gRec)) {
            for (const item of asArray(sub)) {
              if (typeof item === 'string') addStackItem(item);
              else {
                const ir = asRecord(item);
                const n = pickString(ir, ['name', 'technology']);
                if (n) addStackItem(n, pickString(ir, ['version']));
              }
            }
          }
        }
      }
    }
    for (const item of asArray(tRoot?.technologies_list ?? tRoot?.items ?? tRoot?.results)) {
      const r = asRecord(item);
      const n = typeof item === 'string' ? item.trim() : pickString(r, ['name', 'technology']);
      if (n) addStackItem(n, pickString(r, ['version']));
    }
    const stackList = [...stackSet];

    const parsedPackages = (input.npm_packages && input.npm_packages.length > 0
      ? input.npm_packages.map(parseVersionedPackage)
      : inferVersionedPackagesFromStack(stackEntries)).slice(0, 3);
    const packagesToCheck = parsedPackages.map((p) => (p.version ? `${p.name}@${p.version}` : p.name));
    const pinnedPackages = parsedPackages.filter((p): p is { name: string; version: string } => Boolean(p.version));
    const unversionedPackages = parsedPackages.filter((p) => !p.version).map((p) => p.name);

    // High-consequence CVE guard:
    // Never assert a target domain is vulnerable to CVEs without an actual observed/pinned component version.
    const checked: string[] = [];
    const unavailable: string[] = [];
    const osvIds: string[] = [];
    let osvTotal = 0;
    if (pinnedPackages.length > 0) {
      const advisoryResults = await Promise.all(
        pinnedPackages.map((pkg) =>
          fetcher(
            `https://api.deps.dev/v3/systems/npm/packages/${encodeURIComponent(pkg.name)}/versions/${encodeURIComponent(pkg.version)}`,
            { timeoutMs: 4000, headers: { Accept: 'application/json' } },
          )
            .then((vRes) => {
              if (!vRes.ok || vRes.truncated) return null;
              const vParsed = asRecord(JSON.parse(vRes.bodyText));
              const key = asRecord(vParsed?.versionKey);
              if (key && (key.name !== pkg.name || key.version !== pkg.version || String(key.system).toLowerCase() !== 'npm')) return null;
              if (!Array.isArray(vParsed?.advisoryKeys) || vParsed.advisoryKeys.some((row) => !pickString(asRecord(row), ['id']))) return null;
              return asArray(vParsed.advisoryKeys)
                .map((a) => pickString(asRecord(a), ['id']))
                .filter((id): id is string => Boolean(id));
            })
            .catch(() => null),
        ),
      );
      for (const [idx, ids] of advisoryResults.entries()) {
        const pkg = pinnedPackages[idx]!;
        const label = pkg.name + '@' + pkg.version;
        if (!ids) {
          unavailable.push(label);
          continue;
        }
        checked.push(label);
        osvTotal += ids.length;
        for (const id of ids.slice(0, 2)) if (osvIds.length < 5 && !osvIds.includes(id)) osvIds.push(id);
      }
      if (checked.length) scope.recordSource({ source: 'depsdev:advisory_api', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
      if (unavailable.length) scope.recordSource({ source: 'depsdev:advisory_api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
    }
    const knownCount = unavailable.length && !osvTotal ? null : osvTotal;

    const sslRoot = asRecord(asRecord(sslRes?.value)?.output) ?? asRecord(asRecord(sslRes?.value)?.data) ?? asRecord(sslRes?.value);
    const sslValid = typeof sslRoot?.valid === 'boolean'
      ? sslRoot.valid
      : typeof sslRoot?.is_valid === 'boolean'
        ? sslRoot.is_valid
        : null;
    const sslDaysRaw = pickNumber(sslRoot, ['days_remaining', 'daysRemaining', 'days_until_expiry', 'valid_days_remaining']);
    const sslDays = sslDaysRaw !== null ? Math.round(sslDaysRaw) : null;
    const sslIssuer = pickString(sslRoot, ['issuer', 'issuer_org', 'issuer_cn'])
      ?? pickString(asRecord(sslRoot?.issuer), ['O', 'CN', 'organization']);

    const dnsRoot = asRecord(asRecord(dnsRes?.value)?.output) ?? asRecord(asRecord(dnsRes?.value)?.data) ?? asRecord(dnsRes?.value);
    const recordsObj = asRecord(dnsRoot?.records) ?? dnsRoot;
    const rawTxt = recordsObj?.TXT ?? recordsObj?.txt ?? dnsRoot?.txt_records;
    const txtInspectable = Array.isArray(rawTxt) || typeof rawTxt === 'string';
    const txtJoined = txtInspectable ? JSON.stringify(rawTxt) : '';
    // High-consequence DNS guard:
    // Distinguish unavailable/uninspected TXT records (null = unknown) from verified missing SPF/DMARC (false).
    const hasSpf = typeof dnsRoot?.has_spf === 'boolean'
      ? dnsRoot.has_spf
      : (dnsRes && txtInspectable ? /v=spf1/i.test(txtJoined) : null);
    const hasDmarc = typeof dnsRoot?.has_dmarc === 'boolean'
      ? dnsRoot.has_dmarc
      : (dnsRes && txtInspectable ? /v=dmarc1/i.test(txtJoined) : null);
    const nsCount = asArray(recordsObj?.NS ?? recordsObj?.ns ?? dnsRoot?.ns_records).length;

    const riskFlags: string[] = [];
    let exposure = 22;
    if (sslValid === false) {
      exposure += 45;
      riskFlags.push('External TLS/SSL certificate failed validity verification.');
    }
    if (sslDays !== null && sslDays <= 14) {
      exposure += 22;
      riskFlags.push(`TLS certificate expires in ${sslDays} days — imminent outage/trust risk.`);
    }
    if (hasSpf === false) {
      exposure += 12;
      riskFlags.push('Verified external DNS TXT records contain no SPF policy (email spoofing exposure).');
    }
    if (hasDmarc === false) {
      exposure += 10;
      riskFlags.push('Verified external DNS TXT records contain no DMARC policy.');
    }
    if (osvTotal >= 10) {
      exposure += 18;
      riskFlags.push(`${osvTotal} verified OSV/deps.dev advisories affect pinned component version(s) — patch immediately.`);
    } else if (osvTotal > 0) {
      exposure += 8;
      riskFlags.push(`${osvTotal} verified OSV/deps.dev advisory(s) affect pinned component version(s).`);
    }
    const boundedExposure = Math.max(0, Math.min(100, Math.round(exposure)));

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'LOW_EXTERNAL_EXPOSURE';
    if (!techRes && !sslRes && !dnsRes) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (sslValid === false || (sslDays !== null && sslDays <= 7)) {
      verdict = 'CRITICAL_TLS_OR_CVE_ACTION';
    } else if (boundedExposure >= 55) {
      verdict = 'ELEVATED_SUPPLYCHAIN_OR_TLS_RISK';
    } else if (boundedExposure >= 35) {
      verdict = 'MODERATE_HYGIENE_GAPS';
    } else if (sslValid === null && hasSpf === null && hasDmarc === null) {
      verdict = 'LIMITED_EVIDENCE';
    }

    const limitations: string[] = [];
    if (unavailable.length || unversionedPackages.length) {
      if (verdict === 'LOW_EXTERNAL_EXPOSURE') verdict = 'LIMITED_EVIDENCE';
      if (unavailable.length) limitations.push('Incomplete version checks. Reported findings cover completed requests only.');
    }
    if (osvTotal > 0 && (verdict === 'LOW_EXTERNAL_EXPOSURE' || verdict === 'LIMITED_EVIDENCE')) verdict = 'MODERATE_HYGIENE_GAPS';
    if (hasSpf === null || hasDmarc === null) {
      limitations.push('Email DNS TXT records (SPF/DMARC) were not retrieved or inspectable — treated as unknown rather than missing.');
    }
    if (unversionedPackages.length > 0) {
      limitations.push(`Unversioned package(s) (${unversionedPackages.join(', ')}) were not counted as confirmed CVEs; supply exact versions (e.g. pkg@x.y.z) for version-bound CVE matching.`);
    }
    if (packagesToCheck.length === 0) limitations.push('No npm packages inferred or supplied; pass versioned npm_packages (e.g. ["lodash@4.17.20"]) for CVE screening.');
    limitations.push('Passive external posture check only; confirmed CVE attribution requires pinned component versions.');

    const summary = truncateStr(
      `Cyber Posture (${cleanDomain}): ${verdict} (exposure ${boundedExposure}/100). Stack=${stackList.length} techs, SSL=${sslValid ?? 'n/a'} (${sslDays ?? '?'}d left), SPF=${hasSpf ?? 'n/a'}, OSV advisories=${knownCount ?? 'unknown'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      exposure_score_0_to_100: boundedExposure,
      summary,
      external_posture: {
        technologies_detected: stackList.length,
        key_stack_sample: stackList.slice(0, 8).map((s) => truncateStr(s, 40)),
        ssl_valid: sslValid,
        ssl_days_remaining: sslDays,
        ssl_issuer: sslIssuer ? truncateStr(sslIssuer, 60) : null,
        dns_has_spf: hasSpf,
        dns_has_dmarc: hasDmarc,
        dns_nameserver_count: nsCount,
      },
      supply_chain_advisories: {
        packages_requested: packagesToCheck,
        packages_checked: checked,
        packages_unavailable: unavailable,
        osv_advisories_found: knownCount,
        sample_advisory_ids: osvIds,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R48',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
