declare module '*workbench_kit/index.mjs' {
  export namespace webCrossborder {
    export interface VolumetricWeightInput {
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      dimDivisor?: number;
    }

    export interface ParcelShippingInput {
      actualWeightKg?: number;
      lengthCm?: number;
      widthCm?: number;
      heightCm?: number;
      dimDivisor?: number;
      stepKg?: number;
      minChargeableKg?: number;
      baseFee?: number;
      perStepKgFee?: number;
      perKgFee?: number;
      itemCount?: number;
      perExtraItemFee?: number;
      handlingFee?: number;
    }

    export interface ParcelShippingResult {
      actualWeightKg: number;
      volumetricWeightKg: number;
      billedWeightKg: number;
      chargeableKg: number;
      volumetricTriggered: boolean;
      totalFee: number;
      perItemFee: number;
    }

    export function estimateVolumetricWeightKg(input?: VolumetricWeightInput): number;
    export function estimateParcelShipping(input?: ParcelShippingInput): ParcelShippingResult;
    export function sanitizeFxRates(
      rawRates?: Record<string, unknown>,
      options?: {
        prevRates?: Record<string, unknown>;
        fallbackRates?: Record<string, unknown>;
        baseCurrency?: string;
      },
    ): { baseCurrency: string; rates: Record<string, number>; rejectedCount: number };
    export function convertCurrency(
      amount: number,
      fromCurrency: string,
      toCurrency: string,
      ratesToBase?: Record<string, number>,
      options?: { decimals?: number },
    ): number | null;
  }

  export namespace webLimiter {
    export interface RateLimiterCheckResult {
      allowed: boolean;
      remaining: number;
      retryAfterSec: number;
      resetAt: number;
    }

    export interface BoundedRateLimiter {
      check(key: string, nowMs?: number): RateLimiterCheckResult;
      clear(): void;
      size?(): number;
    }

    export function createBoundedRateLimiter(options?: {
      windowMs?: number;
      maxHits?: number;
      maxBuckets?: number;
    }): BoundedRateLimiter;
  }

  export namespace webPayment {
    export interface HmacWebhookInput {
      provider?: 'stripe' | 'lemonsqueezy' | 'paddle' | 'creem' | 'standardwebhooks' | 'generic';
      rawBody: string | Buffer | Uint8Array;
      signatureHeader?: string;
      secret?: string;
      secrets?: string[];
      toleranceSec?: number;
      nowSec?: number;
      webhookId?: string;
      webhookTimestamp?: string | number;
    }

    export interface HmacWebhookResult {
      ok: boolean;
      provider?: string;
      timestamp?: number;
      reason?: string;
    }

    export function verifyHmacWebhookSignature(input: HmacWebhookInput): HmacWebhookResult;
    export function generateScopedOrderNo(prefix?: string, now?: Date): string;
  }

  export namespace webSeo {
    export type SitemapChangeFreq =
      | 'always'
      | 'hourly'
      | 'daily'
      | 'weekly'
      | 'monthly'
      | 'yearly'
      | 'never';

    export interface SitemapEntryObject {
      readonly path: string;
      readonly lastmod?: string | null;
      readonly changefreq?: SitemapChangeFreq | null;
      readonly priority?: number | null;
    }

    export type SitemapEntryInput = string | SitemapEntryObject;

    export interface RobotsRule {
      readonly userAgent: string;
      readonly allow?: readonly string[] | null;
      readonly disallow?: readonly string[] | null;
      readonly crawlDelay?: number | null;
    }

    export interface RobotsOptions {
      readonly sitemaps?: readonly string[] | null;
      readonly rules?: readonly RobotsRule[] | null;
    }

    export function sitemap(
      origin: string,
      paths: readonly SitemapEntryInput[],
      options?: { readonly index?: boolean } | null,
    ): string;

    export function robots(
      origin: string,
      paths?: readonly string[],
      options?: RobotsOptions | null,
    ): string;
  }

  export namespace webGeo {
    export type JsonLdNode = Record<string, unknown>;

    export function escHtml(raw?: unknown): string;
    export function escAttr(raw?: unknown): string;
    export function safeJsonForScript(obj: unknown): string;
    export function normalizeOrigin(siteBaseUrl?: string): string;
    export function truncateMeta(raw?: string, maxChars?: number): string;

    export function buildOrganizationJsonLd(input?: {
      origin: string;
      name?: string;
      alternateName?: string;
      logo?: string;
      email?: string;
      sameAs?: readonly string[];
    }): JsonLdNode;

    export function buildWebSiteJsonLd(input?: {
      origin: string;
      name?: string;
      inLanguage?: string;
      searchUrlTemplate?: string;
    }): JsonLdNode;

    export function buildWebAppJsonLd(input?: {
      origin: string;
      pageUrl?: string;
      name?: string;
      description?: string;
      applicationCategory?: string;
      operatingSystem?: string;
      inLanguage?: string;
      isAccessibleForFree?: boolean;
    }): JsonLdNode;

    export function buildBreadcrumbJsonLd(input?: {
      origin: string;
      pageUrl?: string;
      items?: readonly ({ name?: string; url?: string; path?: string } | null | undefined)[];
    }): JsonLdNode;

    export function buildFaqJsonLd(
      entries?: readonly ({ question: string; answer: string } | null | undefined)[],
    ): JsonLdNode;

    export function renderJsonLdScript(
      nodes: JsonLdNode | readonly (JsonLdNode | null | undefined)[],
    ): string;

    export function renderLlmsTxt(input?: {
      origin: string;
      title?: string;
      summary?: string | readonly string[];
      citationRule?: string;
      sections?: readonly {
        heading: string;
        items?: readonly { title: string; url: string; description?: string }[];
      }[];
      optional?: readonly { title: string; url: string; description?: string }[];
    }): string;

    export function buildWebMcpManifest(input?: {
      siteName?: string;
      origin: string;
      tools?: readonly {
        name: string;
        description?: string;
        endpoint: string;
        method?: string;
        readOnly?: boolean;
        inputSchema?: Record<string, unknown>;
      }[];
    }): {
      schemaVersion: '1.0';
      siteName: string;
      origin: string;
      tools: Array<{
        name: string;
        description: string;
        endpoint: string;
        method: 'GET' | 'POST';
        annotations: { readOnlyHint: boolean };
        inputSchema: Record<string, unknown>;
      }>;
    };
  }

  export namespace webMarkdown {
    export const DEFAULT_CONTENT_SIGNAL: string;
    export function wantsMarkdown(acceptHeader?: string): boolean;
    export function negotiate(
      request: Request,
      response: Response,
      options?: {
        isPublic?: boolean;
        markdown?: string | (() => string);
        contentSignal?: string;
        maxBytes?: number;
      },
    ): Response;
  }
}
