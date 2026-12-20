import type { Context } from 'hono';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { logEvent } from '../core/logger.js';
import type { AppRuntime } from '../core/runtime.js';
import { webPayment } from '../kit/workbench.js';

/**
 * Prepaid Stripe packs denominated in fine-grained $0.01 credits (1 credit = $0.01 list value).
 * Pack IDs (`starter_85`, `growth_460`, `scale_2100`) and Stripe Payment Link IDs remain unchanged
 * for full backward compatibility with live Checkout links:
 * - starter_85: 1,020 credits ($10) = 85 × $0.12 calls or 340 × $0.03 calls
 * - growth_460: 5,520 credits ($49) = 460 × $0.12 calls or 1,840 × $0.03 calls
 * - scale_2100: 25,200 credits ($199) = 2,100 × $0.12 calls or 8,400 × $0.03 calls
 */
export const STRIPE_CREDIT_PACKS: Record<string, { credits: number; priceUsd: number }> = {
  starter_85: { credits: 1020, priceUsd: 10 },
  growth_460: { credits: 5520, priceUsd: 49 },
  scale_2100: { credits: 25200, priceUsd: 199 },
};

interface StripeWebhookEvent {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: {
    object?: {
      id?: string;
      payment_status?: string;
      livemode?: boolean;
      customer?: string | { id?: string } | null;
      payment_link?: string | { id?: string } | null;
      amount_total?: number;
      currency?: string;
      metadata?: Record<string, string | undefined>;
    };
  };
}

export function getStripeClaimSealSecret(runtime: AppRuntime): string {
  const secret = runtime.config.auth.adminApiToken || runtime.config.auth.stripeWebhookSecret;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Stripe claim seal secret requires ADMIN_API_TOKEN or STRIPE_WEBHOOK_SECRET in production');
  }
  return 'unitcostlab-dev-claim-seal';
}

function resolveCreditsFromSession(
  session: NonNullable<NonNullable<StripeWebhookEvent['data']>['object']>,
  runtime: AppRuntime,
): {
  packId: string;
  credits: number;
  amountUsd: number;
} | null {
  const packId = session.metadata?.pack_id?.trim().toLowerCase();
  if (packId && STRIPE_CREDIT_PACKS[packId]) {
    const pack = STRIPE_CREDIT_PACKS[packId]!;
    return { packId, credits: pack.credits, amountUsd: pack.priceUsd };
  }

  // Deterministic mapping by Stripe Payment Link ID (survives Managed Payments Adaptive Pricing / multi-currency)
  const rawPaymentLink =
    typeof session.payment_link === 'string'
      ? session.payment_link.trim()
      : session.payment_link && typeof session.payment_link.id === 'string'
        ? session.payment_link.id.trim()
        : '';
  if (rawPaymentLink) {
    const plinks = runtime.config.stripePaymentLinkIds;
    if (plinks.starter_85 && rawPaymentLink === plinks.starter_85) {
      return { packId: 'starter_85', credits: STRIPE_CREDIT_PACKS.starter_85!.credits, amountUsd: STRIPE_CREDIT_PACKS.starter_85!.priceUsd };
    }
    if (plinks.growth_460 && rawPaymentLink === plinks.growth_460) {
      return { packId: 'growth_460', credits: STRIPE_CREDIT_PACKS.growth_460!.credits, amountUsd: STRIPE_CREDIT_PACKS.growth_460!.priceUsd };
    }
    if (plinks.scale_2100 && rawPaymentLink === plinks.scale_2100) {
      return { packId: 'scale_2100', credits: STRIPE_CREDIT_PACKS.scale_2100!.credits, amountUsd: STRIPE_CREDIT_PACKS.scale_2100!.priceUsd };
    }
  }

  const explicitCredits = Number.parseInt(session.metadata?.credits ?? '', 10);
  if (Number.isFinite(explicitCredits) && explicitCredits >= 1 && explicitCredits <= 1_000_000) {
    const amountUsd =
      typeof session.amount_total === 'number' && Number.isFinite(session.amount_total)
        ? Math.round((session.amount_total / 100) * 100) / 100
        : Math.round(explicitCredits * CREDIT_UNIT_USD * 100) / 100;
    return { packId: `custom_${explicitCredits}`, credits: explicitCredits, amountUsd };
  }

  // Fallback by exact USD cents amount
  const currency = (session.currency || 'usd').trim().toLowerCase();
  if (currency === 'usd') {
    if (session.amount_total === 1000) {
      return { packId: 'starter_85', credits: STRIPE_CREDIT_PACKS.starter_85!.credits, amountUsd: STRIPE_CREDIT_PACKS.starter_85!.priceUsd };
    }
    if (session.amount_total === 4900) {
      return { packId: 'growth_460', credits: STRIPE_CREDIT_PACKS.growth_460!.credits, amountUsd: STRIPE_CREDIT_PACKS.growth_460!.priceUsd };
    }
    if (session.amount_total === 19900) {
      return { packId: 'scale_2100', credits: STRIPE_CREDIT_PACKS.scale_2100!.credits, amountUsd: STRIPE_CREDIT_PACKS.scale_2100!.priceUsd };
    }
  }

  return null;
}

/**
 * Stripe prepaid credit-pack webhook handler.
 * Uses real runtime wiring to workbench_kit `webPayment.verifyHmacWebhookSignature`
 * and `webPayment.generateScopedOrderNo`.
 */
export async function handleStripeWebhook(c: Context, runtime: AppRuntime): Promise<Response> {
  const secret = runtime.config.auth.stripeWebhookSecret;
  if (!secret) {
    return c.json(
      { error: 'WEBHOOK_NOT_CONFIGURED', message: 'STRIPE_WEBHOOK_SECRET is not configured' },
      503,
    );
  }

  const rawBody = await c.req.text();
  if (Buffer.byteLength(rawBody, 'utf8') > 256 * 1024) {
    return c.json({ error: 'PAYLOAD_TOO_LARGE' }, 413);
  }

  const signatureHeader = c.req.header('stripe-signature') ?? '';
  const verification = webPayment.verifyHmacWebhookSignature({
    provider: 'stripe',
    rawBody,
    signatureHeader,
    secret,
    toleranceSec: 300,
  });

  if (!verification.ok) {
    logEvent({
      level: 'warn',
      event: 'stripe_webhook_invalid_signature',
      route: '/webhooks/stripe',
      status: 400,
      error_code: verification.reason || 'INVALID_SIGNATURE',
    });
    return c.json(
      {
        error: 'INVALID_STRIPE_SIGNATURE',
        reason: verification.reason || 'signature_mismatch',
      },
      400,
    );
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(rawBody) as StripeWebhookEvent;
  } catch {
    return c.json({ error: 'INVALID_JSON' }, 400);
  }

  if (event.type !== 'checkout.session.completed') {
    return c.json({ received: true, ignored: true, event_type: event.type ?? 'unknown' }, 200);
  }

  const session = event.data?.object;
  if (!session || session.payment_status !== 'paid') {
    return c.json({ received: true, ignored: true, reason: 'payment_not_paid' }, 200);
  }

  const eventId = event.id || session.id || webPayment.generateScopedOrderNo('STEVT');
  const resolved = resolveCreditsFromSession(session, runtime);
  if (!resolved) {
    return c.json({ error: 'UNKNOWN_CREDIT_PACK', message: 'Could not map Stripe session to credit pack' }, 400);
  }

  // Only actual, verified live USD payments can establish paid credit provenance.
  const verifiedStripePayment = event.livemode === true && session.livemode === true &&
    session.id?.startsWith('cs_live_') && session.currency?.toLowerCase() === 'usd' &&
    typeof session.amount_total === 'number' && Number.isSafeInteger(session.amount_total) && session.amount_total > 0
    ? { sessionId: session.id, amountCents: session.amount_total,
        customerId: typeof session.customer === 'string' ? session.customer : undefined }
    : undefined;
  const targetKeyHash = session.metadata?.api_key_hash?.trim();
  const orderNo = webPayment.generateScopedOrderNo('AMA');

  if (targetKeyHash) {
    try {
      const topup = runtime.creditLedger.topupByKeyHash({
        eventId,
        verifiedStripePayment,
        apiKeyHash: targetKeyHash,
        credits: resolved.credits,
        amountUsd: resolved.amountUsd,
        source: `stripe:${orderNo}`,
      });
      logEvent({
        level: 'info',
        event: 'stripe_credit_topup',
        channel: 'stripe_credit',
        route: '/webhooks/stripe',
        status: 200,
        meta: {
          order_no: orderNo,
          duplicate: topup.duplicate,
          credits_added: topup.applied ? resolved.credits : 0,
          credits_remaining: topup.creditsRemaining,
        },
      });
      return c.json(
        {
          received: true,
          order_no: orderNo,
          applied: topup.applied,
          duplicate: topup.duplicate,
          credits_remaining: topup.creditsRemaining,
        },
        200,
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'ACCOUNT_NOT_FOUND') {
        return c.json({ error: 'ACCOUNT_NOT_FOUND' }, 404);
      }
      throw err;
    }
  }

  // Atomically provision a brand-new prepaid account for first-time buyers (strictly idempotent on retries)
  const stripeSessionId = (session.id || eventId).trim();
  const label = (session.metadata?.label || `stripe_${orderNo}`).slice(0, 64);
  const provisioned = runtime.creditLedger.provisionFromStripeSession({
    eventId,
    stripeSessionId,
    verifiedStripePayment,
    label,
    packId: resolved.packId,
    credits: resolved.credits,
    amountUsd: resolved.amountUsd,
    orderNo,
    sealSecret: getStripeClaimSealSecret(runtime),
  });

  logEvent({
    level: 'info',
    event: provisioned.duplicate ? 'stripe_account_provision_duplicate' : 'stripe_account_provisioned',
    channel: 'stripe_credit',
    route: '/webhooks/stripe',
    status: 200,
    meta: {
      order_no: provisioned.orderNo,
      duplicate: provisioned.duplicate,
      pack_id: resolved.packId,
      key_prefix: provisioned.keyPrefix,
      credits: provisioned.creditsRemaining,
    },
  });

  return c.json(
    {
      received: true,
      order_no: provisioned.orderNo,
      provisioned: provisioned.provisioned,
      duplicate: provisioned.duplicate,
      key_prefix: provisioned.keyPrefix,
      credits_remaining: provisioned.creditsRemaining,
    },
    200,
  );
}
