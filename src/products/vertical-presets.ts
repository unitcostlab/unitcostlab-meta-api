import type { MatrixScenarioPreset } from '../core/catalog.js';

export const verticalPresets: Record<number, MatrixScenarioPreset[]> = {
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
