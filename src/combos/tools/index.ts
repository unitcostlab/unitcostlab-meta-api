import type { ComboToolModule } from '../types.js';
import { appMarketReviewTriageTool } from './app-market-review-triage.js';
import { cardBidGradingCalcTool } from './card-bid-grading-calc.js';
import { crossPlatformTopicEchoTool } from './cross-platform-topic-echo.js';
import { foodBarcodeRecallAllergenTool } from './food-barcode-recall-allergen.js';
import { fxUnitPriceFlipTool } from './fx-unit-price-flip.js';
import { gleifEntitySanctionsGraphTool } from './gleif-entity-sanctions-graph.js';
import { holidayVenueRealityTool } from './holiday-venue-reality.js';
import { jobBoardAtsVerifyTool } from './job-board-ats-verify.js';
import { localReviewInflectionTool } from './local-review-inflection.js';
import { paperRetractionAuditTool } from './paper-retraction-audit.js';
import { placeDedupeIncrementTool } from './place-dedupe-increment.js';
import { serpIntentOverlapTool } from './serp-intent-overlap.js';
import { techStackEolRiskTool } from './tech-stack-eol-risk.js';
import { vehicleRecallFuelRoiTool } from './vehicle-recall-fuel-roi.js';

/**
 * Single source of truth for all live Wave-1 Combo Studio tools.
 * Adding a new combo API to UnitCostLab requires ONLY creating 1 tool module
 * and appending it to this array — REST routes, MCP tools, OpenAPI 3.1,
 * Monid Connector manifest, x402 route configs, Apify Public Tasks, and
 * the bilingual natural-language recipe router derive automatically.
 */
export const COMBO_TOOL_MODULES: readonly ComboToolModule<any, any>[] = [
  paperRetractionAuditTool,
  appMarketReviewTriageTool,
  vehicleRecallFuelRoiTool,
  gleifEntitySanctionsGraphTool,
  techStackEolRiskTool,
  foodBarcodeRecallAllergenTool,
  jobBoardAtsVerifyTool,
  holidayVenueRealityTool,
  serpIntentOverlapTool,
  placeDedupeIncrementTool,
  crossPlatformTopicEchoTool,
  cardBidGradingCalcTool,
  localReviewInflectionTool,
  fxUnitPriceFlipTool,
];

export const COMBO_TOOL_BY_SLUG = new Map(COMBO_TOOL_MODULES.map((m) => [m.slug, m]));
export const COMBO_TOOL_BY_MCP = new Map(COMBO_TOOL_MODULES.map((m) => [m.mcpName, m]));
