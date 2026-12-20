/**
 * Canonical Discoverability & Channel-Copy Data for all UnitCostLab Meta-APIs.
 *
 * Permanent standard: docs/TOOL_DISCOVERABILITY_SPEC.md
 * Every new synchronous tool MUST add a complete entry here (enforced by tests/discoverability-gate.test.ts).
 */

export interface ToolDiscoverabilitySpec {
  readonly slug: string;
  readonly mcpName: string;
  /** Starts with "Use when" or "Use before"; packs real user phrasing & platform/law/file keywords. */
  readonly useWhen: string;
  /** Concise minimum viable input contract to remove model hesitation. */
  readonly minimumInput: string;
  /** Quantified ROI / avoided loss + key decision outputs returned. */
  readonly valueAndOutput: string;
  /** Explicit non-goal / capability boundary to prevent overcalling. */
  readonly scopeBoundary: string;
  /** Neighbor tool disambiguation emitted ONLY in multi-tool /mcp studio contexts. */
  readonly studioRouting?: string;
  /** Concise single-line routing task for /llms.txt & directory navigation. */
  readonly llmsRoutingTask: string;
  /** Official MCP Registry & downstream directory title (<= 100 chars, buyer keywords first). */
  readonly registryTitle: string;
  /** Official MCP Registry & downstream directory summary (<= 100 chars, non-truncated). */
  readonly registryDescription: string;
  /** Descriptions for top-level / required inputSchema properties missing inline Zod .describe(). */
  readonly paramDescriptions?: Readonly<Record<string, string>>;
}

export const COMMON_PARAM_DESCRIPTIONS: Readonly<Record<string, string>> = {
  as_of_date: 'Reference valuation or legal effective date in YYYY-MM-DD format (defaults to current UTC date).',
  as_of: 'Evaluation cutoff date in YYYY-MM-DD or ISO-8601 format used to gate time-sensitive rules and records.',
  origin_country: 'Two-letter ISO origin country code for export tariff treatment (e.g., CN or HK).',
  destination_country: 'Two-letter ISO destination import country code (currently US).',
  country_code: 'Two-letter ISO 3166-1 alpha-2 country code (e.g., US, GB, CN).',
  country: 'Two-letter ISO country code for jurisdictional rules or weather feeds (e.g., US).',
  shipping_mode: 'Freight mode for cost modeling: express_air, air_freight, ocean_lcl, or ocean_fcl.',
  target_audience: 'Intended buyer segment: general, children_under_12 (triggers CPSC CPC), or adult_collectible_14plus.',
  material_flags: 'Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood).',
  include_cpsc_recalls: 'Set true to query live CPSC SaferProducts recalls alongside deterministic rule screening.',
  aliases: 'Alternate names, synonyms, SKUs, or regional spellings to check during matching.',
  live: 'Set true to perform live public HTTP/DNS checks; false evaluates supplied offline snapshots only.',
  snapshot: 'Caller-supplied offline snapshot object to audit deterministically without live network requests.',
  time_zone: 'IANA time zone identifier for local schedule and DST evaluation (e.g., America/Chicago).',
  observed_at: 'ISO-8601 timestamp when the observation or alert snapshot was captured.',
};

export const TOOL_DISCOVERABILITY_SPECS: readonly ToolDiscoverabilitySpec[] = [
  // #1
  {
    slug: 'cn-us-landed-cost',
    mcpName: 'calculate_cn_us_landed_cost',
    useWhen: 'Use when quoting China/HK-to-US landed cost, 2026 HTSUS MFN + Sec. 301 (9903.05.31)/232 duties, CBP MPF/HMF, or air/ocean freight.',
    minimumInput: 'Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description.',
    valueAndOutput: 'Returns itemized landed cost, duty stack, freight quotes, margin math, and AD/CVD/UFLPA flags.',
    scopeBoundary: 'Dated USITC estimate; confirm final entry with a licensed broker.',
    studioRouting: 'For CPSC listing checks use check_us_product_compliance.',
    llmsRoutingTask: 'China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison',
    registryTitle: 'China to US Landed Cost, HTSUS Tariff & Freight Calculator | UnitCostLab',
    registryDescription: 'Calculate CN/HK-to-US HTSUS 2026 tariffs, Sec 301/232, CBP fees, freight & margin ($0.12/call).',
    paramDescriptions: {
      origin_country: 'Export origin country code: CN (China) or HK (Hong Kong).',
      destination_country: 'Import destination country code (US).',
      shipping_mode: 'Primary shipping mode: express_air, air_freight, ocean_lcl, or ocean_fcl.',
      target_audience: 'Buyer age group: general, children_under_12, or adult_collectible_14plus (controls CPSC flags).',
      material_flags: 'Optional material flags affecting Section 232/301 or safety rules (e.g., steel, aluminum, lithium_battery).',
      include_cpsc_recalls: 'Set true to include live CPSC recall screening alongside tariff calculation.',
    },
  },
  // #3
  {
    slug: 'us-compliance-guard',
    mcpName: 'check_us_product_compliance',
    useWhen: 'Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls.',
    minimumInput: 'Supply product_description (plus optional brand, model, UPC, or listing copy).',
    valueAndOutput: 'Returns release actions, certificate triggers, risky claims and optional CPSC recall matches.',
    scopeBoundary: 'Screening only; not legal clearance or certificate authentication.',
    studioRouting: 'To verify UL/FCC/FDA/CPSC lab certificates use verify_product_cert_and_lab.',
    llmsRoutingTask: 'Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls',
    registryTitle: 'US Product Compliance, CPSC eFiling & Listing Copy Linter | UnitCostLab',
    registryDescription: 'Screen 2026 CPSC eFiling, CPC/GCC, SaferProducts recalls & EPA/FDA/FTC/Prop 65 copy ($0.12/call).',
    paramDescriptions: {
      product_description: 'Product title, description, or US listing copy to screen for safety rules and restricted claims.',
      brand: 'Brand name used for CPSC SaferProducts recall matching.',
      model: 'Product model or SKU identifier for targeted recall matching.',
      sales_channel: 'Target US channel: amazon_us, shopify_us, tiktok_shop_us, or general_import.',
      entry_route: 'US customs entry pathway controlling CPSC eFiling effective dates: standard, ftz_withdrawal, international_mail, or domestic.',
      pga_mode: 'CPSC ACE PGA message set mode: full or reference.',
    },
  },
  // #4
  {
    slug: 'china-supplier-audit',
    mcpName: 'audit_china_supplier',
    useWhen: 'Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions.',
    minimumInput: 'Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope).',
    valueAndOutput: 'Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps.',
    scopeBoundary: 'Screening only; not legal clearance or on-site audit.',
    studioRouting: 'For non-China BEC wire checks use check_entity_domain_consistency.',
    llmsRoutingTask: 'Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS',
    registryTitle: 'China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Audit | UnitCostLab',
    registryDescription: 'Verify China/HK GB 32100 USCC, DHS UFLPA, OFAC SDN, BIS Entity List & proxy exports ($0.24/call).',
    paramDescriptions: {
      supplier_name: 'Primary Chinese or English legal name of the supplier/seller being audited.',
      supplier_name_en: 'Optional English trade or legal name of the supplier for sanctions matching.',
      exporter_name: 'Named exporter of record if different from the seller (screens R13 proxy-export gaps).',
      manufacturer_name: 'Actual manufacturing factory name if different from the trading company.',
      beneficiary_uscc: '18-digit China Unified Social Credit Code (GB 32100) of the payment beneficiary.',
      exporter_uscc: '18-digit China USCC of the exporter of record.',
      manufacturer_uscc: '18-digit China USCC of the manufacturing factory.',
      city_or_address: 'Registered city, province, or factory address (screens high-risk regions).',
      business_scope: 'Registered Chinese/English business scope text to distinguish factory vs trading company.',
      product_category: 'Product category being sourced (flags high-scrutiny UFLPA/export-control sectors).',
      claimed_certifications: 'List of certifications claimed by the supplier (e.g., ISO 9001, BSCI, UL).',
      claimed_direct_us_exports: 'Set true if the supplier claims direct US export history under its own license.',
    },
  },
  // #5
  {
    slug: 'cert-lab-verify',
    mcpName: 'verify_product_cert_and_lab',
    useWhen: 'Use before buying electronics, batteries, medical devices, or kids goods to audit UL cell-vs-product scope, FCC Covered List labs, live openFDA 510(k)/recalls, and CPSC labs.',
    minimumInput: 'Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer).',
    valueAndOutput: 'Returns risk level, scope/holder conflicts, lab restrictions, and verification checklists.',
    scopeBoundary: 'Records alone do not authenticate PDFs; confirm marks on official portals.',
    studioRouting: 'For listing copy rules use check_us_product_compliance.',
    llmsRoutingTask: 'Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation',
    registryTitle: 'UL, FCC Covered List, openFDA 510(k) & CPSC Lab Verifier | UnitCostLab',
    registryDescription: 'Audit UL scope, FCC Covered List labs, live openFDA 510(k)/recalls & CPSC lab status ($0.24/call).',
    paramDescriptions: {
      fda_product_code: 'Three-letter FDA medical device product code (e.g., QKO) for live openFDA lookup.',
      product_scope: 'What the certificate actually covers: end_product, battery_cell_only, power_adapter_only, or component_subassembly.',
      has_wireless_rf: 'Set true if the product contains Bluetooth, Wi-Fi, cellular, or other intentional RF emitters.',
      claim_type: 'Evidence format presented: test_report_only, certification_mark_listing, or unknown.',
      fcc_authorization_type: 'Claimed FCC authorization path: fcc_id, fcc_sdoc, or unknown.',
      lab_name: 'Testing laboratory name to check against FCC Covered List and CPSC accreditation.',
      lab_country: 'Two-letter ISO country code where the test lab is located.',
      lab_accreditations: 'Claimed lab accreditations (e.g., ISO/IEC 17025, NVLAP, A2LA, CNAS).',
      certificate_holder_name: 'Entity named as holder on the certificate or test report.',
      listing_manufacturer_name: 'Manufacturer or brand entity listed on the product/marketplace.',
      target_marketplace: 'Target marketplace or authority: amazon_us, amazon_uk, tiktok_shop_us, or us_customs_cbp.',
      include_live_fda_lookup: 'Set true to query live openFDA registration, 510(k), UDI, and recall endpoints.',
    },
  },
  // #10
  {
    slug: 'entity-domain-consistency',
    mcpName: 'check_entity_domain_consistency',
    useWhen: 'Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions.',
    minimumInput: 'Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name.',
    valueAndOutput: 'Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps.',
    scopeBoundary: 'Never send bank numbers; screening only, no payment authorization.',
    studioRouting: 'For China USCC/BIS checks use audit_china_supplier; for EU VAT/LEI use eu_global_entity_kyb_graph.',
    llmsRoutingTask: 'Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains',
    registryTitle: 'B2B Wire Payee, BEC Spoofing & RDAP/DMARC Domain Auditor | UnitCostLab',
    registryDescription: 'Detect B2B wire BEC spoofing, lookalike domains, RDAP age, SPF/DMARC & sanctions ($0.08/call).',
    paramDescriptions: {
      claimed_entity_name: 'Legal or trading name of the vendor claiming payment or issuing the invoice.',
      website_domain: 'Official vendor website domain (e.g., acme-industrial.com) for RDAP age and DNS checks.',
      contact_email: 'Sender or Reply-To email address from the invoice or wire-change email.',
      payee_or_beneficiary_name: 'Beneficiary entity name on the wire instruction if different from claimed_entity_name.',
      claimed_country: 'Two-letter ISO country code where the vendor claims to be incorporated.',
      claimed_founded_year: 'Four-digit founding year claimed by the vendor (cross-checked against RDAP registration age).',
      claimed_certifications: 'Optional vendor certifications or registrations claimed on the invoice/website.',
      include_website_probe: 'Set true to fetch public website metadata under SSRF guard alongside RDAP/DNS checks.',
    },
  },
  // #11
  {
    slug: 'oss-package-health-audit',
    mcpName: 'audit_oss_package_health',
    useWhen: 'Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev.',
    minimumInput: 'Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades).',
    valueAndOutput: 'Returns next_action, CVE/license blocks, and nearest approved stable upgrade.',
    scopeBoundary: 'Direct packages only; excludes transitive dependency trees.',
    studioRouting: 'For public website crawler checks use ai_site_readiness_audit.',
    llmsRoutingTask: 'Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health',
    registryTitle: 'npm & PyPI OSV CVE, SPDX License & OpenSSF Health Auditor | UnitCostLab',
    registryDescription: 'Audit direct npm/PyPI versions for OSV CVEs, copyleft licenses & OpenSSF Scorecard ($0.04/call).',
    paramDescriptions: {
      node_version: 'Target Node.js runtime version (e.g., 22.12.0) to check engine compatibility for npm packages.',
      python_version: 'Target Python runtime version (e.g., 3.12) to check Requires-Python compatibility for PyPI packages.',
      allow_copyleft: 'Set false (default) to flag GPL/AGPL/LGPL copyleft SPDX licenses as policy violations.',
      max_stale_days: 'Maximum acceptable days since last release before flagging a package as stale/unmaintained.',
      min_openssf_score: 'Minimum acceptable OpenSSF Scorecard score (0–10) from deps.dev.',
    },
  },
  // #12
  {
    slug: 'shopify-catalog-diff',
    mcpName: 'diff_shopify_catalog',
    useWhen: 'Use when comparing baseline vs current Shopify product JSON snapshots (or permitted /products.json) to detect variant price cuts, compare_at_price promos, stockouts, restocks, and new SKUs.',
    minimumInput: 'Supply baseline_products and current_products arrays (or authorized store_domain).',
    valueAndOutput: 'Returns variant price/stock diffs, confirmed launches, and reusable compact_snapshot.',
    scopeBoundary: 'Single market/currency; partial pages suppress unconfirmed removals.',
    studioRouting: 'For SaaS plans use diff_saas_pricing.',
    llmsRoutingTask: 'Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts',
    registryTitle: 'Shopify Catalog, Variant Price Cut & Stockout Diff Engine | UnitCostLab',
    registryDescription: 'Diff Shopify /products.json snapshots for variant price cuts, promos, stockouts & SKUs ($0.05/call).',
    paramDescriptions: {
      baseline_products: 'Prior Shopify products array (or Storefront API data.products / compact snapshot) used as the diff baseline.',
      price_change_threshold_pct: 'Minimum percentage price delta required before reporting a variant price change (default 0).',
    },
  },
  // #13
  {
    slug: 'saas-pricing-diff',
    mcpName: 'diff_saas_pricing',
    useWhen: 'Use before renewing a SaaS contract to check pricing changes, flat-to-seat shifts, quota cuts, overages and inactive seat reductions.',
    minimumInput: 'Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review.',
    valueAndOutput: 'Returns annual cost delta, target discount, tier alerts and optional seat savings.',
    scopeBoundary: 'Models USD plans from supplied snapshots or public pages; confirm custom MSAs separately.',
    studioRouting: 'For Shopify catalogs use diff_shopify_catalog.',
    llmsRoutingTask: 'Compare SaaS renewal costs at the same usage and find the discount needed to stay on budget',
    registryTitle: 'SaaS Pricing Change, Renewal Delta & Quota Shrinkflation Diff | UnitCostLab',
    registryDescription: 'Compute SaaS renewal cost delta, seat/quota shifts & target budget discount ($0.05/call).',
  },
  // #14
  {
    slug: 'job-board-verify',
    mcpName: 'verify_job_board_listing',
    useWhen: 'Use when verifying if a job listing is live on an employer’s official Greenhouse, Lever, Ashby, SmartRecruiters, or JSON-LD feed and matches remote country/US state limits.',
    minimumInput: 'Supply official ATS board/company details, claimed title/ID, and optional applicant location.',
    valueAndOutput: 'Returns decision.action (active/stale/mismatch), geo/timezone fit, and direct apply link.',
    scopeBoundary: 'Partial sources cannot prove absence; verify board ownership separately.',
    studioRouting: 'For employer domain checks use check_entity_domain_consistency.',
    llmsRoutingTask: 'Check a job ID, deadline and remote work limits against the employer’s official ATS feed',
    registryTitle: 'Official ATS Job Listing & Remote Eligibility Verifier | UnitCostLab',
    registryDescription: 'Verify job listings vs Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits ($0.06/call).',
    paramDescriptions: {
      claimed_apply_url: 'Third-party or claimed application URL to cross-check against the official ATS posting link.',
    },
  },
  // #17
  {
    slug: 'citation-freshness-check',
    mcpName: 'check_citation_freshness',
    useWhen: 'Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures.',
    minimumInput: 'Supply 1–10 URL or snapshot citations with optional quotes or figures.',
    valueAndOutput: 'Returns broken links, paywalls, redirects and quote changes in repair order.',
    scopeBoundary: 'Checks text presence. Cannot determine factual accuracy.',
    studioRouting: 'For academic DOI retractions and JATS proofs use academic_citation_integrity.',
    llmsRoutingTask: 'Prioritize repairs for broken links, changed quotes and drifted figures across 1–10 web citations',
    registryTitle: 'RAG & Web Citation Link-Rot, Quote & Figure Drift Checker | UnitCostLab',
    registryDescription: 'Audit 1–10 web/RAG citations for 404 link rot, paywalls, quote changes & figure drift ($0.05/call).',
    paramDescriptions: {
      citations: 'Array of 1–10 citation objects (url or offline snapshot, optional expected_quote, expected_figures, or doi).',
    },
  },
  // #18
  {
    slug: 'local-hours-holiday-check',
    mcpName: 'check_local_hours_holiday',
    useWhen: 'Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays.',
    minimumInput: 'Send business_name, target_date and official_url or a schedule. Add target_time for a visit.',
    valueAndOutput: 'Returns decision.action, remaining open minutes, next valid window, and source conflict flags.',
    scopeBoundary: 'Check published exceptions before traveling. Entry is never guaranteed.',
    studioRouting: 'For US outdoor NWS weather alerts use outdoor_event_weather_guard.',
    llmsRoutingTask: 'Check whether a visit fits official store hours, split shifts, map conflicts and holidays',
    registryTitle: 'Local Store Hours, Map Conflict & Holiday Schedule Checker | UnitCostLab',
    registryDescription: 'Check store opening hours, split shifts, DST & CN/UK/US public holiday closures ($0.03/call).',
    paramDescriptions: {
      country_code: 'Two-letter ISO country code for built-in public holiday calendars (e.g., CN, GB, US).',
    },
  },
  // #23
  {
    slug: 'academic-citation-integrity',
    mcpName: 'academic_citation_integrity',
    useWhen: 'Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap.',
    minimumInput: 'Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence.',
    valueAndOutput: 'Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers.',
    scopeBoundary: 'Live lookup accepts up to 10 DOIs; citation audit only, not peer review.',
    studioRouting: 'For web/RAG URL link rot and quote drift use check_citation_freshness.',
    llmsRoutingTask: 'Audit academic DOIs and JATS proofs for retractions, errata, trials and press holds',
    registryTitle: 'Academic DOI Retraction, Errata & Study Lineage Auditor | UnitCostLab',
    registryDescription: 'Audit academic DOIs & JATS proofs for retractions, errata & preprint/trial overlap ($0.05/call).',
    paramDescriptions: {
      works: 'Array of academic DOI rows or JATS XML proof excerpts to audit for retractions and lineage overlap.',
      registry_records: 'Optional offline Crossref, OpenAlex, Europe PMC, or clinical-trial registry records for deterministic checks.',
    },
  },
  // #25
  {
    slug: 'eu-global-entity-kyb-graph',
    mcpName: 'eu_global_entity_kyb_graph',
    useWhen: 'Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions.',
    minimumInput: 'Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot.',
    valueAndOutput: 'Returns payment_review holds, entity-graph conflicts, and missing KYB evidence.',
    scopeBoundary: 'Stale sanctions stop checks; never authorizes payment.',
    studioRouting: 'For China USCC/UFLPA use audit_china_supplier; for wire email BEC use check_entity_domain_consistency.',
    llmsRoutingTask: 'Verify EU/UK corporate payees via GLEIF LEI, parent lineage, VIES VAT and sanctions',
    registryTitle: 'EU/UK Corporate KYB, GLEIF LEI, VIES VAT & Sanctions Graph | UnitCostLab',
    registryDescription: 'Screen EU/UK payees & UBL invoices via GLEIF LEI, VIES VAT, UK filings & sanctions ($0.08/call).',
    paramDescriptions: {
      payee_name: 'Legal name of the corporate payee or invoice issuer.',
      lei: '20-character ISO 17442 Legal Entity Identifier (GLEIF LEI) for entity and parent lookup.',
      vat_id: 'EU VAT registration number with country prefix (e.g., DE123456789) for VIES validation.',
      uk_company_number: '8-character UK Companies House registration number.',
      website_domain: 'Official corporate domain name for RDAP age and identity consistency check.',
      contact_email: 'Billing or contact email address associated with the invoice.',
      gleif_records: 'Optional offline GLEIF LEI/parent relationship records for deterministic evaluation.',
      vies_record: 'Optional offline EU VIES VAT validation response snapshot.',
      companies_house_record: 'Optional offline UK Companies House company profile snapshot.',
      rdap_record: 'Optional offline RDAP domain registration snapshot.',
    },
  },
  // #26
  {
    slug: 'app-market-review-triage',
    mcpName: 'app_market_review_triage',
    useWhen: 'Use when comparing recent iPhone App Store reviews across storefronts by country and iOS version, or triaging Google Play complaints.',
    minimumInput: 'Send app_id with live_ios_reviews country codes, stores or rollout data.',
    valueAndOutput: 'Groups low ratings and customer complaints by market and app version, with counts and rates.',
    scopeBoundary: 'One recent page per market. Rollout decisions require telemetry.',
    studioRouting: 'For npm or PyPI release checks use audit_oss_package_health.',
    llmsRoutingTask: 'Fetch iOS reviews by app ID or triage App Store and Google Play release complaints',
    registryTitle: 'App Store Review Lookup & Google Play Release Triage | UnitCostLab',
    registryDescription: 'Fetch iOS reviews by app ID or triage version complaints and rollout crashes ($0.05/call).',
    paramDescriptions: {
      live_ios_reviews: 'One or two uppercase storefront codes such as ["US"]. Requires numeric app_id. Omit stores, rollout and verify_ios_versions.',
      review_feed: 'Apple RSS by default. Choose monid explicitly for a configured review source. Both verify the version with Apple Lookup.',
      app_id: 'App Store numeric/bundle ID or Google Play package name being triaged.',
      stores: 'Array of store review batches grouped by platform (ios/android), country/region, and app version.',
      min_reviews: 'Minimum review volume per version/region bucket before triggering a triage alert.',
      keywords: 'Optional complaint terms such as crash or login. Live mode accepts up to five terms of 40 characters each.',
    },
  },
  // #32
  {
    slug: 'ai-site-readiness-audit',
    mcpName: 'ai_site_readiness_audit',
    useWhen: 'Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD.',
    minimumInput: 'Supply domain (plus live=true for public probes or an offline snapshot object).',
    valueAndOutput: 'Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes.',
    scopeBoundary: 'Crawlability audit only; no indexing or ranking guarantee.',
    studioRouting: 'For individual broken references use check_citation_freshness.',
    llmsRoutingTask: 'Audit robots.txt, llms.txt, redirects, canonicals, sitemaps & JSON-LD for AI crawler readiness',
    registryTitle: 'AI Crawler Readiness, robots.txt, llms.txt & JSON-LD Audit | UnitCostLab',
    registryDescription: 'Audit GPTBot/ClaudeBot robots.txt, llms.txt, redirects, canonicals, sitemap & JSON-LD ($0.05/call).',
    paramDescriptions: {
      domain: 'Public HTTPS domain or host to audit (e.g., docs.example.com).',
      bots: 'Optional list of AI crawler user-agents to evaluate against robots.txt (e.g., GPTBot, ClaudeBot, PerplexityBot).',
    },
  },
  // #38
  {
    slug: 'outdoor-event-weather-guard',
    mcpName: 'outdoor_event_weather_guard',
    useWhen: 'Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours.',
    minimumInput: 'Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot.',
    valueAndOutput: 'Returns alert overlaps per event phase and candidate delay windows within venue curfew.',
    scopeBoundary: 'Active alerts only. Never use as safety clearance.',
    studioRouting: 'For store opening hours and holidays use check_local_hours_holiday.',
    llmsRoutingTask: 'Match US NWS weather alert polygons/UGC zones against outdoor event and curfew hours',
    registryTitle: 'US Outdoor Event NWS Weather Alert & Delay Window Guard | UnitCostLab',
    registryDescription: 'Match US NWS alert polygons/UGC zones against outdoor event & venue curfew windows ($0.04/call).',
    paramDescriptions: {
      ugc: 'Array of US National Weather Service UGC county/zone codes (e.g., TXC453, TXZ192) covering the venue.',
      starts: 'Event start timestamp in ISO-8601 format (with offset or evaluated under time_zone).',
      ends: 'Event end timestamp in ISO-8601 format.',
      nws_alerts: 'Optional offline US NWS active alerts GeoJSON/array snapshot for deterministic evaluation.',
    },
  },
] as const;
