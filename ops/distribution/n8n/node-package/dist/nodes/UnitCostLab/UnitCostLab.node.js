"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UnitCostLab = void 0;
const ROUTE_BY_SLUG = {
    "amazon-asin-profit-compliance": "/v1/recipes/amazon-asin-profit-compliance",
    "company-live-due-diligence": "/v1/recipes/company-live-due-diligence",
    "competitor-ad-and-landing-intel": "/v1/recipes/competitor-ad-and-landing-intel",
    "geo-ai-search-visibility": "/v1/recipes/geo-ai-search-visibility",
    "collectible-live-market-bid": "/v1/recipes/collectible-live-market-bid",
    "app-release-review-triage": "/v1/recipes/app-release-review-triage",
    "saas-renewal-churn-intel": "/v1/recipes/saas-renewal-churn-intel",
    "sec-insider-filings-audit": "/v1/recipes/sec-insider-filings-audit",
    "retail-channel-arbitrage": "/v1/recipes/retail-channel-arbitrage",
    "local-storefront-reputation": "/v1/recipes/local-storefront-reputation",
    "patent-prior-art-landscape": "/v1/recipes/patent-prior-art-landscape",
    "hiring-funding-velocity": "/v1/recipes/hiring-funding-velocity",
    "us-str-vs-ltr-property-underwrite": "/v1/recipes/us-str-vs-ltr-property-underwrite",
    "us-equity-altdata-divergence": "/v1/recipes/us-equity-altdata-divergence",
    "prediction-market-alpha-audit": "/v1/recipes/prediction-market-alpha-audit",
    "cn-to-global-product-arbitrage": "/v1/recipes/cn-to-global-product-arbitrage",
    "creator-sponsorship-roi-audit": "/v1/recipes/creator-sponsorship-roi-audit",
    "b2b-account-attack-brief": "/v1/recipes/b2b-account-attack-brief",
    "domain-acquisition-risk-audit": "/v1/recipes/domain-acquisition-risk-audit",
    "used-car-true-value-recall-audit": "/v1/recipes/used-car-true-value-recall-audit",
    "cre-retail-site-selection-score": "/v1/recipes/cre-retail-site-selection-score",
    "employer-offer-truth-audit": "/v1/recipes/employer-offer-truth-audit",
    "llm-model-cost-quality-router": "/v1/recipes/llm-model-cost-quality-router",
    "hedge-fund-activist-13d-radar": "/v1/recipes/hedge-fund-activist-13d-radar",
    "defi-protocol-real-yield-audit": "/v1/recipes/defi-protocol-real-yield-audit",
    "agency-vendor-credibility-audit": "/v1/recipes/agency-vendor-credibility-audit",
    "multi-model-brand-share-of-voice": "/v1/recipes/multi-model-brand-share-of-voice",
    "startup-breakout-vc-diligence": "/v1/recipes/startup-breakout-vc-diligence",
    "ipo-s1-market-readiness-brief": "/v1/recipes/ipo-s1-market-readiness-brief",
    "us-neighborhood-relocation-cost-index": "/v1/recipes/us-neighborhood-relocation-cost-index",
    "douyin-live-trend-to-tiktok-shop": "/v1/recipes/douyin-live-trend-to-tiktok-shop",
    "youtube-sponsored-ad-saturation": "/v1/recipes/youtube-sponsored-ad-saturation",
    "brand-counterfeit-channel-leak": "/v1/recipes/brand-counterfeit-channel-leak",
    "tiktok-viral-sound-product-velocity": "/v1/recipes/tiktok-viral-sound-product-velocity",
    "xiaohongshu-seeding-roi-audit": "/v1/recipes/xiaohongshu-seeding-roi-audit",
    "shopify-dtc-brand-xray": "/v1/recipes/shopify-dtc-brand-xray",
    "saas-category-switching-matrix": "/v1/recipes/saas-category-switching-matrix",
    "china-factory-export-truth-deep": "/v1/recipes/china-factory-export-truth-deep",
    "travel-hotel-pricing-parity-audit": "/v1/recipes/travel-hotel-pricing-parity-audit",
    "seo-content-moat-keyword-gap": "/v1/recipes/seo-content-moat-keyword-gap",
    "cn-us-landed-cost": "/v1/cn-us-landed-cost",
    "us-compliance-guard": "/v1/us-compliance-guard",
    "china-supplier-audit": "/v1/china-supplier-audit",
    "cert-lab-verify": "/v1/cert-lab-verify",
    "entity-domain-consistency": "/v1/entity-domain-consistency",
    "oss-package-health-audit": "/v1/oss-package-health-audit",
    "shopify-catalog-diff": "/v1/shopify-catalog-diff",
    "saas-pricing-diff": "/v1/saas-pricing-diff",
    "job-board-verify": "/v1/job-board-verify",
    "citation-freshness-check": "/v1/citation-freshness-check",
    "local-hours-holiday-check": "/v1/local-hours-holiday-check",
    "academic-citation-integrity": "/v1/academic-citation-integrity",
    "eu-global-entity-kyb-graph": "/v1/eu-global-entity-kyb-graph",
    "app-market-review-triage": "/v1/app-market-review-triage",
    "ai-site-readiness-audit": "/v1/ai-site-readiness-audit",
    "outdoor-event-weather-guard": "/v1/outdoor-event-weather-guard",
};
class UnitCostLab {
    description = {
        displayName: 'UnitCostLab',
        name: 'unitCostLab',
        group: ['transform'],
        version: 1,
        subtitle: '={{$parameter["toolSlug"]}}',
        description: 'Run any of the 56 UnitCostLab trade, compliance, DevSecOps and market intelligence APIs.',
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
                default: 'amazon-asin-profit-compliance',
                options: [
                    { name: "R01 Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Recipe ($0.20)", value: "amazon-asin-profit-compliance", description: "Fuse live Amazon ASIN offers, 2026 FBA cliffs, US tariffs & compliance into max FOB ($0.20/call)." },
                    { name: "R02 Company & Supplier Live Multi-Source Due Diligence Recipe ($0.25)", value: "company-live-due-diligence", description: "Verify a company via live LinkedIn, Similarweb, Tendata customs, RDAP & sanctions ($0.25/call)." },
                    { name: "R03 Competitor Live Ad Library & Landing-Page Offer Drift Recipe ($0.20)", value: "competitor-ad-and-landing-intel", description: "Pull live Meta/Google/TikTok ads, rank hooks & verify landing-page offer drift ($0.20/call)." },
                    { name: "R04 Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe ($0.25)", value: "geo-ai-search-visibility", description: "Measure Google organic, AI Overview & ChatGPT brand citations + robots.txt audit ($0.25/call)." },
                    { name: "R05 Collectible Live eBay Accepted-Offer Comps & Max Safe Bid Recipe ($0.15)", value: "collectible-live-market-bid", description: "Filter live eBay accepted-offer comps by grade/noise & compute max safe bid ($0.15/call)." },
                    { name: "R06 Mobile App Release, Crash & Review Triage ($0.15)", value: "app-release-review-triage", description: "Compare version ratings, crashes and billing complaints across app stores ($0.15/call)." },
                    { name: "R07 SaaS Renewal Leverage and Churn Risk Signals ($0.25)", value: "saas-renewal-churn-intel", description: "Check G2, vendor pricing, traffic and service signals before SaaS renewal ($0.25/call)." },
                    { name: "R08 SEC Insider Trading, Filings & Sentiment Audit ($0.25)", value: "sec-insider-filings-audit", description: "Check 90-day insider trades against EDGAR filings and Reddit by ticker or CIK ($0.25/call)." },
                    { name: "R09 US Retail Channel Arbitrage & Sourcing Benchmark ($0.20)", value: "retail-channel-arbitrage", description: "Compare Amazon, Walmart and Google Shopping unit prices and a 1688 sourcing ceiling ($0.20/call)." },
                    { name: "R10 Local Storefront Reputation, Hours & Review Inflection ($0.15)", value: "local-storefront-reputation", description: "Check low-star review spikes, owner replies and optional holiday hours ($0.15/call)." },
                    { name: "R11 Patent Prior Art, Claims & Academic Overlap ($0.20)", value: "patent-prior-art-landscape", description: "Find patent publications, claim term hits and related academic DOIs ($0.20/call)." },
                    { name: "R12 Hiring Velocity and SEC Form D Funding Signals ($0.20)", value: "hiring-funding-velocity", description: "Check LinkedIn jobs, official hiring boards and SEC Form D sales by domain ($0.20/call)." },
                    { name: "R13 US Property STR vs LTR Cash-Flow Underwriting ($0.75)", value: "us-str-vs-ltr-property-underwrite", description: "Zillow × Airbnb × Booking cash-flow & break-even occupancy underwriting — $0.75/call ($0 on errors)." },
                    { name: "R14 US Equity Wall Street vs Alt-Data Divergence Radar ($0.99)", value: "us-equity-altdata-divergence", description: "Wall Street ratings vs Form 4 insiders, traffic, hiring & sentiment — $0.99/call ($0 on errors)." },
                    { name: "R15 Prediction Market Cross-Venue Arbitrage & Rule Risk Audit ($0.50)", value: "prediction-market-alpha-audit", description: "Polymarket × Kalshi spread, smart money & UMA rule-trap audit — $0.50/call ($0 on errors)." },
                    { name: "R16 China Viral Trend to Global Retail Arbitrage Radar ($0.50)", value: "cn-to-global-product-arbitrage", description: "Xiaohongshu × Douyin × 1688 vs overseas retail arbitrage multiple — $0.50/call ($0 on errors)." },
                    { name: "R17 Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit ($0.40)", value: "creator-sponsorship-roi-audit", description: "TikTok view dispersion, reach & Shop sales fair-CPM audit — $0.40/call ($0 on errors)." },
                    { name: "R18 B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2) ($0.60)", value: "b2b-account-attack-brief", description: "Tech stack × Fundable funding × LinkedIn jobs × G2 ABM attack brief — $0.60/call ($0 on errors)." },
                    { name: "R19 Domain Acquisition, SEO Penalty & PBN Risk Audit ($0.50)", value: "domain-acquisition-risk-audit", description: "Ahrefs DR/anchors × Wayback × Google indexation domain acquisition audit — $0.50/call ($0 on err)." },
                    { name: "R20 Used Car True Value, Dealer Markup & NHTSA Recall Audit ($0.40)", value: "used-car-true-value-recall-audit", description: "CARFAX × Edmunds × NHTSA VIN valuation, history & safety recall audit — $0.40/call ($0 on errors)." },
                    { name: "R21 Commercial Retail Site Selection & Demographic Underwriting ($0.85)", value: "cre-retail-site-selection-score", description: "Crexi × Census × Zillow commercial retail site score & lease breakeven — $0.85/call ($0 on err)." },
                    { name: "R22 Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit ($0.45)", value: "employer-offer-truth-audit", description: "Levels.fyi × H-1B LCA × Indeed/Glassdoor offer & morale audit — $0.45/call ($0 on err)." },
                    { name: "R23 Live LLM Cost-Quality-Latency Pareto Router ($0.40)", value: "llm-model-cost-quality-router", description: "Artificial Analysis × LMArena live LLM Pareto routing & FinOps savings — $0.40/call ($0 on errors)." },
                    { name: "R24 Activist 13D/13F, Congressional Trades & Insider Convergence Radar ($0.75)", value: "hedge-fund-activist-13d-radar", description: "SEC 13D × Congress STOCK Act × Form 4 insider smart-money convergence — $0.75/call ($0 on errors)." },
                    { name: "R25 DeFi Protocol Real Yield vs Token Emission & Mindshare Audit ($0.45)", value: "defi-protocol-real-yield-audit", description: "Surf × DefiLlama × X mindshare DeFi real yield & FDV unlock audit — $0.45/call ($0 on err)." },
                    { name: "R26 B2B Agency & Outsourcing Vendor Credibility Audit ($0.50)", value: "agency-vendor-credibility-audit", description: "Clutch × Trustpilot × Ahrefs × RDAP agency credibility audit — $0.50/call ($0 on err)." },
                    { name: "R27 Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI) ($0.60)", value: "multi-model-brand-share-of-voice", description: "ChatGPT × Gemini × Google AI × Bing AI live brand SOV benchmark — $0.60/call ($0 on err)." },
                    { name: "R28 Early-Stage Startup Breakout & VC Diligence Pack ($0.75)", value: "startup-breakout-vc-diligence", description: "Vela Breakout × Y Combinator × Wellfound × Fundable VC diligence pack — $0.75/call ($0 on errors)." },
                    { name: "R29 Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality ($0.85)", value: "ipo-s1-market-readiness-brief", description: "StockAnalysis IPO × SEC S-1 × SimilarWeb × G2/Indeed IPO audit — $0.85/call ($0 on err)." },
                    { name: "R30 US Neighborhood Real Relocation Cost, Rent Burden & Livability Audit ($0.50)", value: "us-neighborhood-relocation-cost-index", description: "Zillow × Homes.com × Census × AAA Gas × IQAir US relocation cost index — $0.50/call ($0 on errors)." },
                    { name: "R31 Douyin Live Breakout to TikTok Shop Arbitrage Scanner ($0.55)", value: "douyin-live-trend-to-tiktok-shop", description: "Douyin Live SKUs × 1688 FOB × Google Trends × TikTok Shop arbitrage audit — $0.55/call." },
                    { name: "R32 YouTube Category Sponsor Ad Saturation & Audience Conversion Audit ($0.45)", value: "youtube-sponsored-ad-saturation", description: "YouTube search × live transcripts × comments sponsor fatigue & buyer-intent audit — $0.45/call." },
                    { name: "R33 Brand Unauthorized Seller, MAP Leak & Wholesale Source Audit ($0.50)", value: "brand-counterfeit-channel-leak", description: "Amazon × Walmart × eBay × Google Shopping × 1688 MAP & counterfeit leak audit — $0.50/call." },
                    { name: "R34 TikTok Viral Hashtag & Product Inflection Velocity Tracker ($0.40)", value: "tiktok-viral-sound-product-velocity", description: "TikTok hashtag posts × trending boards × Google Trends spillover velocity — $0.40/call." },
                    { name: "R35 Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit ($0.45)", value: "xiaohongshu-seeding-roi-audit", description: "Xiaohongshu notes × store SKU & reviews × Taobao price-band ROI audit — $0.45/call." },
                    { name: "R36 Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust) ($0.60)", value: "shopify-dtc-brand-xray", description: "SimilarWeb × Meta/Google/TikTok ads × DataForSEO stack × Trustpilot × /products.json — $0.60/call." },
                    { name: "R37 SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit) ($0.55)", value: "saas-category-switching-matrix", description: "G2 catalog & alternatives × Capterra reviews × Reddit switching threads matrix — $0.55/call." },
                    { name: "R38 Deep China Factory Customs, 1688 & Sanctions Penetration Pack ($0.85)", value: "china-factory-export-truth-deep", description: "Tendata customs × 1688 wholesale × LinkedIn × USCC × UFLPA/OFAC factory audit — $0.85/call." },
                    { name: "R39 Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit ($0.35)", value: "travel-hotel-pricing-parity-audit", description: "Google Hotels × Booking × Airbnb live nightly parity & hidden complaint audit — $0.35/call." },
                    { name: "R40 AI-Resistant High-Value SEO Keyword Gap Blueprint ($0.55)", value: "seo-content-moat-keyword-gap", description: "Ahrefs Keywords × Domain Rating × Google AI Overview × Trends SEO gap audit — $0.55/call." },
                    { name: "#1 China to US Landed Cost, Tariff, Freight & Margin Calculator ($0.12)", value: "cn-us-landed-cost", description: "Calculate CN/HK-to-US HTSUS 2026 tariffs, Sec 301/232, CBP fees, freight & margin ($0.12/call)." },
                    { name: "#3 US Product Compliance, CPSC eFiling & Listing Copy Linter ($0.12)", value: "us-compliance-guard", description: "Screen 2026 CPSC eFiling, CPC/GCC, SaferProducts recalls & EPA/FDA/FTC/Prop 65 copy ($0.12/call)." },
                    { name: "#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener ($0.24)", value: "china-supplier-audit", description: "Verify China/HK GB 32100 USCC, DHS UFLPA, OFAC SDN, BIS Entity List & proxy exports ($0.24/call)." },
                    { name: "#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier ($0.24)", value: "cert-lab-verify", description: "Audit UL scope, FCC Covered List labs, live openFDA 510(k)/recalls & CPSC lab status ($0.24/call)." },
                    { name: "#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check ($0.08)", value: "entity-domain-consistency", description: "Detect B2B wire BEC spoofing, lookalike domains, RDAP age, SPF/DMARC & sanctions ($0.08/call)." },
                    { name: "#11 npm & PyPI Package Security (OSV), License & Health Gate ($0.04)", value: "oss-package-health-audit", description: "Audit direct npm/PyPI versions for OSV CVEs, copyleft licenses & OpenSSF Scorecard ($0.04/call)." },
                    { name: "#12 Shopify Store Catalog Price, Promo & Stockout Diff API ($0.05)", value: "shopify-catalog-diff", description: "Diff Shopify /products.json snapshots for variant price cuts, promos, stockouts & SKUs ($0.05/call)." },
                    { name: "#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector ($0.05)", value: "saas-pricing-diff", description: "Compute SaaS renewal cost delta, seat/quota shifts & target budget discount ($0.05/call)." },
                    { name: "#14 Job Listing Official ATS & Remote Geo-Limit Verifier ($0.06)", value: "job-board-verify", description: "Verify job listings vs Greenhouse/Lever/Ashby/SmartRecruiters feeds & remote limits ($0.06/call)." },
                    { name: "#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier ($0.05)", value: "citation-freshness-check", description: "Audit 1–10 web/RAG citations for 404 link rot, paywalls, quote changes & figure drift ($0.05/call)." },
                    { name: "#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker ($0.03)", value: "local-hours-holiday-check", description: "Check store opening hours, split shifts, DST & CN/UK/US public holiday closures ($0.03/call)." },
                    { name: "#23 Academic DOI Retraction & Study Lineage Audit ($0.05)", value: "academic-citation-integrity", description: "Audit academic DOIs & JATS proofs for retractions, errata & preprint/trial overlap ($0.05/call)." },
                    { name: "#25 LEI, EU VAT & Corporate Lineage Screening ($0.08)", value: "eu-global-entity-kyb-graph", description: "Screen EU/UK payees & UBL invoices via GLEIF LEI, VIES VAT, UK filings & sanctions ($0.08/call)." },
                    { name: "#26 App release review triage by region and platform ($0.05)", value: "app-market-review-triage", description: "Fetch iOS reviews by app ID or triage version complaints and rollout crashes ($0.05/call)." },
                    { name: "#32 AI crawler and structured data readiness ($0.05)", value: "ai-site-readiness-audit", description: "Audit GPTBot/ClaudeBot robots.txt, llms.txt, redirects, canonicals, sitemap & JSON-LD ($0.05/call)." },
                    { name: "#38 Venue weather alert overlap ($0.04)", value: "outdoor-event-weather-guard", description: "Match US NWS alert polygons/UGC zones against outdoor event & venue curfew windows ($0.04/call)." },
                ],
            },
            {
                displayName: 'JSON Payload',
                name: 'payloadJson',
                type: 'json',
                default: '{}',
                required: true,
                description: 'Request body matching the selected UnitCostLab tool schema (see https://api.unitcostlab.com/openapi/live-data.json).',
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
                timeout: 60000,
                json: true,
            });
            results.push({ json: response });
        }
        return [results];
    }
}
exports.UnitCostLab = UnitCostLab;
