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
      retryAfterMs: number;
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
}
