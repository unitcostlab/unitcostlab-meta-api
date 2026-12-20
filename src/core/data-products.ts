import { isAbsolute } from 'node:path';

// Only #26 can use this optional paid feed. Recipes have their own cost policy.
export type PaidSource = 'ios';
export const pageUsd = 0.00015;
export function sourcePolicy(env: NodeJS.ProcessEnv) {
  const gateway = env.INTEL_MONID_GATEWAY_PATH?.trim();
  const key = env.INTEL_MONID_API_KEY?.trim();
  const allow = new Set(env.INTEL_MONID_SOURCES?.split(',').map(x => x.trim().toLowerCase()));
  const daily = Number(env.INTEL_MONID_DAILY_USD);
  const configured = Boolean(gateway && isAbsolute(gateway) && key);
  const paid = configured && Number.isFinite(daily) && daily >= pageUsd;
  return { ios: paid && allow.has('ios') };
}

export const enabledSources = sourcePolicy(process.env);
export const dataCollection = '/mcp/pack/data';

// Minimal starting point and source limitations are shown alongside the
// existing REST/MCP names. Only use sources reachable by that deployment.
export function dataOffers(flags = enabledSources) {
  const entries: Array<[string, string, string, string]> = [
    ['#4', 'Supplier name', 'Sanctions and trade-control references', 'Trade counts require a separate opt-in and configured gateway.'],
    ['#5', 'Product type and FDA submission number or laboratory ID', 'FDA records and laboratory directories', 'Check identifier type and product scope.'],
    ['#14', 'Company and job title with an ATS board token or employer careers URL', 'Employer job boards', 'A missing match does not prove a vacancy closed.'],
    ['#23', 'DOI and live=true', 'Crossref, Europe PMC and eligible OpenAlex records', 'Check version relations and database coverage.'],
    ['#25', 'Payee name, LEI or EU VAT number, and live=true', 'GLEIF and VIES', 'UK registration still requires a snapshot.'],
    ['#26', 'Apple app ID and live_ios_reviews', flags.ios ? 'Apple Lookup and Apple or Monid reviews' : 'Apple Lookup and storefront review feed', 'One recent page per storefront, not the entire population.'],
    ['#38', 'US coordinates, time zone, event window and live_nws=true', 'US National Weather Service', 'Only active alerts for the requested point.'],
    ['#1', 'CN/HK origin, unit FOB, quantity and tariff code or product description', 'Versioned US tariff schedules', 'Classification and transaction terms affect the result.'],
    ['#3', 'Product description, ideally with brand or code', 'Product safety and recall records', 'Review potential matches against the exact lot.'],
    ['#10', 'Business name and domain', 'DNS, RDAP and public website evidence', 'A name match alone does not establish ownership.'],
    ['#11', 'Package ecosystem, name and version', 'Registry and OSV records', 'Only supported ecosystems and releases.'],
    ['#12', 'Public Shopify store_domain', 'Public product catalog', 'Replace the example with an authorized store. Comparing periods requires a baseline.'],
    ['#13', 'Public current.pricing_url', 'Public pricing page', 'Price changes require an earlier snapshot.'],
    ['#17', 'Public citation URLs', 'Source pages and optional DOI records', 'Access restrictions can leave the result unresolved.'],
    ['#18', 'Business name, target date and official hours URL', 'Published business hours', 'Check exceptions on holidays.'],
    ['#32', 'Public domain and live=true', 'Robots, sitemap and site metadata', 'Technical access does not establish indexing.'],
  ];
  return new Map(entries.map(([id, input, source, coverage]) => [id, { input, source, coverage }]));
}

export const offers = dataOffers();

// Directory examples exercise the data path. Legacy inputExample values are
// offline, reproducible scenarios for billing previews and contract tests.
export function dataExample(id: string, now = Date.now()): Record<string, unknown> {
  const tomorrow = () => new Date(now + 86_400_000).toISOString().slice(0, 10);
  switch (id) {
    case '#1': return { hts_code: '9504.40.0000', origin_country: 'CN', unit_fob_usd: 2, quantity: 100 };
    case '#3': return { product_description: 'wooden toy train', include_cpsc_recalls: true };
    case '#4': return { supplier_name: 'Example Trading Co Ltd' };
    case '#5': return { product_type: 'medical device', fda_510k_number: 'K193632', include_live_fda_lookup: true };
    case '#10': return { claimed_entity_name: 'Stripe', website_domain: 'stripe.com', include_live_checks: true };
    case '#11': return { packages: [{ ecosystem: 'npm', name: 'zod', version: '3.24.2' }], include_live_lookup: true };
    case '#12': return { store_domain: 'shop.example.org', limit: 5, include_compact_snapshot: true };
    case '#13': return { current: { pricing_url: 'https://www.notion.com/pricing' }, include_compact_snapshot: true };
    case '#14': return { company_name: 'Stripe', claimed_title: 'Software Engineer', ats_provider: 'greenhouse', ats_board_token: 'stripe' };
    case '#17': return { citations: [{ url: 'https://www.w3.org/TR/WCAG22/' }] };
    case '#18': return { business_name: 'The Met', target_date: tomorrow(), official_url: 'https://www.metmuseum.org/plan-your-visit' };
    case '#23': return { works: [{ doi: '10.1038/nature12373' }], live: true };
    case '#25': return { payee_name: 'Bloomberg Finance L.P.', lei: '5493001KJTIIGC8Y1R12', live: true };
    case '#26': return { app_id: '310633997', live_ios_reviews: ['GB'] };
    case '#32': return { domain: 'example.org', live: true };
    case '#38': return { venue: [-97.75, 30.25], country: 'US', time_zone: 'America/Chicago',
      starts: tomorrow() + 'T18:00:00Z', ends: tomorrow() + 'T20:00:00Z', live_nws: true };
    default: throw Error('No data request example for ' + id);
  }
}
