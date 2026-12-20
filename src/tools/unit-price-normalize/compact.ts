import type { UnitPriceNormalizeInput as Input, UnitPriceNormalizeOutput as Output } from './schema.js';

const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
// Reserve a few digits for the service's final elapsed time.
const LIMIT = 12_288 - 16;

/** Preserve row order, comparable status, ranks, landed prices and every whole-pack quote. */
export function fitResponse(out: Output, input: Input): Output {
  if (input.response_detail === 'full') return out;
  const original = bytes(out);
  if (original <= LIMIT) return out;
  const omitted: string[] = ['merchant', 'target_unit', 'notes'];
  Object.assign(out.meta, {
    compacted: true, full_response_bytes: original, omitted_fields: omitted,
    full_response_hint: 'Set response_detail=full. #/items/... references the input.',
  });
  const indexes = new Map(input.items.map((item, index) => [item.id ?? 'item-' + (index + 1), index]));
  const path = (id: string, field: string) => '#/items/' + indexes.get(id) + '/' + field;
  const conciseTitle = (id: string, title: string, limit: number) => {
    if (bytes(title) <= limit) return title;
    out.meta.input_references = true;
    return path(id, 'title');
  };
  for (const row of out.ranked_items) {
    delete row.merchant;
    delete row.target_unit;
    if (row.comparable) row.notes = [];
    row.title = conciseTitle(row.id, row.title, 40);
  }
  const summary = out.summary;
  if (summary.best_value_id && summary.best_value_title) {
    summary.best_value_title = conciseTitle(summary.best_value_id, summary.best_value_title, 40);
  }
  if (bytes(out) <= LIMIT) return out;

  omitted.push('shelf_unit_price_target', 'premium_vs_best_pct', 'detected_pack_count', 'dimension');
  for (const row of out.ranked_items) {
    delete row.shelf_unit_price_target;
    delete row.premium_vs_best_pct;
    delete row.detected_pack_count;
    delete row.dimension;
  }
  if (bytes(out) <= LIMIT) return out;

  // Change all supplied identifiers together so a short ID cannot collide with a pointer.
  out.meta.input_references = true;
  const ref = (id: string) => input.items[indexes.get(id)!]!.id ? path(id, 'id') : id;
  for (const row of out.ranked_items) {
    row.title = conciseTitle(row.id, row.title, 16);
    row.id = ref(row.id);
  }
  if (summary.best_value_id && summary.best_value_title) {
    summary.best_value_title = conciseTitle(summary.best_value_id, summary.best_value_title, 16);
    summary.best_value_id = ref(summary.best_value_id);
  }
  summary.cheapest_sticker_id = ref(summary.cheapest_sticker_id);
  const decision = out.decision;
  if (decision.selected_id) decision.selected_id = ref(decision.selected_id);
  if (decision.runner_up_id) decision.runner_up_id = ref(decision.runner_up_id);
  if (decision.comparable_sticker_id) decision.comparable_sticker_id = ref(decision.comparable_sticker_id);
  if (decision.tied_ids) decision.tied_ids = decision.tied_ids.map(ref);
  if (bytes(out) <= LIMIT) return out;

  omitted.push('fx_to_target', 'fx_source', 'total_base_quantity');
  for (const row of out.ranked_items) {
    delete row.fx_to_target;
    delete row.fx_source;
    delete row.total_base_quantity;
  }
  if (bytes(out) <= LIMIT) return out;

  // In a 30-way tie long decimal prices plus the identifier list can exceed the
  // budget. Keep both amount columns in ranked_items order, without re-rounding.
  out.amounts_by_rank = {
    sticker_price_target: out.ranked_items.map(row => row.sticker_price_target!),
    landed_total_target: out.ranked_items.map(row => row.landed_total_target!),
  };
  for (const row of out.ranked_items) {
    delete row.sticker_price_target;
    delete row.landed_total_target;
  }
  omitted.push('row prices moved to amounts_by_rank in ranked_items order');
  return out;
}
