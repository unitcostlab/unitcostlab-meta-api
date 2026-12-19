import type { AppConfig } from '../../config.js';
import { estimateLlmCostUsd, type RequestCostGuard } from '../../core/cost-guard.js';
import { normalizeHtsDigits, type MaterialFlag, type TargetAudience } from './schema.js';
import type { HtsRecord } from './hts-store.js';

export interface ClassificationPick {
  primaryDigits: string;
  confidence: number;
  alternativeDigits: string[];
  mode: 'fts_llm_classified' | 'fts_deterministic_classified';
  upstreamCostUsd: number;
}

export type LlmClassifierFn = (params: {
  description: string;
  materialFlags: MaterialFlag[];
  targetAudience: TargetAudience;
  candidates: HtsRecord[];
  costGuard: RequestCostGuard;
}) => Promise<ClassificationPick>;

export function createOpenAiCompatClassifier(config: AppConfig): LlmClassifierFn {
  return async ({ description, materialFlags, targetAudience, candidates, costGuard }) => {
    if (candidates.length === 0) {
      throw new Error('NO_HTS_CANDIDATES');
    }

    // If no LLM API key is configured, fall back cleanly to deterministic FTS5 top ranking ($0)
    if (!config.llm.apiKey) {
      return deterministicFtsPick(candidates);
    }

    const candidateLines = candidates
      .slice(0, 12)
      .map((c, idx) => `${idx + 1}. ${c.hts_digits} (${c.htsno}) | MFN:${c.general} | ${c.full_description.slice(0, 160)}`)
      .join('\n');

    const prompt = [
      'You are a US HTSUS customs classification specialist. Pick the single best 10-digit hts_digits strictly from the candidate list below, plus up to 2 plausible alternatives if classification is ambiguous.',
      `Product: ${description}`,
      materialFlags.length > 0 ? `Materials: ${materialFlags.join(', ')}` : '',
      `Audience: ${targetAudience}`,
      'Candidates:',
      candidateLines,
      'Return strict JSON only: {"primary_digits":"...","confidence":0.85,"alternative_digits":["..."]}',
    ]
      .filter(Boolean)
      .join('\n');

    const MAX_OUTPUT_TOKENS = 180;
    const estCost = estimateLlmCostUsd({
      inputChars: prompt.length + 220,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      inputCostPer1M: config.llm.inputCostPer1M,
      outputCostPer1M: config.llm.outputCostPer1M,
    });

    // Enforce hard CostGuard BEFORE making any paid external call
    costGuard.assertCanSpend(estCost, 'mode_b_hts_llm_classifier');

    const res = await fetch(`${config.llm.apiBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      body: JSON.stringify({
        model: config.llm.model,
        temperature: 0,
        max_tokens: MAX_OUTPUT_TOKENS,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'Return valid JSON only. Choose strictly from provided hts_digits.' },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(config.llm.timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`LLM_HTTP_${res.status}`);
    }

    const body = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };

    const actualCost =
      body.usage && Number.isFinite(body.usage.prompt_tokens) && Number.isFinite(body.usage.completion_tokens)
        ? Number(
            (
              ((body.usage.prompt_tokens ?? 0) / 1_000_000) * config.llm.inputCostPer1M +
              ((body.usage.completion_tokens ?? 0) / 1_000_000) * config.llm.outputCostPer1M
            ).toFixed(6),
          )
        : estCost;
    costGuard.recordActual(actualCost);

    const content = body.choices?.[0]?.message?.content ?? '';
    const parsed = JSON.parse(content) as {
      primary_digits?: string;
      confidence?: number;
      alternative_digits?: string[];
    };

    const validSet = new Set(candidates.map((c) => c.hts_digits));
    const primary = normalizeHtsDigits(String(parsed.primary_digits ?? ''));
    // Anti-hallucination guard: primary MUST exist in our official USITC SQLite candidates
    const verifiedPrimary = validSet.has(primary) ? primary : candidates[0]!.hts_digits;
    const confidence = validSet.has(primary)
      ? Math.max(0.4, Math.min(0.98, Number(parsed.confidence ?? 0.85) || 0.85))
      : 0.65;

    const alts: string[] = [];
    if (Array.isArray(parsed.alternative_digits)) {
      for (const a of parsed.alternative_digits) {
        const d = normalizeHtsDigits(String(a ?? ''));
        if (d && d !== verifiedPrimary && validSet.has(d) && !alts.includes(d)) {
          alts.push(d);
          if (alts.length >= 2) break;
        }
      }
    }
    if (alts.length === 0) {
      for (const c of candidates) {
        if (c.hts_digits !== verifiedPrimary) {
          alts.push(c.hts_digits);
          if (alts.length >= 2) break;
        }
      }
    }

    return {
      primaryDigits: verifiedPrimary,
      confidence: Number(confidence.toFixed(2)),
      alternativeDigits: alts,
      mode: 'fts_llm_classified',
      upstreamCostUsd: actualCost,
    };
  };
}

export function deterministicFtsPick(candidates: HtsRecord[]): ClassificationPick {
  const primary = candidates[0]!;
  const alts = candidates
    .slice(1, 3)
    .map((c) => c.hts_digits)
    .filter((d) => d !== primary.hts_digits);

  return {
    primaryDigits: primary.hts_digits,
    confidence: candidates.length === 1 ? 0.88 : 0.78,
    alternativeDigits: alts,
    mode: 'fts_deterministic_classified',
    upstreamCostUsd: 0,
  };
}
