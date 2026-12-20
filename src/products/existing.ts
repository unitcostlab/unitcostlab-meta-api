import type { RoadmapScenario } from './define.js';

// Inputs are synthetic client snapshots. No live lookup, account identifier or
// public claim about an actual merchant is required to reproduce these checks.
const scenario = (id: string, title: string, summary: string, payload: Record<string, unknown>): RoadmapScenario =>
  ({ id, title, summary, payload });

const domain = { claimed_entity_name: 'Fieldnote Supply LLC', website_domain: 'fieldnote.com',
  contact_email: 'orders@fieldnote.com', include_live_checks: false };
const npm = { ecosystem: 'npm', name: 'demo-client', version: '2.3.0',
  provided_metadata: { latest_version: '2.3.0', license: 'MIT', last_published_date: '2026-08-03',
    maintainer_count: 4, deprecated: false, openssf_score: 7, known_vulns: [] } };
const oss = { include_live_lookup: false, packages: [npm] };
const tier = { name: 'Team', plan_id: 'T1', monthly_price_usd: 20, billing_unit: 'tiered_hybrid',
  included_usage_limit: 100, usage_metric_label: 'events' };
const role = { company_name: 'Flyover', claimed_title: 'Support Engineer', include_live_lookup: false };
const store = { business_name: 'Maple Harbor', target_date: '2026-12-25',
  official_hours: { fri: '09:00-17:00' }, map_hours: { fri: '09:00-17:00' } };
const monitor = { title: 'VX24 monitor', unit_name: 'count', unit_quantity: 1, shipping_cost: 0 };
const stock = { product_key: 'VX24-EU', condition: 'new', postal_code: '94102', purchasable: true };
const day1 = ['https://example.org/a', 'https://example.org/b', 'https://example.org/c'];
const holiday = (date: string, hours: string) => ({ date, hours });

export const existingScenarios: Record<number, RoadmapScenario[]> = {
  1: [scenario('B058', 'Check the entry date against published tariff milestones',
    'Review a shipment crossing a US entry rule change. Keep the HTS snapshot rate distinct from future rules.', {
      hts_code: '9504.40.0000', unit_fob_usd: 2.4, quantity: 500, shipping_mode: 'ocean_lcl', freight_usd: 310,
      etd_date: '2026-06-19', entry_date: '2026-07-09', include_cpsc_recalls: false,
    })],
  3: [scenario('B075', 'Screen active listings against a recalled model and lot',
    'Separate a matching lot from a replacement lot and unidentified listings. Verify the original notice before acting.', {
      product_description: 'Example bedside safety rail', brand: 'ExampleCo', model: 'RB-30',
      lot_code: 'A23', include_cpsc_recalls: false,
      recall_watch: { notice_ref: 'demo-001', listings: [
        { listing_id: 'A', brand: 'ExampleCo', model: 'RB-30', lot: 'A23', active: true },
        { listing_id: 'B', brand: 'ExampleCo', model: 'RB-30', lot: 'B23', active: true },
      ] },
    })],
  5: [scenario('B088', 'Check an FDA 510(k) claim against a device record',
    'Flag a borrowed clearance number when the label model conflicts with the supplied record. Keep FDA verification separate.', {
      product_type: 'Digital thermometer', product_model: 'FT-02', fda_510k_number: 'K000001',
      fda_product_code: 'FLL', include_live_fda_lookup: false,
      device_record: { number: 'K000001', product_code: 'FLL', models: ['FT-01'], status: 'CLEARED' },
    })],
  10: [
    scenario('B061', 'Replay a mail domain SPF lookup budget',
      'Count SPF terms including nested includes. Distinguish incomplete DNS snapshots, cycles and paths above ten lookups.', {
        ...domain, spf_snapshot: [
          { domain: 'fieldnote.com', record: 'v=spf1 include:mail.fieldnote.com mx -all' },
          { domain: 'mail.fieldnote.com', record: 'v=spf1 a ip4:192.0.2.1 -all' },
        ],
      }),
    scenario('B054', 'Review brand lookalikes after excluding authorized sites',
      'Compare observed domains with the verified store. A similar spelling warrants review, not a fraud finding.', {
        ...domain, brand_watch: { authorized: ['fieldnote.net'], observed: [
          { domain: 'fieldn0te.com' }, { domain: 'fieldnote.net', certificate_observed: true }, { domain: 'shop.fieldnote.com' },
        ] },
      }),
  ],
  11: [
    scenario('C05', 'Review a runtime after standard support ends',
      'Separate community support from confirmed extended coverage before rebuilding a release image.', {
        ...oss, release_checks: { as_of: '2026-05-10', runtimes: [
          { name: 'Example Runtime 4', eol: '2026-04-30' },
          { name: 'Example Runtime 4 LTS', eol: '2026-04-30', extended_through: '2027-04-30' },
        ] },
      }),
    scenario('B055', 'Screen a mixed npm and PyPI SBOM before release',
      'Route incomplete metadata to review and flag restricted licenses against a commercial build policy.', {
        ...oss, packages: [npm, { ecosystem: 'pypi', name: 'demo-parser', version: '1.2.0',
          provided_metadata: { checked_version: '1.2.0', license: 'AGPL-3.0-only' } }],
      }),
    scenario('B056', 'Review locked Rust crates in a mixed release',
      'Check exact Cargo.lock versions for yanks and distinguish missing advisory coverage from a clean snapshot.', {
        ...oss, release_checks: { as_of: '2026-12-03', cargo_locks: [
          { crate: 'example-codec', locked: '0.2.1', checked: '0.2.1', yanked: true, advisory_count: 0 },
          { crate: 'example-archive', locked: '1.0.0', checked: '1.1.0', yanked: false },
        ] },
      }),
    scenario('B072', 'Verify whether a package has moved or lost maintenance',
      'Distinguish a documented migration from an archived repository with no verified successor.', {
        ...oss, release_checks: { as_of: '2026-12-03', repositories: [
          { package_index: 0, official_link_verified: true, archived: true, verified_successor: 'example/client-v2' },
        ] },
      }),
    scenario('B085', 'Compare feature availability across two SDKs',
      'Use official release notes to assess a feature gap without comparing unrelated language version numbers.', {
        ...oss, release_checks: { as_of: '2026-12-03', sdk_feature: {
          feature: 'bulk_export', languages: [
            { name: 'JS', version: '2.3.0', supported: true, official_notes: true },
            { name: 'Python', version: '4.1.0', supported: false, official_notes: true },
          ],
        } },
      }),
    scenario('B011', 'Compare launch mentions with package downloads',
      'Use equal windows around a release and disregard renamed packages and mirrored download counts. Trends do not prove adoption.', {
        ...oss, release_checks: { as_of: '2026-12-03', attention: {
          package_index: 0, days_per_window: 14, same_package: true, includes_mirrors: false,
          before: { mentions: 5, downloads: 1200 }, after: { mentions: 32, downloads: 1260 },
        } },
      }),
  ],
  13: [scenario('B063', 'Reconcile a SaaS renewal against a graduated invoice',
    'Track a renamed plan, recompute the same usage at both rates and isolate offsetting errors on invoice lines.', {
      baseline: { plans: [{ ...tier, usage_overage_per_unit_usd: 0.08 }] },
      current: { plans: [{ ...tier, name: 'Growth', usage_tiers: [{ through: 200, unit_usd: 0.12 }, { through: null, unit_usd: 0.06 }] }] },
      workload_benchmark: { seats: 2, target_plan_name: 'Growth', monthly_usage: 250, usage_metric_label: 'events',
        invoice: { side: 'current', base_usd: 20, extra_seats_usd: 0, usage_usd: [13, 2] } },
    })],
  14: [
    scenario('C07', 'Match an official vacancy among identically named roles',
      'Use the exact requisition ID when two offices advertise the same role.', {
        ...role, claimed_job_id: 'R2', official_jobs_snapshot: [
          { job_id: 'R1', title: role.claimed_title, location: 'Boston' },
          { job_id: 'R2', title: role.claimed_title, location: 'Seattle' },
        ],
      }),
    scenario('B023', 'Check remote job state and time zone limits',
      'Compare a worldwide remote claim against the official US work states and required overlap.', {
        ...role, claimed_remote_scope: 'remote_worldwide', applicant_us_state: 'NY', official_jobs_snapshot: [
          { title: role.claimed_title, location: 'Remote, United States', description_text: 'Remote only in California or Oregon. Must work Pacific Time hours.' },
        ],
      }),
    scenario('B094', 'Compare ATS locations across a verified board migration',
      'Reconcile confirmed reposts by ID before counting new postings and office moves. Partial boards withhold net counts.', {
        ...role, claimed_job_id: 'N1', official_board_complete: true,
        previous_board: { same_employer_and_scope: true, complete: true,
          jobs: [{ job_id: 'O1', title: role.claimed_title, location: 'Boston' }], reissued: [{ previous_id: 'O1', current_id: 'N1' }] },
        official_jobs_snapshot: [{ job_id: 'N1', title: role.claimed_title, location: 'Seattle' },
          { job_id: 'N2', title: 'Customer Success Manager', location: 'Miami' }],
      }),
  ],
  15: [
    scenario('B015', 'Review a regional Shopify offer for the advertised variant',
      'Align the destination market and SKU before comparing prices on a sold-out variant.', {
        ad_headline: 'Blue scarf for $29', target_market: 'US', landing_market: 'US', target_sku: 'BLUE-1',
        landing_url: 'https://store.example.com/products/scarf?variant=2',
        claimed_offer: { price: 29, currency: 'USD', in_stock_claimed: true },
        landing_snapshot: { sku: 'BLUE-1', availability: 'out_of_stock', actual_price: 35, currency: 'USD' },
      }),
    scenario('B019', 'Locate an expired promo code in a video transcript',
      'Return exact timestamps for active and expired codes from the campaign ledger. No purchase is attempted.', {
        ad_platform: 'tiktok', ad_headline: 'Summer bag for $24', claimed_offer: { price: 24, currency: 'USD' },
        landing_snapshot: { actual_price: 24, currency: 'USD' }, as_of_date: '2026-07-10',
        spoken_promos: { mentions: [{ at_seconds: 7, code: 'JUNE' }, { at_seconds: 45, code: 'JULY' }],
          campaigns: [{ code: 'JUNE', from: '2026-06-01', through: '2026-06-30' }, { code: 'JULY', from: '2026-07-01', through: '2026-07-31' }] },
      }),
  ],
  16: [
    scenario('C14', 'Compare a twin pack in ounces against a metric import',
      'Apply declared exchange rates and shipping before ranking. Exclude missing freight and incompatible fluid measures.', {
        target_unit: '100g', fx_rates_to_target: { EUR: 1.1 }, items: [
          { title: 'Breakfast oats 2 x 8 oz', price: 6, shipping_cost: 4 },
          { title: 'Breakfast oats 500 g', price: 7, currency: 'EUR', shipping_cost: 0 },
          { title: 'Oat drink 16 fl oz', price: 2, shipping_cost: 0 },
          { title: 'Breakfast oats 500 g', price: 5, shipping_unknown: true },
        ],
      }),
    scenario('B076', 'Measure shrinkflation at an unchanged shelf price',
      'Compare two pack sizes for the same product and exclude a members-only price from the public unit-price change.', {
        target_unit: '100g', pack_history: { earlier: 'old', later: 'new', same_product: true }, items: [
          { id: 'old', title: 'Granola 500 g', price: 5 }, { id: 'new', title: 'Granola 450 g', price: 5 },
          { id: 'club', title: 'Granola 450 g', price: 4, member_only: true },
        ],
      }),
    scenario('B086', 'Deduplicate shopping search results by final seller',
      'Exclude repeated listings and used items before comparing delivered prices for the same model.', {
        checkout_filter: stock, items: [
          { ...monitor, merchant: 'West', price: 110, checkout: { ...stock, listing_ref: 'west-vx' } },
          { ...monitor, merchant: 'West', price: 110, checkout: { ...stock, listing_ref: 'west-vx' } },
          { ...monitor, merchant: 'East', price: 106, checkout: { ...stock, listing_ref: 'east-vx' } },
          { ...monitor, merchant: 'Trade', price: 75, checkout: { ...stock, condition: 'used', listing_ref: 'trade-vx' } },
        ],
      }),
    scenario('B100', 'Check a monitor price match within the order window',
      'Calculate a same-item gap and check the supplied store policy. A lower price alone does not confirm refund eligibility.', {
        checkout_filter: stock, price_match: { purchased_id: 'paid', competitor_id: 'offer', purchased_on: '2026-12-01',
          checked_on: '2026-12-10', policy: { window_days: 14, allowed_sellers: ['East'] } },
        items: [{ ...monitor, id: 'paid', merchant: 'West', price: 120, checkout: { ...stock, listing_ref: 'west-vx' } },
          { ...monitor, id: 'offer', merchant: 'East', price: 105, checkout: { ...stock, listing_ref: 'east-vx' } }],
      }),
    scenario('B004', 'Filter exact GTIN offers by delivery ZIP and availability',
      'Reject an unavailable variant and a cheaper offer for another postal code before ranking the live checkout snapshots.', {
        checkout_filter: { ...stock, product_key: '00012345600012' }, items: [
          { ...monitor, merchant: 'West', price: 120, checkout: { ...stock, product_key: '00012345600012', listing_ref: 'west' } },
          { ...monitor, merchant: 'East', price: 115, checkout: { ...stock, product_key: '00012345600012', listing_ref: 'east' } },
          { ...monitor, merchant: 'South', price: 85, checkout: { ...stock, product_key: '00012345600012', postal_code: '33101', listing_ref: 'south' } },
          { ...monitor, merchant: 'North', price: 80, checkout: { ...stock, product_key: '00012345600012', purchasable: false, listing_ref: 'north' } },
        ],
      }),
  ],
  17: [scenario('B064', 'Locate stale numeric claims in a knowledge base',
    'Distinguish an actual price change from formatting and an upstream timeout. Return the affected sentence locator.', {
      include_live_fetch: false, citations: [
        { sentence_ref: 'guide/p4/s1', url: 'https://example.org/rates', expected_quote: 'Team costs $19.', current_text: 'Team costs $29.', expected_figures: [{ value: '$19', context: 'Team' }] },
        { sentence_ref: 'guide/p4/s2', url: 'https://example.org/fees', expected_quote: 'Fee is 10%.', current_text: 'Fee  is 10 %.' },
        { sentence_ref: 'guide/p4/s3', url: 'https://example.org/status', expected_quote: 'Office open', current_http_status: 504 },
      ],
    })],
  18: [
    scenario('B068', 'Generate branch-level map hours review tickets',
      'Compare storefront and directory windows per location, keeping an overnight venue separate from a closed shop.', {
        ...store, target_date: '2026-12-18', branches: [
          { branch_id: 'west', official_hours: { fri: '09:00-17:00' }, map_hours: { fri: 'closed' } },
          { branch_id: 'east', official_hours: { thu: '22:00-02:00', fri: 'closed' }, map_hours: { fri: '00:00-02:00' } },
        ],
      }),
    scenario('C08', 'Check two branch announcements for a public holiday',
      'Compare a dated closure and a confirmed opening against the map. A holiday alone cannot establish closure.', {
        ...store, holiday_override_status: 'confirmed_closed', branches: [
          { branch_id: 'NY', official_hours: store.official_hours, map_hours: store.map_hours, notices: [holiday(store.target_date, 'closed')] },
          { branch_id: 'CA', official_hours: store.official_hours, map_hours: store.map_hours, notices: [holiday(store.target_date, '09:00-17:00')] },
        ],
      }),
    scenario('B030', 'Separate this year’s holiday exception from last year’s',
      'Match the target branch and exact calendar date before overriding a weekly schedule.', {
        ...store, official_special_hours: '10:00-13:00', branches: [
          { branch_id: 'port', official_hours: store.official_hours, map_hours: store.map_hours,
            notices: [holiday('2025-12-25', 'closed'), holiday(store.target_date, '10:00-13:00')] },
        ],
      }),
    scenario('B108', 'Check a cross-year warehouse cutoff in local time',
      'Compare an offset-aware ready time with the contracted Tokyo cutoff during the New Year holiday.', {
        ...store, country_code: 'JP', target_date: '2027-01-01', time_zone: 'Asia/Tokyo',
        known_holidays: [{ date: '2027-01-01', name: 'New Year' }],
        dispatch: { ready_at: '2026-12-31T23:30:00Z', cutoff_local: '08:00', carrier_status: 'RUNNING' },
      }),
    scenario('B103', 'Check NWS warnings against the dispatch window',
      'Report overlapping warehouse alerts separately from confirmed carrier suspensions.', {
        ...store, time_zone: 'America/Chicago', dispatch: {
          ready_at: '2026-12-25T14:30:00Z', cutoff_local: '13:00', carrier_status: 'RUNNING',
          nws_alerts: [{ event: 'Winter Storm Warning', effective: '2026-12-25T17:00:00Z', ends: '2026-12-26T09:00:00Z', covers_warehouse: true }],
        },
      }),
  ],
  19: [scenario('C09', 'Retest a keyword cluster against another day',
    'Hold an apparent page merge when a second organic sample from the same market shows different intent.', {
      min_urls_per_query: 3, queries: [
        { keyword: 'folding table', urls: day1, comparison_urls: day1 },
        { keyword: 'compact table', urls: day1, comparison_urls: ['https://example.org/d', 'https://example.org/e', 'https://example.org/f'] },
      ],
    })],
  20: [
    scenario('C11', 'Avoid counting paginated results as independent platforms',
      'Merge repeated platform IDs and count only independent sources.', {
        topics: [{ label: 'Grinder', aliases: ['grinder'] }], items: [
          { platform: 'reddit', id: 'r1', title: 'Espresso grinder calibration' },
          { platform: 'reddit.com', id: 'r1', title: 'Espresso grinder settings' },
          { platform: 'youtube', id: 'y1', title: 'Test your espresso grinder' },
        ],
      }),
    scenario('B066', 'Exclude a renamed short-video repost',
      'Carry the same origin ID across differently titled clips while retaining independent videos on the same topic.', {
        topics: [{ label: 'Noise', aliases: ['noise'] }], items: [
          { platform: 'youtube', origin_id: 'clip1', title: 'Measuring fan noise' },
          { platform: 'tiktok', origin_id: 'clip1', title: 'Is this fan noise acceptable?' },
          { platform: 'reels', title: 'My desk fan noise test' },
        ],
      }),
    scenario('B078', 'Compare independent Chinese-language discussions',
      'Use four platform snapshots, deduplicate reposts and separate known author counts from unknown authors.', {
        topics: [{ label: '卡套磨损', aliases: ['卡套磨损', '卡套刮花'] }], items: [
          { platform: 'xiaohongshu', title: '透明卡套磨损实测', author_key: 'A' },
          { platform: 'bilibili', title: '收藏卡套刮花测试', author_key: 'B' },
          { platform: 'zhihu', title: '卡套磨损怎么办？' },
          { platform: 'wechat', title: '如何避免卡套刮花', author_key: 'A' },
        ],
      }),
  ],
};
