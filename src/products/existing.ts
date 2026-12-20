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
const seatPlan = { name: 'Team', billing_unit: 'per_seat', monthly_price_usd: 20 };
const role = { company_name: 'Flyover', claimed_title: 'Support Engineer', include_live_lookup: false };
const store = { business_name: 'Maple Harbor', target_date: '2026-12-25',
  official_hours: { fri: '09:00-17:00' }, map_hours: { fri: '09:00-17:00' } };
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
    }),
    scenario('OP-A10', 'Renewal seat reduction limit',
      'Check the reduction limit, reusable inventory and assignments for review.', {
        baseline: { plans: [seatPlan] }, current: { plans: [{ ...seatPlan, monthly_price_usd: 22 }] },
        seat_review: {
          purchased: 100,
          minimum: 95,
          as_of: '2026-12-01T00:00:00Z',
          notify_by: '2026-12-10T00:00:00Z',
          candidates: [
            { id: 'old', employee: 'left', activity: 'inactive', exempt: false, owner_release: false },
            { id: 'annual', employee: 'current', activity: 'inactive', exempt: true, owner_release: false },
          ],
        },
      }),
  ],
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
};
