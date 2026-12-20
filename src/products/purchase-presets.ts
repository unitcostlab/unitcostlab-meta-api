import type { MatrixScenarioPreset } from '../core/catalog.js';

// Synthetic snapshots only. Task slugs identify the buyer's decision independently
// of the source roadmap IDs and the channel that publishes the example.
const leak = {
  source: 'return', sku: 'travel-flask', listing_version: 'v1', verified_order: true, issue: 'leak',
};
const soup = { item_id: 'winter-soup', channel: 'pickup', currency: 'USD', portion: 'cup' };
const filter = { variant: 'filter-flat-seat', pack: 2, postcode: '60601', currency: 'USD', status: 'deliverable' };

export const purchasePresets: Record<number, MatrixScenarioPreset[]> = {
  21: [
    {
      taskSlug: 'licensed-deck-display-sample-margin',
      title: 'Set a purchase ceiling after reserving display decks',
      searchIntentQuery: 'wholesale card deck margin calculator with royalties and display samples',
      summary: 'Reserve 20 of 100 licensed decks for store displays. Check whether selling the other 80 covers the order and earns the target margin.',
      payload: {
        sku: 'licensed-deck', source: '1688', channel: 'direct', market: 'CA', shipping_mode: 'air_freight',
        quote_currency: 'CNY', usd_per_quote_currency: 0.14, settlement_currency: 'CAD', usd_per_settlement_currency: 0.75,
        sale_price: 20, platform_pct: 5, creator_pct: 0, royalty_pct: 10, returns_allowance_pct: 4, ads_pct: 1,
        fulfillment_usd: 2.25, target_margin_pct: 25,
        tiers: [{ sku: 'licensed-deck', moq: 100, sellable_units: 80, unit_quote: 30,
          origin_to_port_usd: 20, first_leg_usd: 65, other_landed_usd: 35 }],
      },
    },
    {
      taskSlug: 'refill-pack-standalone-fulfillment-loss',
      title: 'Decide whether to ship refills on their own',
      searchIntentQuery: 'can small refill packs cover single order fulfillment before product cost',
      summary: 'Check whether handling a single refill already consumes the proceeds after fees and returns. Use the result to decide whether to test a bundle.',
      payload: {
        sku: 'index-tabs-refill', source: '1688', channel: 'direct', market: 'AU', shipping_mode: 'express_air',
        quote_currency: 'CNY', usd_per_quote_currency: 0.14, settlement_currency: 'AUD', usd_per_settlement_currency: 0.65,
        sale_price: 4, platform_pct: 10, creator_pct: 0, royalty_pct: 0, returns_allowance_pct: 5, ads_pct: 0,
        fulfillment_usd: 2.4, target_margin_pct: 15,
        tiers: [{ sku: 'index-tabs-refill', moq: 200, sellable_units: 200, unit_quote: 1.5,
          origin_to_port_usd: 5, first_leg_usd: 20, other_landed_usd: 12 }],
      },
    },
  ],
  22: [
    {
      taskSlug: 'pack-count-returns-across-listing-revisions',
      title: 'Route two-piece returns by the pack size promised at sale',
      searchIntentQuery: 'which short shipment complaints require batch inspection after a pack size change',
      summary: 'Two buyers expected four inserts and received two. Use the listing each saw to separate a short shipment from a pack description that needs clarification.',
      payload: {
        listings: [
          { sku: 'binder-inserts', version: 'spring', claims: [{ issue: 'quantity', value: '4 inserts' }] },
          { sku: 'binder-inserts', version: 'summer', claims: [{ issue: 'quantity', value: '2 inserts' }] },
        ],
        reports: [
          { id: 'short-pack', source: 'return', sku: 'binder-inserts', batch: 'spring-run', listing_version: 'spring',
            verified_order: true, issue: 'quantity', expected: '4 inserts', observed: '2 inserts', reason: 'Two inserts missing from the four-pack.' },
          { id: 'repeat-order', source: 'buyer', sku: 'binder-inserts', batch: 'summer-run', listing_version: 'summer',
            verified_order: true, issue: 'quantity', expected: '4 inserts', observed: '2 inserts', reason: 'Expected the same pack size as last season.' },
        ],
      },
    },
    {
      taskSlug: 'flask-leak-reports-across-separate-lots',
      title: 'Check whether flask leaks recur within a single lot',
      searchIntentQuery: 'how to count leak reports by manufacturing lot without counting return tags',
      summary: 'Keep two production runs separate and exclude a reason tag with no supporting observation before sending a lot for inspection.',
      payload: {
        listings: [{ sku: 'travel-flask', version: 'v1', claims: [{ issue: 'material', value: 'steel' }] }],
        reports: [
          { ...leak, id: 'cap', batch: 'run-a', reason: 'Water at the cap after inversion.', observed: 'Wet cap' },
          { ...leak, id: 'tag', batch: 'run-a', reason: 'Leak category only.', tag_only: true },
          { ...leak, id: 'seam', batch: 'run-b', reason: 'Water below the seam.', observed: 'Wet seam' },
        ],
      },
    },
  ],
  23: [
    {
      taskSlug: 'journal-corrections-and-editorial-concerns',
      title: 'Separate figure corrections from editorial concerns',
      searchIntentQuery: 'prioritize expressions of concern over routine DOI correction notices',
      summary: 'Send one figure back for an update check and flag the paper with an expression of concern for editorial review even when it also has a correction.',
      payload: {
        live: false, works: [{ doi: '10.1234/demo-figure' }, { doi: '10.1234/demo-analysis' }],
        registry_records: [
          { doi: '10.1234/demo-figure', source: 'crossref', signal: 'CORRECTION_OR_UPDATE' },
          { doi: '10.1234/demo-analysis', source: 'crossref', signal: 'CORRECTION_OR_UPDATE' },
          { doi: '10.1234/demo-analysis', source: 'pubmed', signal: 'EXPRESSION_OF_CONCERN' },
        ],
      },
    },
    {
      taskSlug: 'bibliography-missing-registry-retry-list',
      title: 'Build a retry list for unverified references',
      searchIntentQuery: 'deduplicate bibliography DOIs and find missing registry evidence after an outage',
      summary: 'Collapse repeated DOI spellings. Queue the reference with only an outage and a missing record for another check, keeping an unflagged reference separate.',
      payload: {
        live: false,
        works: [{ doi: 'doi:10.1234/Demo-Survey' }, { doi: '10.1234/demo-survey' }, { doi: '10.1234/demo-index' }],
        registry_records: [
          { doi: '10.1234/demo-survey', source: 'openalex', signal: 'UNAVAILABLE' },
          { doi: '10.1234/demo-survey', source: 'crossref', signal: 'NOT_FOUND' },
          { doi: '10.1234/demo-index', source: 'crossref', signal: 'NO_FLAG' },
        ],
      },
    },
  ],
  24: [
    {
      taskSlug: 'laundry-chain-review-branch-identity-check',
      title: 'Check branch identity before escalating a chain complaint',
      searchIntentQuery: 'should repeated dryer complaints trigger a chain alert with a mismatched place ID',
      summary: 'Two laundries report cold dryers. Check which branches warrant a visit while a third review feed still points to the old location.',
      payload: {
        brand: 'Example Wash', format: 'self-service laundry', as_of: '2026-10-31T00:00:00Z',
        window_days: 30, min_reviews: 5, drop_threshold: 0.7,
        branches: [
          { place_id: 'hill', source_place_id: 'hill', ratings: [1, 2, 1, 4, 3] },
          { place_id: 'lake', source_place_id: 'lake', ratings: [2, 3, 2, 1, 5] },
          { place_id: 'park', source_place_id: 'old-park', ratings: [4, 5, 4, 5, 5] },
        ].map(({ place_id, source_place_id, ratings }) => ({
          place_id, source_place_id, lifetime_rating: 4.5, lifetime_review_count: 240, menu: [],
          reviews: ratings.map((rating, i) => ({
            review_id: source_place_id + '-' + i, rating, published_at: '2026-10-1' + i + 'T10:00:00Z',
            ...(rating <= 2 ? { issue: 'cold_dryer' } : {}),
          })),
        })),
      },
    },
    {
      taskSlug: 'seasonal-menu-retirement-receipt-check',
      title: 'Check receipts on either side of a seasonal menu change',
      searchIntentQuery: 'was a seasonal item still listed when a customer bought it before posting a review',
      summary: 'Both reviews arrived after the soup left the menu. Use purchase times to verify the earlier receipt and investigate the later sale.',
      payload: {
        brand: 'Example Kitchen', format: 'soup counter', as_of: '2026-04-10T00:00:00Z',
        window_days: 14, min_reviews: 5, drop_threshold: 0.7,
        branches: [{
          place_id: 'pier', source_place_id: 'pier', lifetime_rating: 4.4, lifetime_review_count: 380,
          menu: [{ ...soup, price_minor: 550, effective_at: '2026-01-01T00:00:00Z', discontinued_at: '2026-04-01T00:00:00Z' }],
          reviews: [
            { review_id: 'prior-sale', rating: 4, published_at: '2026-04-02T14:00:00Z',
              receipt: { ...soup, price_minor: 550, purchased_at: '2026-03-31T12:00:00Z' } },
            { review_id: 'later-sale', rating: 2, published_at: '2026-04-03T14:00:00Z',
              receipt: { ...soup, price_minor: 650, purchased_at: '2026-04-02T12:00:00Z' } },
          ],
        }],
      },
    },
  ],
  25: [
    {
      taskSlug: 'vendor-merge-identical-company-names',
      title: 'Pause a vendor merge when two LEIs share a name',
      searchIntentQuery: 'resolve identical legal names with multiple GLEIF records before merging vendors',
      summary: 'Check whether an exact company name identifies a single entity. Request the supplier LEI before linking either registry record.',
      payload: {
        live: false, payee_name: 'Example Loomworks Ltd',
        gleif_records: [
          { lei: '000000EXAMPLELOOM101', legal_name: 'Example Loomworks Ltd', status: 'ACTIVE', registration_status: 'ISSUED' },
          { lei: '000000EXAMPLELOOM202', legal_name: 'Example Loomworks Ltd', status: 'ACTIVE', registration_status: 'ISSUED' },
        ],
      },
    },
    {
      taskSlug: 'invoice-vat-holder-conflicts-with-lei',
      title: 'Reconcile an invoice when VAT and LEI names disagree',
      searchIntentQuery: 'valid EU VAT number belongs to a different company than the supplier LEI',
      summary: 'Check a supplier whose name matches its LEI but whose valid VAT record names a different trader. Flag the invoice for reconciliation.',
      payload: {
        live: false, payee_name: 'Example Kilnware GmbH', lei: '000000EXAMPLEKILN103',
        gleif_records: [{ lei: '000000EXAMPLEKILN103', legal_name: 'Example Kilnware GmbH', status: 'ACTIVE', registration_status: 'ISSUED' }],
        vat_id: 'DE000000003', vies_record: { vat_id: 'DE000000003', valid: true, name: 'Example Clayworks GmbH' },
      },
    },
  ],
  26: [
    {
      taskSlug: 'mobile-release-parity-during-staged-rollout',
      title: 'Hold a feature comparison during a staged rollout',
      searchIntentQuery: 'can iOS and Android feature lists be compared when version labels match but release IDs differ',
      summary: 'Both stores show version 5.0. Check the release IDs before reporting a missing navigation feature or ranking platforms by low ratings.',
      payload: {
        app_id: 'trail-maps', min_reviews: 5, keywords: [],
        stores: [
          { platform: 'ios', country: 'GB', version: '5.0', release_id: 'spring', features: ['routes', 'voice'],
            reviews: [4, 5, 4, 5, 3].map((rating, i) => ({ id: 'map-i-' + i, version: '5.0', rating, body: 'Route review' })) },
          { platform: 'android', country: 'GB', version: '5.0', release_id: 'winter', features: ['routes'],
            reviews: [1, 2, 2, 4, 1].map((rating, i) => ({ id: 'map-a-' + i, version: '5.0', rating, body: 'Navigation review' })) },
        ],
      },
    },
    {
      taskSlug: 'regional-crash-sample-after-review-deduplication',
      title: 'Check sample size before prioritizing a regional crash',
      searchIntentQuery: 'regional app crash review sample size after removing duplicate and old build reports',
      summary: 'Retain actionable crash reports but check whether the smaller region still has enough current reviews to justify a regional comparison.',
      payload: {
        app_id: 'field-recorder', min_reviews: 5, keywords: ['crash'],
        stores: [
          { platform: 'ios', country: 'US', version: '2.1',
            reviews: [5, 4, 4, 3, 5].map((rating, i) => ({ id: 'audio-' + i, version: '2.1', rating, body: 'Recording review' })) },
          { platform: 'ios', country: 'CA', version: '2.1', reviews: [
            { id: 'pause', version: '2.1', rating: 1, body: 'Crash on pause' },
            { id: 'pause', version: '2.1', rating: 1, body: 'Crash on pause' },
            { id: 'save', version: '2.1', rating: 2, body: 'Crash on save' },
            { id: 'play', version: '2.1', rating: 5, body: 'Clear playback' },
            { id: 'trim', version: '2.0', rating: 1, body: 'Crash on trim' },
          ] },
        ],
      },
    },
  ],
  27: [
    {
      taskSlug: 'printer-maintenance-guide-model-and-firmware-fit',
      title: 'Reuse a printer guide only for the right model and firmware',
      searchIntentQuery: 'which printhead reset guide matches both printer model and firmware version',
      summary: 'Choose the existing field guide for the installed printer. Exclude a guide for a sibling model and an older reset procedure before assigning a new tutorial.',
      payload: {
        request: 'printhead reset', aliases: ['nozzle reset'], language: 'en', version: '4.0', model: 'P2',
        author_ids: ['desk-a', 'desk-b'],
        first_pass: [
          { id: 'sibling', title: 'Printhead reset', language: 'en', version: '4.0', compatible_with: ['P1'], covers_request: true },
          { id: 'field-guide', title: 'P2 printhead reset', language: 'en', version: '4.0', compatible_with: ['P2'], covers_request: true },
        ],
        second_pass: [
          { id: 'legacy', title: 'Nozzle reset', language: 'en', version: '3.0', compatible_with: ['P2'], covers_request: true },
        ],
      },
    },
    {
      taskSlug: 'scale-calibration-faq-translation-need',
      title: 'Decide whether a calibration FAQ needs translation',
      searchIntentQuery: 'does an English FAQ cover scale calibration if only a foreign manual has the steps',
      summary: 'Check the English results for actual instructions. A glossary entry and a manual in another language leave a possible translation need for review.',
      payload: {
        request: 'scale calibration', aliases: ['zero adjustment'], language: 'en',
        author_ids: ['service-a', 'service-b', 'service-a'],
        first_pass: [{ id: 'glossary', title: 'Scale calibration terms', language: 'en', covers_request: false }],
        second_pass: [{ id: 'manual-de', title: 'Zero adjustment (DE)', language: 'de', covers_request: true }],
      },
    },
  ],
  28: [
    {
      taskSlug: 'pottery-clay-freight-reverses-price-gap',
      title: 'Check whether freight erases a lower clay price',
      searchIntentQuery: 'compare pottery clay dealer price and brand delivered cost including freight',
      summary: 'Compare identical clay bags going to one destination. Check whether the dealer still costs less once shipping is included.',
      payload: {
        brand: { seller: 'Kiln shop', variant: 'stoneware-10kg', pack: 1, postcode: '60601',
          currency: 'USD', checkout: 40, shipping: 3, status: 'deliverable' },
        channels: [{ seller: 'Clay depot', variant: 'stoneware-10kg', pack: 1, postcode: '60601',
          currency: 'USD', checkout: 36, shipping: 10, status: 'deliverable' }],
      },
    },
    {
      taskSlug: 'exact-fit-filter-reorder-deadline',
      title: 'Find an exact filter twin pack before a service visit',
      searchIntentQuery: 'verify filter replacement fit pack count and delivery date before a service appointment',
      summary: 'Exclude a different seat design and a single filter. Ask for delivery confirmation before relying on the undated twin pack.',
      payload: {
        needed_by: '2027-02-10',
        brand: { ...filter, seller: 'Filter works', checkout: 30, shipping: 3, delivery_day: '2027-02-09' },
        channels: [
          { ...filter, seller: 'Parts counter', variant: 'filter-ring-seat', compatible: false, checkout: 18, shipping: 2, delivery_day: '2027-02-08' },
          { ...filter, seller: 'Supply house', pack: 1, checkout: 14, shipping: 1, delivery_day: '2027-02-08' },
          { ...filter, seller: 'Repair depot', checkout: 25, shipping: 3 },
        ],
      },
    },
  ],
};
