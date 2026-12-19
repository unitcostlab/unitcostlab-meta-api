import { HTTPFacilitatorClient, type FacilitatorClient, type RoutesConfig } from '@x402/core/server';
import { ExactEvmScheme } from '@x402/evm/exact/server';
import { bazaarResourceServerExtension, declareDiscoveryExtension } from '@x402/extensions/bazaar';
import { paymentMiddleware, x402ResourceServer } from '@x402/hono';
import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '../config.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import {
  CN_US_LANDED_COST_INPUT_JSON_SCHEMA,
  CN_US_LANDED_COST_OUTPUT_EXAMPLE,
} from './monid-connector.js';

export interface CreateX402Options {
  facilitatorClient?: FacilitatorClient;
  syncFacilitatorOnStart?: boolean;
}

export function buildX402RoutesConfig(config: AppConfig): RoutesConfig {
  const priceTag = `$${config.endpointPriceUsd.toFixed(2)}`;

  const discoveryExtensions = declareDiscoveryExtension({
    bodyType: 'json',
    input: TOOL_SEO_METADATA.inputExample as Record<string, unknown>,
    inputSchema: CN_US_LANDED_COST_INPUT_JSON_SCHEMA as Record<string, unknown>,
    output: {
      example: CN_US_LANDED_COST_OUTPUT_EXAMPLE as Record<string, unknown>,
    },
  });

  return {
    [`POST ${TOOL_SEO_METADATA.routePath}`]: {
      accepts: {
        scheme: 'exact',
        price: priceTag,
        network: config.x402.network,
        payTo: config.x402.payTo,
      },
      description: TOOL_SEO_METADATA.description,
      mimeType: 'application/json',
      serviceName: 'US-China Landed Cost & Tariff Engine',
      tags: [...TOOL_SEO_METADATA.tags],
      extensions: discoveryExtensions,
      unpaidResponseBody: () => ({
        contentType: 'application/json',
        body: {
          error: 'PAYMENT_REQUIRED',
          message: `Pay ${priceTag} USDC on ${config.x402.network} via x402 PAYMENT-SIGNATURE header, or supply a prepaid Stripe API key via Authorization: Bearer ama_live_...`,
          price_usd: config.endpointPriceUsd,
          network: config.x402.network,
          docs: `${config.publicBaseUrl}/openapi.json`,
        },
      }),
    },
  };
}

/**
 * Builds the real @x402/hono middleware with Base USDC exact scheme + Bazaar discovery extension.
 * Guarantees:
 * - Validation runs BEFORE this middleware (HTTP 400 never triggers 402).
 * - Settlement runs AFTER downstream handler and ONLY when status < 400 (HTTP 503 never settles).
 */
export function createX402Middleware(
  config: AppConfig,
  options: CreateX402Options = {},
): MiddlewareHandler {
  const facilitatorClient =
    options.facilitatorClient ??
    new HTTPFacilitatorClient({
      url: config.x402.facilitatorUrl,
      ...(config.x402.facilitatorApiKey
        ? {
            createAuthHeaders: async () => {
              const auth = { Authorization: `Bearer ${config.x402.facilitatorApiKey}` };
              return { verify: auth, settle: auth, supported: auth };
            },
          }
        : {}),
    });

  const resourceServer = new x402ResourceServer(facilitatorClient)
    .register(config.x402.network, new ExactEvmScheme())
    .registerExtension(bazaarResourceServerExtension);

  const routes = buildX402RoutesConfig(config);
  const syncOnStart = options.syncFacilitatorOnStart ?? true;

  return paymentMiddleware(routes, resourceServer, undefined, undefined, syncOnStart);
}
