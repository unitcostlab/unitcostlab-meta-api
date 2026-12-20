// Offline import only. No raw copy, feedback, author fields, XML, cursors,
// customer IDs or ticket bodies belong in a monitor job or its report.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { parseOfferCopy } from '../tools/internal/landing/offer.js';
import { churn } from './churn.js';
import { subscriptions, tickets } from './churn-exports.js';
import { hackerNews, projectDiscussion, reddit, type Move } from './churn-discussion.js';
import { experiment } from './churn-ledger.js';
import { ads } from './ads.js';
import { replyOrigin } from './ads-archive.js';
import { capacityPlan } from './ads-capacity.js';
import { activeExport } from './ads-page.js';
import { graphArchive } from './ads-exports.js';
import { patents } from './patents.js';
import { projectOriginals } from './patents-originals.js';
import { limits, MonitorError, parse, snapshot } from './contracts.js';
import type { Prepared } from './source-projections.js';
import type { MonitorDefinition } from './types.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const id = z.string().regex(/^[\w.:/-]{1,48}$/);
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
const plain = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();

function ready(product: MonitorDefinition, input: Prepared['input']): Prepared {
  const envelope = { product: product.slug, input };
  if (Buffer.byteLength(JSON.stringify(envelope)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  snapshot(product, input);
  return envelope;
}

const body = z.string().trim().min(1).max(4096);
const cursor = z.string().min(1).max(2048).nullable();
const meta = z.strictObject({
  source: z.literal('meta-archive'), observed_at: instant, page_id: id, region: id, scope_id: id,
  status: z.literal('ALL'), since: instant, until: instant, window_days: z.number().int().min(1).max(30),
  pages: boundedArray(z.strictObject({
    cursor, next_cursor: cursor, total: z.number().int().nonnegative().safe().nullable(),
    data: boundedArray(z.object({
      id, page_id: id, ad_delivery_start_time: instant, ad_delivery_stop_time: instant.nullish(),
      video_id: id.nullish(), creative_id: id.nullish(), ad_creative_bodies: boundedArray(body, 8).nullish(),
    }), 100),
  }), 8, 1),
  comments: boundedArray(z.object({
    id: z.string().min(1).max(128), ad_id: id.optional(), video_id: id.optional(), created_time: instant, message: body.nullable(),
    object_id: id.optional(), reply_origin: replyOrigin.optional(),
  }), 96).default([]),
  pilot: z.strictObject({ sku: id, region: id, commit_at: instant, currency: id,
    spend_minor: z.number().int().positive().safe(), copy: body }).optional(),
  capacity_plan: capacityPlan.optional(),
  service: boundedArray(z.strictObject({ sku: id, region: id, valid_from: instant, valid_until: instant,
    day_basis: z.enum(['calendar', 'business']), handling_max_days: z.number().int(), transit_max_days: z.number().int() }), 16).optional(),
});
export const archiveOptions = meta.pick({ pilot: true, service: true, capacity_plan: true });

// Restrict day promises to unqualified delivery, not dispatch, business
// days, exclusions, estimates, ranges or multiple variants.
function deliveryDays(copy: string, draft = false) {
  const text = plain(copy).replace(/[.!。！]+$/u, '');
  if (/\b(?:not|no|never|may|estimate\w*|usually|from|only|selected|business|working|up to|except|if|over|minimum|eligible|members?)\b|不|仅|最快|预计|工作日|起送|除外|\?/u.test(text)) return;
  const pattern = /^(?:(?:delivery|delivered|arrives?) (?:in|within) (\d{1,2}|one|two|three) (?:calendar )?days?|(\d{1,2}|one|two|three)[ -]day delivery|(\d{1,2}|一|两|二|三)[天日]内?(?:送达|到货))$/u;
  const parts = draft ? [text] : text.split(/[!。！.]/u).map(s => s.trim());
  const hits = parts.map(s => pattern.exec(s)).filter(m => !!m);
  if (hits.length !== 1 || parts.some(s => !pattern.test(s) && /days?|[天日]|delivery|送达/u.test(s))) return;
  const match = hits[0]!;
  const duration = match[1] ?? match[2] ?? match[3]!;
  const n = /^\d/.test(duration) ? Number(duration) : (['one', '一'].includes(duration) ? 1 : ['two', '二', '两'].includes(duration) ? 2 : 3);
  return n >= 1 && n <= 30 ? n : undefined;
}

// Only a self-contained assertion can justify a comment link. A phrase
// inside a question, quotation, qualification or correction is not enough.
function assertion(text: string) {
  return plain(text).replace(/[.!。！]+$/u, '').trim();
}

function objection(message: string) {
  const text = assertion(message);
  // If a duration is stated, require a positive integer in one numbering
  // system. A bare topic or an ambiguous overdue payment is not a receipt.
  const arrival = /^(?:(?:it|(?:my|our|the|this) (?:order|parcel|package|delivery|shipment)) )?(?:arrived|was delivered|came)(?: (?:(?:1|one|a) day|(?:[2-9]|[1-9]\d|two|three) days))? late$/u;
  const delayed = /^(?:(?:my|our|the|this) )?(?:delivery|order|parcel|shipment|package) (?:was|is) (?:late|delayed)$/u;
  const received = /^(?:我的|我们的|这个|这次|这单)?(?:(?:包裹|物流|快递|订单|配送)(?:晚到|迟到|延迟送达|逾期送达|逾期)|晚到|延迟送达|逾期送达)了?(?:(?:[1-9]\d?|[一二两三四五六七八九]|[一二三四五六七八九]?十[一二三四五六七八九]?)天)?$/u;
  if (arrival.test(text) || delayed.test(text) || received.test(text)) return 'late_arrival';
  if (/^(?:(?:i was |we were |they )?charged (?:me |us )?(?:for )?shipping|(?:(?:i|we) )?paid for shipping|收了运费)$/u.test(text)) return 'shipping_fee';
  if (/^(?:(?:(?:my|the|our) )?(?:discount|coupon|code) (?:failed|did not work|didn't work|was rejected)|优惠码失效了?)$/u.test(text)) return 'discount_failed';
  if (/^(?:(?:i was |we were )?charged for returns|(?:(?:i|we) )?paid return shipping|退货收了运费)$/u.test(text)) return 'return_fee';
  if (/^(?:missing item|incomplete bundle|(?:my|the) bundle was incomplete|少发了)$/u.test(text)) return 'missing_item';
}

function copyAngles(copy: string) {
  const offer = parseOfferCopy(copy);
  const angles = [];
  if (offer.freeShipping && !offer.ambiguousShipping) angles.push('free_shipping');
  if (offer.discount && !offer.ambiguousDiscount && !/\b(?:no|not)\b/u.test(copy)) angles.push('discount');
  if (/\bfree returns\b|免费退货/u.test(copy) && !/\b(?:no|not)\b|不支持/u.test(copy)) angles.push('free_returns');
  if (/\bbundle\b|组合装/u.test(copy)) angles.push('bundle');
  return angles;
}

function projectReplies(rows: z.output<typeof meta>['comments']) {
  const seen = new Map<string, string>();
  const comments = [];
  const unconfirmed_comment_ids: string[] = [];
  for (const c of rows) {
    const prior = seen.get(c.id);
    const key = digest([c.object_id, c.ad_id, c.video_id, Date.parse(c.created_time), c.message]);
    if (prior && prior !== key) throw new MonitorError(400, 'CONFLICTING_COMMENT');
    if (prior) continue;
    seen.set(c.id, key);
    const comment_id = digest(['comment', c.id]);
    const kind = c.message && objection(c.message);
    // Preserve only membership in the unconfirmed class. A future edit
    // cannot turn an earlier denial into independent positive evidence.
    if (!kind) { unconfirmed_comment_ids.push(comment_id); continue; }
    comments.push({ comment_id, ad_id: c.ad_id, video_id: c.video_id,
      ...(c.object_id && { object_ref: digest(['object', c.object_id]) }), reply_origin: c.reply_origin,
      posted_at: c.created_time, objection: kind });
  }
  return { comments, ...(unconfirmed_comment_ids.length && { unconfirmed_comment_ids }) };
}

function projectMarketing(value: unknown) {
  const batch = activeExport(value);
  let complete = batch.complete;
  const rows = batch.ads.map(({ bodies, ...ids }) => {
    const variants = [...new Set(bodies.map(plain))];
    const copy = variants.length === 1 ? variants[0]! : '';
    const angles = copyAngles(copy);
    const duration = deliveryDays(copy);
    if (duration) angles.push('delivery_' + duration + 'd');
    complete &&= !!copy && angles.length > 0;
    return { ...ids, status: 'active', angles };
  });
  return ready(ads, {
    mode: 'creative', platform: 'meta', advertiser_id: batch.page_id, region: batch.region,
    samples: [{ observed_at: batch.observed_at, complete, ads: rows, native_account: true,
      scope_id: 'account.' + digest([batch.account, batch.page_id, batch.region]), ...projectReplies(batch.comments) }],
  });
}

function projectArchive(s: z.output<typeof meta>) {
  const rows = new Map<string, Record<string, unknown>>();
  const cursors = new Set<string | null>();
  let next: string | null = null;
  const total = s.pages[0]!.total;
  let complete = total !== null;
  for (const page of s.pages) {
    if (page.cursor !== next || cursors.has(page.cursor)) throw new MonitorError(400, 'BROKEN_PAGE_CHAIN');
    cursors.add(page.cursor);
    next = page.next_cursor;
    complete &&= page.total === total;
    for (const ad of page.data) {
      if (ad.page_id !== s.page_id) throw new MonitorError(400, 'AD_SCOPE_MISMATCH');
      const bodies = [...new Set(ad.ad_creative_bodies?.map(plain))];
      complete &&= bodies.length === 1;
      const copy = bodies.length === 1 ? bodies[0]! : '';
      const angles = copyAngles(copy);
      const row = { ad_id: ad.id, video_id: ad.video_id ?? undefined, creative_id: ad.creative_id ?? undefined,
        body_id: digest(bodies), started_at: new Date(ad.ad_delivery_start_time).toISOString(),
        ended_at: ad.ad_delivery_stop_time ? new Date(ad.ad_delivery_stop_time).toISOString() : undefined,
        delivery_days: deliveryDays(copy), angles };
      if (rows.has(ad.id) && JSON.stringify(rows.get(ad.id)) !== JSON.stringify(row)) throw new MonitorError(400, 'CONFLICTING_AD');
      rows.set(ad.id, row);
      if (rows.size > 192) throw new MonitorError(400, 'AD_LIMIT');
    }
  }
  complete &&= next === null && total === rows.size;
  const { page_id, region, window_days, since, until, observed_at, scope_id, service } = s;
  const { copy, ...pilot } = s.pilot ?? { copy: '' };
  return ready(ads, {
    mode: 'archive', platform: 'meta', advertiser_id: page_id, region, window_days,
    ...(s.pilot && { pilot: { ...pilot, delivery_days: deliveryDays(copy, true) } }),
    samples: [{ observed_at, page_id, region, scope_id, since, until, complete, total,
      ads: [...rows.values()], ...projectReplies(s.comments),
      service, capacity_plan: s.capacity_plan }],
  });
}

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9._-]{0,47}$/);
// Display names are entered once per product pair. Do not rewrite a
// customer's sentence, infer a marketing name, or fuzzy-match editions.
const productName = z.string().max(96).transform(plain).pipe(
  z.string().max(48).regex(/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u));
const remoteId = z.union([z.string().trim().min(1).max(128), z.number().int().safe().positive()]).transform(String);
const epoch = z.number().int().min(1).max(253_402_300_799).transform(v => new Date(v * 1000).toISOString());
const reviewItems = boundedArray(z.object({
  id: remoteId, productUrl: z.string().max(512), switchedFrom: boundedArray(z.object({ slug }), 10).nullish(),
  switchingReasons: body.nullish(), incentivized: z.boolean().nullish(), createdUtc: epoch.nullish(),
}), 50);
const switchInput = z.strictObject({
  source: z.literal('switch-ledger'), observed_at: instant, products: z.tuple([productName, productName]),
  billing_ids: z.tuple([id.nullable(), id.nullable()]).optional(),
  lookback_days: z.number().int().min(1).max(90).optional(), join_days: z.number().int().min(0).max(30).optional(),
  pilot: experiment.optional(),
  subscriptions: subscriptions.optional(), tickets: tickets.optional(),
  reddit: reddit.optional(), hacker_news: hackerNews.optional(), reviews: reviewItems.optional(),
  capterra: z.object({ data: z.object({ items: reviewItems }), error: z.never().nullish(), success: z.literal(true).optional() }).optional(),
}).refine(s => !(s.reviews && s.capterra) && (s.subscriptions || s.tickets || s.reviews || s.capterra || s.reddit || s.hacker_news));

// Reasons are complete complements of the movement verb. In particular,
// another event may never be absorbed into a free-form "because ..." tail.
function reason(text: string): Move['reason'] {
  const value = assertion(text);
  const prices = /^(?:(?:(?:the|a|an|their|its|high|higher|low|lower|rising|better|increased) )?(?:prices?|pricing|costs?|fees?)(?: (?:doubled|rose|increased|went up|was too high|hikes?|increase))?|(?:it was |it is )?(?:too expensive|expensive|too costly|cheaper|more affordable)|价格(?:翻倍|上涨|太高)?|太贵了?)$/u;
  if (prices.test(value)) return 'price';
  if (/^(?:(?:(?:poor|frequent|repeated) )?(?:reliability|outages?|downtime|crashes)|(?:it was )?unreliable|宕机|故障)$/u.test(value)) return 'reliability';
  if (/^(?:(?:(?:missing|better) )?(?:integrations?|connectors?)|集成)$/u.test(value)) return 'integration';
  if (/^(?:exports?|data export|导出)$/u.test(value)) return 'export';
  if (/^(?:(?:(?:missing|better) )?(?:features?|functionality)|功能)$/u.test(value)) return 'features';
  if (/^(?:(?:(?:poor|bad|slow|better) )?(?:support|customer service|customer support)|客服(?:太慢)?)$/u.test(value)) return 'support';
  if (/^(?:(?:poor )?usability|(?:it was )?(?:hard to use|too complex)|难用)$/u.test(value)) return 'usability';
  return null;
}

// A second unparsed first-person migration statement has no direction
// or cause. Keep its timestamp so it can invalidate an earlier statement.
function needsRecheck(text: string, products: [string, string]) {
  const line = plain(text);
  return /\b(?:switched|moved|migrated|reverted|resubscribed|swapping back|switching back)\b|换回|换到|迁回|改回|回到|撤回/u.test(line) ||
    /^(?:(?:i|we)\b|我|更正|correction\b)/u.test(line) &&
      (/\b(?:back|returned|rejoined|stayed|cancelled|canceled)\b|撤销/u.test(line) || products.some(p => line.includes(p)));
}

// Accept a first-person completed statement, not a recommendation, quote,
// hypothetical, negated move or cancellation survey without a destination.
function readTicket(text: string, products: [string, string]): Move | undefined {
  const line = assertion(text);
  if (/[?？]|\b(?:not|never|would|might|if|didn't|haven't|back to|reverted)\b|还没|并未|没有|换回/u.test(line)) return;
  for (const from of [0, 1] as const) {
    const a = products[from], b = products[from === 0 ? 1 : 0];
    const complaint = ['i am unhappy with ' + a + ' because ', 'we are unhappy with ' + a + ' because ', '我对' + a + '不满,因为']
      .find(prefix => line.startsWith(prefix));
    if (complaint && !/\b(?:switched|moved|migrated)\b|换到/u.test(line)) {
      return { from, status: 'complaint', reason: reason(line.slice(complaint.length)), incentivized: false };
    }
    const declared = /^(?:i|we) (?:(?:have|already) )?(switched|moved|migrated|plan to switch|are considering switching|am considering switching) from /u.exec(line);
    const chinese = /^(?:我们|我)(已(?:经)?|打算|计划)从/u.exec(line);
    if (!declared && !chinese) continue;
    const marker = declared ? declared[0] + a + ' to ' + b : chinese![0] + a + '换到' + b;
    if (!line.startsWith(marker)) continue;
    const tail = line.slice(marker.length);
    const cause = /^(?: because (?:of )?| due to |,?因为)(.+)$/u.exec(tail);
    if (tail && !cause) continue;
    const trigger = cause ? reason(cause[1]!) : null;
    if (cause && !trigger) return;
    const done = declared ? ['switched', 'moved', 'migrated'].includes(declared[1]!) : chinese![1]!.startsWith('已');
    return { from, status: done ? 'switched' : 'considering', reason: trigger,
      incentivized: /\b(?:incentivized|sponsored|gift card|paid review|rewarded)\b|有偿|礼品卡/u.test(line) };
  }
}

function projectSwitch(s: z.output<typeof switchInput>) {
  const { products, observed_at, pilot, join_days, lookback_days } = s;
  const billing = s.billing_ids ?? products;
  if (billing[0] === billing[1]) throw new MonitorError(400, 'AMBIGUOUS_BILLING_PRODUCTS');
  const feedback = new Map([['too_expensive', 'price'], ['customer_service', 'support'],
    ['missing_features', 'features'], ['too_complex', 'usability']]);
  const subscriptions = [];
  let unrelated_subscriptions = 0;
  for (const r of s.subscriptions?.data ?? []) {
    // Cancellation feedback belongs to the subscription. Several prices
    // for one product still represent one case, a bundle cannot be split.
    const sources = new Set(r.items.data.map(item => item.price.product));
    const source = r.items.data[0]!.price.product;
    if (s.subscriptions?.native && s.billing_ids && !billing.some(id => id && sources.has(id))) {
      unrelated_subscriptions++;
      continue;
    }
    if (sources.size !== 1) throw new MonitorError(400, 'AMBIGUOUS_SUBSCRIPTION_PRODUCTS');
    const product = billing.indexOf(source);
    if (product < 0) throw new MonitorError(400, 'SUBSCRIPTION_PRODUCT_MISMATCH');
    const detail = r.cancellation_details;
    subscriptions.push({
      subscription: digest(['subscription', r.id]), workspace: digest(['workspace', r.customer]), product,
      ended_at: r.ended_at ?? null, canceled: r.status === 'canceled',
      feedback: detail?.reason === 'cancellation_requested' ? feedback.get(detail.feedback ?? '') ?? null : null,
    });
  }
  if (unrelated_subscriptions && !subscriptions.length) throw new MonitorError(400, 'SUBSCRIPTION_PRODUCT_MISMATCH');
  const tickets = [];
  const pending = [];
  for (const t of s.tickets?.data ?? []) {
    const move = readTicket(t.body, products);
    const ref = { ticket: digest(['ticket', t.id]), workspace: digest(['workspace', t.customer]), created_at: t.created_at };
    if (move) tickets.push({ ...ref, text_id: digest(plain(t.body).replace(/[\p{P}\s]+/gu, '')), ...move });
    else if (needsRecheck(t.body, products)) pending.push(ref);
  }
  const discussion = projectDiscussion(s, readTicket, needsRecheck);
  const reviews = (s.reviews ?? s.capterra?.data.items)?.map(r => {
    const match = /^https:\/\/(?:www\.)?capterra\.com\/p\/(\d+)\/([\w-]+)(?:[/?#]|$)/i.exec(r.productUrl);
    const product = match?.[2]?.toLowerCase();
    if (!product || !products.includes(product)) throw new MonitorError(400, 'PRODUCT_MISMATCH');
    if (r.createdUtc && Date.parse(r.createdUtc) > Date.parse(observed_at)) throw new MonitorError(400, 'FUTURE_REVIEW');
    const cause = r.switchingReasons && reason(r.switchingReasons);
    return { source: 'capterra', id: digest(['capterra', match![1], r.id]), product, switchedFrom: r.switchedFrom,
      created_at: r.createdUtc ?? undefined, incentivized: r.incentivized, reason_tags: cause ? [cause] : [] };
  });
  const complete = s.subscriptions?.has_more === false && !s.subscriptions.sandbox && s.tickets?.has_more === false;
  const unclassified_tickets = (s.tickets?.data.length ?? 0) - tickets.length;
  const records = s.tickets || s.subscriptions || pilot
    ? { ledger: { pair: products, subscriptions, tickets, unclassified_tickets,
      ...(unrelated_subscriptions && { unrelated_subscriptions }), ...(pending.length && { pending }) }, complete } : {};
  return ready(churn, { products, pilot, join_days, lookback_days, samples: [{ observed_at, reviews, discussion, ...records }] });
}

export function projectLocalEvidence(value: unknown): Prepared | undefined {
  if (!value || typeof value !== 'object' || !('source' in value)) return;
  switch (value.source) {
    case 'public-originals': return ready(patents, projectOriginals(value));
    case 'switch-ledger': return projectSwitch(parse(switchInput, value));
    case 'meta-archive': return 'ad_export' in value ? projectMarketing(value) : projectArchive(parse(meta, graphArchive(value)));
    default: return;
  }
}
