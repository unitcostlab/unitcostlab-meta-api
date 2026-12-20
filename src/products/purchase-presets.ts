import type { MatrixScenarioPreset } from '../core/catalog.js';

// Synthetic snapshots only. Task slugs identify the buyer's decision independently
// of the source roadmap IDs and the channel that publishes the example.

export const purchasePresets: Record<number, MatrixScenarioPreset[]> = {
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
};
