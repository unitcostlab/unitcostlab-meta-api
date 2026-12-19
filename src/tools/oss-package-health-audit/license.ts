import parse from 'spdx-expression-parse';
import type { PackageAuditReport } from './schema.js';

type License = PackageAuditReport['license'];
type Tier = License['tier'];
type Choice = { tier: Tier; safe: boolean; expression: string; rank: number };

const permissive = new Set([
  'MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'Unlicense',
  'CC0-1.0', 'Zlib', 'PSF-2.0', 'Python-2.0', 'BSL-1.0', 'BlueOak-1.0.0', 'PostgreSQL',
]);
const aliases = new Map([
  ['mit license', 'MIT'], ['mit', 'MIT'], ['apache license 2.0', 'Apache-2.0'],
  ['apache 2.0', 'Apache-2.0'], ['apache-2.0', 'Apache-2.0'], ['isc', 'ISC'],
  ['python software foundation license', 'PSF-2.0'], ['isc license (iscl)', 'ISC'],
]);

function choose(node: parse.Info, allow: boolean): Choice {
  if ('conjunction' in node) {
    const left = choose(node.left, allow);
    const right = choose(node.right, allow);
    // Unknown terms cannot waive a mandatory condition. A genuine OR permits the better branch.
    if (node.conjunction === 'or') return left.rank <= right.rank ? left : right;
    const strictest = left.rank >= right.rank ? left : right;
    return { ...strictest, expression: left.expression + ' AND ' + right.expression };
  }

  const id = node.license;
  const expression = id + (node.plus ? '+' : '');
  const unknown: Choice = { tier: 'UNKNOWN_NEEDS_REVIEW', safe: false, rank: 4, expression };
  if (node.exception || (node.plus && !/^(?:A|L)?GPL-/.test(id))) return unknown;
  if (permissive.has(id)) return { tier: 'PERMISSIVE', safe: true, rank: 0, expression };
  if (/^(LGPL|MPL|EPL|CDDL|CPL)-/.test(id)) {
    return { tier: 'WEAK_COPYLEFT', safe: allow, rank: allow ? 1 : 5, expression };
  }
  if (/^(GPL|EUPL)-/.test(id)) {
    return { tier: 'STRONG_COPYLEFT', safe: allow, rank: allow ? 2 : 6, expression };
  }
  if (/^AGPL-/.test(id)) {
    return { tier: 'AGPL_OR_SOURCE_AVAILABLE', safe: allow, rank: allow ? 3 : 7, expression };
  }
  if (/^(SSPL|BUSL|Elastic)-/.test(id)) {
    return { tier: 'AGPL_OR_SOURCE_AVAILABLE', safe: false, rank: 8, expression };
  }
  return unknown;
}

export function classifyCommercialLicense(raw: string | null, allowCopyleft: boolean): License {
  const text = raw?.trim() || null;
  const unknown: License = { spdx_or_raw: text?.slice(0, 120) ?? null, tier: 'UNKNOWN_NEEDS_REVIEW', commercial_safe: false };
  // Never truncate an expression for parsing. A later AND could change the decision.
  if (!text || text.length > 120) return unknown;
  if (/^(?:BSL-1\.1|SSPL|BUSL|ELV2|Commons[- ]Clause)$/i.test(text)) {
    return { ...unknown, tier: 'AGPL_OR_SOURCE_AVAILABLE' };
  }
  try {
    const parsed = parse(aliases.get(text.toLowerCase()) ?? text);
    const decision = choose(parsed, allowCopyleft);
    return {
      spdx_or_raw: text,
      tier: decision.tier,
      commercial_safe: decision.safe,
      ...(decision.safe && /\bOR\b/.test(text) ? { selected_expression: decision.expression } : {}),
    };
  } catch {
    return unknown;
  }
}
