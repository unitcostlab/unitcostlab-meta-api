import type { MatrixScenarioPreset } from '../core/catalog.js';

export const verticalPresets: Record<number, MatrixScenarioPreset[]> = {
  29: [
    {
      taskSlug: 'isolate-release-candidate-regressions',
      title: 'Isolate new regressions before widening a release candidate pilot',
      searchIntentQuery: 'semver release candidate regression versus existing production issue',
      summary: 'Separate a worker import failure unique to the candidate from a timeout already present in production.',
      payload: {
        package: 'example-job-runner', from: '3.8.2', target: '4.0.0-rc.2',
        registry: ['3.8.2', '4.0.0-rc.2'], documented_signatures: ['queue timeout'],
        reports: [
          { source: 'production-replay', signature: 'queue timeout', affected: '>=3.8.0 <4.0.0-rc.3', state: 'open', reproduced: true },
          { source: 'pilot-build', signature: 'worker import failed', affected: '4.0.0-rc.2', state: 'open', reproduced: true },
        ],
      },
    },
  ],
  30: [
    {
      taskSlug: 'triage-missing-place-ids-in-branch-imports',
      title: 'Hold unidentified branches during a directory import',
      searchIntentQuery: 'place import missing ID same batch duplicate across directory sources',
      summary: 'Keep a new directory ID even when another source uses the same value. Set aside missing IDs and count only the repeated row toward savings.',
      payload: {
        baseline: [{ source: 'map', place_id: 'k12', title: 'Harbor kiosk' }],
        incoming: [
          { source: 'mall', place_id: 'k12', title: 'Plaza kiosk' },
          { source: 'mall', title: 'Plaza annex' },
          { source: 'mall', place_id: 'k12', title: 'Plaza kiosk' },
        ],
        detail_cost_usd: 0.018,
      },
    },
  ],
  31: [
    {
      taskSlug: 'request-missing-bill-of-lading-quote',
      title: 'Request a shipment data quote before approving the budget',
      searchIntentQuery: 'plush toy HTS shortlist bill of lading data missing vendor rate',
      summary: 'Use local HTS candidates to narrow a plush toy search. Leave both cost estimates open until the vendor supplies a rate.',
      payload: {
        description: 'Plush toys for ages 6 to 9', broad_total: 180, narrow_total: 14, budget_usd: 35,
      },
    },
    {
      taskSlug: 'reopen-empty-shipment-search-within-row-budget',
      title: 'Reopen a shipment search after the filter removes every row',
      searchIntentQuery: 'zero bill of lading results broaden search per record cost ceiling',
      summary: 'Check whether the unfiltered charger records fit a per-row budget when the narrow query returns no leads.',
      payload: {
        description: '30W USB-C wall charger', broad_total: 45, narrow_total: 0, budget_usd: 5,
        fee: { unit_usd: 0.07, rows_per_unit: 1 },
      },
    },
  ],
  32: [
    {
      taskSlug: 'retry-truncated-robots-before-policy-changes',
      title: 'Retry an incomplete robots file before changing crawler rules',
      searchIntentQuery: 'truncated robots.txt AI search crawler disallow unknown root access',
      summary: 'A partial file ends with a wildcard block. Collect the complete rules before deciding whether either bot needs an exception.',
      payload: {
        domain: 'docs.example.com', live: false, bots: ['OAI-SearchBot', 'GPTBot'],
        snapshot: {
          dns_public: true, rdap: 'OK',
          robots: { status: 200, body: 'User-agent: *\nDisallow: /\n', truncated: true },
          llms: { status: 200, body: '# Documentation\n## Guides' },
          home: { status: 200, body: '<script type="application/ld+json">{"@type":"WebSite"}</script>' },
          sitemap: { status: 200, body: '<urlset></urlset>' },
        },
      },
    },
    {
      taskSlug: 'check-storefront-migration-sitemap-and-json-ld',
      title: 'Check sitemap redirects and lost structured data after a store move',
      searchIntentQuery: 'store migration JSON-LD missing type sitemap redirect crawler audit',
      summary: 'Inspect the redirected sitemap and a homepage template missing its schema type while the search crawler has no observed root block.',
      payload: {
        domain: 'shop.example.com', live: false, bots: ['OAI-SearchBot'],
        snapshot: {
          dns_public: true, rdap: 'OK',
          robots: { status: 200, body: 'User-agent: *\nAllow: /\nDisallow: /cart/' },
          llms: { status: 200, body: '# Store\n## Collections' },
          home: { status: 200, body: '<script type="application/ld+json">{"name":"Example Store"}</script>' },
          sitemap: { status: 301, body: '' },
        },
      },
    },
  ],
  33: [
    {
      taskSlug: 'withhold-psa-nine-bid-on-mixed-card-sales',
      title: 'Hold a PSA 9 bid when mixed editions inflate the sales sample',
      searchIntentQuery: 'PSA 9 card bid insufficient matching sales language grade card number',
      summary: 'Remove the foreign edition, the higher grade and the wrong card number before deciding whether an English PSA 9 has enough sales to quote.',
      payload: {
        analysis: {
          type: 'card', tcgdex_card_id: 'demo-047', name: 'Moonfin', local_id: '047', language: 'EN', target_grade: 'PSA 9',
          usd_cny: 7.2, selling_fee_pct: 12, return_loss_pct: 2, shipping_cost_usd: 4, safety_haircut_pct: 10,
          sold_comps: [
            { item_id: 's1', title: 'Moonfin 047/120 PSA 9', price_usd: 75 },
            { item_id: 's2', title: 'Moonfin 047/120 PSA 9', price_usd: 78 },
            { item_id: 's3', title: 'Moonfin 047/120 PSA 9', price_usd: 82 },
            { item_id: 's4', title: 'Moonfin 047/120 PSA 9', price_usd: 80 },
            { item_id: 's5', title: 'Moonfin 047/120 PSA 9 Japanese', price_usd: 125 },
            { item_id: 's6', title: 'Moonfin 047/120 PSA 10', price_usd: 175 },
            { item_id: 's7', title: 'Moonfin 074/120 PSA 9', price_usd: 140 },
          ],
          ask_comps: [
            { title: 'Moonfin 047/120 PSA 9', price_usd: 89 },
            { title: 'Moonfin 047/120 PSA 9', price_usd: 95 },
            { title: 'Moonfin 047/120 PSA 9', price_usd: 99 },
          ],
        },
      },
    },
    {
      taskSlug: 'check-blind-box-case-recovery-after-chase-sale',
      title: 'Decide whether to hold common figures after selling the chase',
      searchIntentQuery: 'blind box chase sale covers case cost remaining figures break even',
      summary: 'Check whether one confirmed rare figure sale covers the case after fees, returns and shipping, with no assumed revenue from the eleven common figures.',
      payload: {
        analysis: {
          type: 'box', box_cost_usd: 132, confirmed_sales_usd: [165], unsold_count: 11,
          selling_fee_pct: 12, return_loss_pct: 2, shipping_cost_usd: 5,
        },
      },
    },
  ],
  34: [
    {
      taskSlug: 'check-licensed-restock-before-reordering-plush',
      title: 'Check a scheduled plush restock before ordering another run',
      searchIntentQuery: 'licensed plush stockout confirmed restock local demand reorder decision',
      summary: 'Compare two local requests with the licensee’s replenishment date before treating a temporary sellout as unmet demand.',
      payload: {
        product: 'Orbit mascot plush', target_market: 'US', requirement: 'Orbit plush',
        title: 'Orbit plush', detail: 'Licensed 18 cm mascot',
        evidence: [
          { id: 'req-1', author: 'buyer-A', source: 'waitlist', market: 'US', kind: 'request', quote: 'Please bring back the Orbit plush.' },
          { id: 'req-2', author: 'buyer-B', source: 'store-poll', market: 'US', kind: 'request', quote: 'When can I order the Orbit plush?' },
        ],
        release: {
          airing: '2026-08-01', official_launch: '2026-08-08', as_of: '2026-08-19',
          licensed_market: true, stock: 'out', restock: '2026-08-22',
        },
      },
    },
  ],
  35: [
    {
      taskSlug: 'verify-fleet-repair-receipt-before-return-to-service',
      title: 'Verify a repair receipt before returning a fleet vehicle to service',
      searchIntentQuery: 'park outside recall repair receipt VIN verification fleet release',
      summary: 'Retain the fire risk warning for VIN review even with a receipt. Exclude the stop-driving campaign for a different model year.',
      payload: {
        vehicle: { make: 'Example', model: 'Cargo', year: 2025 }, as_of: '2026-10-12',
        nhtsa_campaigns: [
          {
            vehicle: { make: 'Example', model: 'Cargo', year: 2025 }, campaign_id: 'demo-battery',
            component: 'battery', date: '2026-09-02', park_it: false, park_outside: true, repair_receipt: 'service-demo-17',
          },
          {
            vehicle: { make: 'Example', model: 'Cargo', year: 2024 }, campaign_id: 'demo-steering',
            component: 'steering', date: '2026-08-07', park_it: true, park_outside: false,
          },
        ],
      },
    },
  ],
  36: [
    {
      taskSlug: 'correct-sesame-free-claim-on-another-lot',
      title: 'Correct a sesame-free claim even when the notice lists another lot',
      searchIntentQuery: 'sesame free claim contradicts label same GTIN different recall lot',
      summary: 'Route the allergen contradiction to the catalog editor and keep the other lot distinct in the notice review.',
      payload: {
        barcode: '0200000000103', lot: 'B14', label_revision: 'recipe-3',
        allergens: ['en:sesame', 'en:milk'], listing: 'Sesame-free crackers. Contains milk.',
        openfda: [{ recall_number: 'DEMO-FOOD-7', barcodes: ['00200000000103'], lots: ['B12'], status: 'Ongoing' }],
      },
    },
    {
      taskSlug: 'hold-food-recall-review-when-feed-is-missing',
      title: 'Keep the recall check open when the notice feed is missing',
      searchIntentQuery: 'food listing allergen match openFDA recall coverage unavailable',
      summary: 'The listing names soy and egg. Request the missing notices before making a lot decision even when the label check finds no gaps.',
      payload: {
        barcode: '0200000000202', lot: 'N08', label_revision: 'noodles-v2',
        allergens: ['en:soybeans', 'en:eggs'], listing: 'Noodles with egg and soy.', openfda: null,
      },
    },
  ],
  37: [
    {
      taskSlug: 'review-duplicate-track-ids-after-redelivery',
      title: 'Investigate duplicate track IDs after a recording is redelivered',
      searchIntentQuery: 'same ISRC two track IDs same artist streaming catalog duplicate',
      summary: 'Flag both platform IDs for reconciliation even though the recording code, artist, title and version agree.',
      payload: {
        release: { isrc: 'USDEM2600011', title: 'Paper Tide', version: 'Studio', artists: [{ platform: 'Stream A', artist_id: 'A7' }] },
        listings: [
          { platform: 'Stream A', track_id: 'original', title: 'Paper Tide', version: 'Studio', artist_id: 'A7', isrc: 'USDEM2600011' },
          { platform: 'Stream A', track_id: 'redelivery', title: 'Paper Tide', version: 'Studio', artist_id: 'A7', isrc: 'USDEM2600011' },
        ],
      },
    },
    {
      taskSlug: 'verify-radio-edit-delivery-beyond-title-matches',
      title: 'Confirm radio edit delivery separately from the album track',
      searchIntentQuery: 'radio edit missing ISRC same song title album version delivery audit',
      summary: 'Keep delivery unconfirmed where the album track has its own ISRC and the apparent radio edit has only a title match.',
      payload: {
        release: {
          isrc: 'GBDEM2600021', title: 'Late Tram', version: 'Radio Edit',
          artists: [{ platform: 'Stream A', artist_id: 'A2' }, { platform: 'Stream B', artist_id: 'B8' }],
        },
        listings: [
          { platform: 'Stream A', track_id: 'edit-a', title: 'Late Tram', version: 'Radio Edit', artist_id: 'A2', isrc: 'GBDEM2600021' },
          { platform: 'Stream B', track_id: 'album-b', title: 'Late Tram', version: 'Album', artist_id: 'B8', isrc: 'GBDEM2600020' },
          { platform: 'Stream B', track_id: 'edit-b', title: 'Late Tram', version: 'Radio Edit', artist_id: 'B8' },
        ],
      },
    },
  ],
  38: [
    {
      taskSlug: 'check-heat-advisory-by-venue-zone',
      title: 'Review a heat advisory using the venue zone code',
      searchIntentQuery: 'outdoor market NWS heat advisory UGC zone match without polygon',
      summary: 'Route the active zone advisory to the market organizer. Exclude a severe warning that expires exactly as the market opens.',
      payload: {
        country: 'US', venue: [-97.74, 30.27], time_zone: 'America/Chicago', ugc: ['TXZ192'],
        starts: '2026-07-11T10:00:00-05:00', ends: '2026-07-11T15:00:00-05:00', observed_at: '2026-07-11T09:50:00-05:00',
        nws_alerts: [
          {
            id: 'heat', event: 'Heat Advisory', severity: 'Moderate', ugc: ['TXZ192', 'TXZ173'], geometry: null,
            onset: '2026-07-11T16:00:00Z', expires: '2026-07-11T23:00:00Z',
          },
          {
            id: 'wind', event: 'High Wind Warning', severity: 'Severe', ugc: ['TXZ192'], geometry: null,
            onset: '2026-07-11T12:00:00Z', expires: '2026-07-11T15:00:00Z',
          },
        ],
      },
    },
    {
      taskSlug: 'resolve-missing-venue-zone-before-race-start',
      title: 'Resolve missing venue coverage before starting a race',
      searchIntentQuery: 'race weather warning missing venue zone no polygon unknown overlap',
      summary: 'Obtain the zone for the start line when a storm warning overlaps the race time but has no polygon for a point check.',
      payload: {
        country: 'US', venue: [-104.99, 39.74], time_zone: 'America/Denver', ugc: [],
        starts: '2026-05-16T08:00:00-06:00', ends: '2026-05-16T11:00:00-06:00', observed_at: '2026-05-16T07:45:00-06:00',
        nws_alerts: [{
          id: 'storm', event: 'Severe Thunderstorm Warning', severity: 'Severe', ugc: ['COC031'], geometry: null,
          onset: '2026-05-16T13:40:00Z', expires: '2026-05-16T14:30:00Z',
        }],
      },
    },
  ],
};
