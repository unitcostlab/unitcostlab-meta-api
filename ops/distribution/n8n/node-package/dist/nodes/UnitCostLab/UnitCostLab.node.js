"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnitCostLab = void 0;
const ROUTE_BY_SLUG = {
    "cn-us-landed-cost": "/v1/cn-us-landed-cost",
    "packaging-fee-cliff": "/v1/packaging-fee-cliff",
    "us-compliance-guard": "/v1/us-compliance-guard",
    "china-supplier-audit": "/v1/china-supplier-audit",
    "cert-lab-verify": "/v1/cert-lab-verify",
    "us-job-posting-compliance": "/v1/us-job-posting-compliance",
    "promo-price-compliance": "/v1/promo-price-compliance",
    "app-sdk-privacy-diff": "/v1/app-sdk-privacy-diff",
    "max-fob-reverse-calc": "/v1/max-fob-reverse-calc",
    "entity-domain-consistency": "/v1/entity-domain-consistency",
    "oss-package-health-audit": "/v1/oss-package-health-audit",
    "shopify-catalog-diff": "/v1/shopify-catalog-diff",
    "saas-pricing-diff": "/v1/saas-pricing-diff",
    "job-board-verify": "/v1/job-board-verify",
    "ad-landing-drift": "/v1/ad-landing-drift",
    "unit-price-normalize": "/v1/unit-price-normalize",
    "citation-freshness-check": "/v1/citation-freshness-check",
    "local-hours-holiday-check": "/v1/local-hours-holiday-check",
    "serp-intent-overlap": "/v1/serp-intent-overlap",
    "cross-platform-topic-echo": "/v1/cross-platform-topic-echo",
    "wholesale-1688-moq-margin-room": "/v1/wholesale-1688-moq-margin-room",
    "return-vs-rewrite-triage": "/v1/return-vs-rewrite-triage",
    "academic-citation-integrity": "/v1/academic-citation-integrity",
    "local-review-inflection": "/v1/local-review-inflection",
    "eu-global-entity-kyb-graph": "/v1/eu-global-entity-kyb-graph",
    "app-market-review-triage": "/v1/app-market-review-triage",
    "tutorial-faq-gap-falsifier": "/v1/tutorial-faq-gap-falsifier",
    "brand-channel-price-gap": "/v1/brand-channel-price-gap",
    "oss-major-upgrade-risk": "/v1/oss-major-upgrade-risk",
    "place-dedupe-increment": "/v1/place-dedupe-increment",
    "customs-bol-budget-probe": "/v1/customs-bol-budget-probe",
    "ai-site-readiness-audit": "/v1/ai-site-readiness-audit",
    "collectible-bid-grading-suite": "/v1/collectible-bid-grading-suite",
    "overseas-pain-to-sourcing-brief": "/v1/overseas-pain-to-sourcing-brief",
    "vehicle-recall-complaint-roi": "/v1/vehicle-recall-complaint-roi",
    "food-allergen-recall-qa": "/v1/food-allergen-recall-qa",
    "music-catalog-split-audit": "/v1/music-catalog-split-audit",
    "outdoor-event-weather-guard": "/v1/outdoor-event-weather-guard",
};
class UnitCostLab {
    description = {
        displayName: 'UnitCostLab',
        name: 'unitCostLab',
        group: ['transform'],
        version: 1,
        subtitle: '={{$parameter["toolSlug"]}}',
        description: 'Run any of the 38 UnitCostLab trade, compliance, DevSecOps and market intelligence APIs.',
        defaults: { name: 'UnitCostLab' },
        inputs: ['main'],
        outputs: ['main'],
        credentials: [{ name: 'unitCostLabApi', required: true }],
        properties: [
            {
                displayName: 'Tool',
                name: 'toolSlug',
                type: 'options',
                noDataExpression: false,
                default: 'cn-us-landed-cost',
                options: [
                    { name: "#1 China to US Landed Cost, Tariff, Freight & Margin Calculator ($0.12)", value: "cn-us-landed-cost", description: "Calculate CN/HK-to-US HTSUS 2026 tariffs, Sec 301/232, CBP fees, freight & margin ($0.12/call)." },
                    { name: "#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer ($0.12)", value: "packaging-fee-cliff", description: "Find mm carton trims to escape 2026 US Amazon FBA tiers & UPS/FedEx DIM/AHS cliffs ($0.12/call)." },
                    { name: "#3 US Product Compliance, CPSC eFiling & Listing Copy Linter ($0.12)", value: "us-compliance-guard", description: "Screen 2026 CPSC eFiling, CPC/GCC, SaferProducts recalls & EPA/FDA/FTC/Prop 65 copy ($0.12/call)." },
                    { name: "#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener ($0.24)", value: "china-supplier-audit", description: "Verify China/HK GB 32100 USCC, DHS UFLPA, OFAC SDN, BIS Entity List & proxy exports ($0.24/call)." },
                    { name: "#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier ($0.24)", value: "cert-lab-verify", description: "Audit UL scope, FCC Covered List labs, live openFDA 510(k)/recalls & CPSC lab status ($0.24/call)." },
                    { name: "#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate ($0.12)", value: "us-job-posting-compliance", description: "Gate US job posts across 18 state pay-transparency laws & catch ATS-to-board drift ($0.12/call)." },
                    { name: "#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor ($0.12)", value: "promo-price-compliance", description: "Audit EU Omnibus Art. 6a 30-day prior lowest price, UK DMCC & US FTC promo legality ($0.12/call)." },
                    { name: "#8 iOS & Android App SDK Privacy Manifest & Store Label Diff ($0.12)", value: "app-sdk-privacy-diff", description: "Diff mobile lockfiles vs Apple PrivacyInfo.xcprivacy, ATT & Play Data Safety in CI ($0.12/call)." },
                    { name: "#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver ($0.03)", value: "max-fob-reverse-calc", description: "Solve max whole-cent CN/HK FOB bid from target US margin & rank MOQ supplier quotes ($0.03/call)." },
                    { name: "#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check ($0.08)", value: "entity-domain-consistency", description: "Detect B2B wire BEC spoofing, lookalike domains, RDAP age, SPF/DMARC & sanctions ($0.08/call)." },
                    { name: "#11 npm & PyPI Package Security (OSV), License & Health Gate ($0.04)", value: "oss-package-health-audit", description: "Audit direct npm/PyPI versions for OSV CVEs, copyleft licenses & OpenSSF Scorecard ($0.04/call)." },
                    { name: "#12 Shopify Store Catalog Price, Promo & Stockout Diff API ($0.05)", value: "shopify-catalog-diff", description: "Diff Shopify /products.json snapshots for variant price cuts, promos, stockouts & SKUs ($0.05/call)." },
                    { name: "#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector ($0.05)", value: "saas-pricing-diff", description: "Compute SaaS renewal cost delta, seat/quota shifts & target budget discount ($0.05/call)." },
                    { name: "#14 Job Listing Official ATS & Remote Geo-Limit Verifier ($0.06)", value: "job-board-verify", description: "Verify job listings vs Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits ($0.06/call)." },
                    { name: "#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor ($0.06)", value: "ad-landing-drift", description: "Catch Meta/Google/TikTok ad vs landing page price, promo, coupon & stock drift ($0.06/call)." },
                    { name: "#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator ($0.03)", value: "unit-price-normalize", description: "Normalize 2–30 pack sizes, weights, shipping & ECB FX to find lowest unit cost ($0.03/call)." },
                    { name: "#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier ($0.05)", value: "citation-freshness-check", description: "Audit 1–10 web/RAG citations for 404 link rot, paywalls, quote changes & figure drift ($0.05/call)." },
                    { name: "#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker ($0.03)", value: "local-hours-holiday-check", description: "Check store opening hours, split shifts, DST & CN/UK/US public holiday closures ($0.03/call)." },
                    { name: "#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API ($0.04)", value: "serp-intent-overlap", description: "Cluster 2–15 SEO keywords by SERP URL overlap & flag cannibalization before merging ($0.04/call)." },
                    { name: "#20 Cross-Platform Topic Echo & Independent Signal Check ($0.04)", value: "cross-platform-topic-echo", description: "Strip reposts & verify independent multi-platform topic echo across Reddit/TikTok/YT ($0.04/call)." },
                    { name: "#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through ($0.08)", value: "wholesale-1688-moq-margin-room", description: "Choose safe 1688/AliExpress MOQ tiers under cash caps, TikTok/Amazon fees & break-even ($0.08/call)." },
                    { name: "#22 Return Ticket, Listing Copy & Batch Inspection Triage ($0.06)", value: "return-vs-rewrite-triage", description: "Match returns to listing version at purchase to separate copy rewrites from batch QA ($0.06/call)." },
                    { name: "#23 Academic DOI Retraction & Study Lineage Audit ($0.05)", value: "academic-citation-integrity", description: "Audit academic DOIs & JATS proofs for retractions, errata & preprint/trial overlap ($0.05/call)." },
                    { name: "#24 Branch Review Drop & Menu Price Check ($0.04)", value: "local-review-inflection", description: "Rank physical branches by recent rating drops vs lifetime baseline & menu price checks ($0.04/call)." },
                    { name: "#25 LEI, EU VAT & Corporate Lineage Screening ($0.08)", value: "eu-global-entity-kyb-graph", description: "Screen EU/UK payees & UBL invoices via GLEIF LEI, VIES VAT, UK filings & sanctions ($0.08/call)." },
                    { name: "#26 App release review triage by region and platform ($0.05)", value: "app-market-review-triage", description: "Triage iOS/Android reviews by version/region with App Store Connect crash gates ($0.05/call)." },
                    { name: "#27 Challenge tutorial, FAQ and spare part gaps ($0.05)", value: "tutorial-faq-gap-falsifier", description: "Test aliases & help-center HTML to decide reuse, repair, translate or commission docs ($0.05/call)." },
                    { name: "#28 Brand vs channel checkout price and availability ($0.05)", value: "brand-channel-price-gap", description: "Compare same-SKU checkout totals, stock & delivery dates across DTC vs retail channels ($0.05/call)." },
                    { name: "#29 Major version upgrade and release evidence ($0.04)", value: "oss-major-upgrade-risk", description: "Isolate breaking Jest/JUnit failures & pick safe pilot patches for major npm upgrades ($0.04/call)." },
                    { name: "#30 Incremental place enrichment and duplicate review ($0.04)", value: "place-dedupe-increment", description: "Dedupe up to 2,000 POI IDs, flag moved branches & calculate avoided enrichment spend ($0.04/call)." },
                    { name: "#31 Bill of lading search scope and cost preview ($0.04)", value: "customs-bol-budget-probe", description: "Match HTS filters & size Tendata bill-of-lading page budgets before buying trade rows ($0.04/call)." },
                    { name: "#32 AI crawler and structured data readiness ($0.05)", value: "ai-site-readiness-audit", description: "Audit GPTBot/ClaudeBot robots.txt, llms.txt, redirects, canonicals, sitemap & JSON-LD ($0.05/call)." },
                    { name: "#33 Collectible net bids, grading hurdles and box recovery ($0.08)", value: "collectible-bid-grading-suite", description: "Cap TCG/collectible dealer bids after fees, PSA grading EV & blind-box recovery ($0.08/call)." },
                    { name: "#34 Overseas buyer feedback to sample requirement ($0.06)", value: "overseas-pain-to-sourcing-brief", description: "Turn buyer complaints into measurable factory sample checks & screen IP/rights ($0.06/call)." },
                    { name: "#35 Vehicle campaigns, complaint timing and EV payback ($0.06)", value: "vehicle-recall-complaint-roi", description: "Audit vehicle VIN recalls, NHTSA complaints, dealer CSV bid caps & EV payback ROI ($0.06/call)." },
                    { name: "#36 Food listing allergens and recall lot QA ($0.05)", value: "food-allergen-recall-qa", description: "Check food listing allergen gaps & reconcile GTIN/lot codes against openFDA recalls ($0.05/call)." },
                    { name: "#37 Music recording identity and artist page audit ($0.05)", value: "music-catalog-split-audit", description: "Audit music ISRCs, DDEX receipts & Spotify/Apple artist IDs to stop split releases ($0.05/call)." },
                    { name: "#38 Venue weather alert overlap ($0.04)", value: "outdoor-event-weather-guard", description: "Match US NWS alert polygons/UGC zones against outdoor event & venue curfew windows ($0.04/call)." },
                ],
            },
            {
                displayName: 'JSON Payload',
                name: 'payloadJson',
                type: 'json',
                default: '{}',
                required: true,
                description: 'Request body matching the selected UnitCostLab tool schema (see https://api.unitcostlab.com/tools/<slug>).',
            },
            {
                displayName: 'Idempotency Key',
                name: 'idempotencyKey',
                type: 'string',
                default: '',
                description: 'Optional deduplication key so retries never double-bill.',
            },
        ],
    };
    async execute() {
        const items = this.getInputData();
        const creds = (await this.getCredentials('unitCostLabApi'));
        const baseUrl = (creds.baseUrl || 'https://api.unitcostlab.com').replace(/\/+$/, '');
        const results = [];
        for (let i = 0; i < items.length; i++) {
            const slug = this.getNodeParameter('toolSlug', i);
            const route = ROUTE_BY_SLUG[slug];
            if (!route)
                throw new Error(`Unknown UnitCostLab tool slug: ${slug}`);
            const rawPayload = this.getNodeParameter('payloadJson', i);
            const body = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
            const idem = this.getNodeParameter('idempotencyKey', i, '').trim();
            const headers = {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${creds.apiKey}`,
            };
            if (idem)
                headers['Idempotency-Key'] = idem;
            const response = await this.helpers.httpRequest({
                method: 'POST',
                url: `${baseUrl}${route}`,
                headers,
                body,
                json: true,
            });
            results.push({ json: response });
        }
        return [results];
    }
}
exports.UnitCostLab = UnitCostLab;
