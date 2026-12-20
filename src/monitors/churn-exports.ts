// Local only. Discard expanded Stripe objects and Zendesk user profiles as
// soon as their keys have been checked. Never join on names or email.
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { MonitorError } from './contracts.js';

const remoteId = z.union([z.string().trim().min(1).max(128), z.number().int().safe().positive()]).transform(String);
const product = z.string().regex(/^[\w.:/-]{1,48}$/);
const epoch = z.number().int().min(1).max(253_402_300_799).transform(v => new Date(v * 1000).toISOString());
const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const text = z.string().trim().min(1).max(4096);
const upstream = {
  error: z.never().nullish(), success: z.literal(true).optional(),
  truncated: z.literal(false).optional(), partial: z.literal(false).optional(),
};
const subscription = z.object({
  id: remoteId, object: z.literal('subscription').optional(), livemode: z.boolean().optional(),
  customer: z.union([remoteId, z.object({ object: z.literal('customer'), id: remoteId, deleted: z.literal(false).optional() }).transform(c => c.id)]),
  status: z.enum(['active', 'trialing', 'past_due', 'unpaid', 'paused', 'incomplete', 'incomplete_expired', 'canceled']),
  ended_at: epoch.nullish(), cancellation_details: z.object({
    feedback: z.string().max(80).nullish(), reason: z.string().max(80).nullish(),
  }).nullish(),
  items: z.object({
    object: z.literal('list').optional(), has_more: z.literal(false),
    data: boundedArray(z.object({
      object: z.literal('subscription_item').optional(), subscription: remoteId.optional(),
      price: z.object({
        object: z.literal('price').optional(),
        product: z.union([product, z.object({ object: z.literal('product'), id: product }).transform(p => p.id)]),
      }),
    }), 16, 1),
  }),
}).refine(s => s.items.data.every(item => !item.subscription || item.subscription === s.id));
const list = z.object({
  ...upstream, object: z.literal('list').optional(), url: z.literal('/v1/subscriptions').optional(),
  has_more: z.boolean(), data: boundedArray(subscription, 96),
  starting_after: z.never().nullish(), ending_before: z.never().nullish(),
}).refine(s => !!s.object === !!s.url);
const pages = z.strictObject({
  pages: boundedArray(z.strictObject({ starting_after: remoteId.nullable(), response: list }), 8, 1),
});

export const subscriptions = z.union([pages, list]).transform(source => {
  const batch = 'pages' in source ? source.pages : [{ starting_after: null, response: source }];
  const data: z.output<typeof subscription>[] = [];
  const seen = new Set<string>();
  let after: string | null = null;
  let has_more = true;
  let live: boolean | undefined;
  for (const page of batch) {
    const rows = page.response.data;
    if (!has_more || after !== page.starting_after || (page.response.has_more && !rows.length)) {
      throw new MonitorError(400, 'BROKEN_SUBSCRIPTION_CHAIN');
    }
    if (rows.length + data.length > 96) throw new MonitorError(413, 'SUBSCRIPTION_LIMIT');
    for (const row of rows) {
      if (seen.has(row.id)) throw new MonitorError(400, 'DUPLICATE_SUBSCRIPTION');
      seen.add(row.id);
      if (row.livemode !== undefined) {
        if (live !== undefined && live !== row.livemode) throw new MonitorError(400, 'MIXED_STRIPE_MODES');
        live = row.livemode;
      }
      data.push(row);
    }
    after = rows.at(-1)?.id ?? null;
    has_more = page.response.has_more;
  }
  return { data, has_more, sandbox: live === false,
    native: batch.every(page => page.response.object === 'list' && page.response.url === '/v1/subscriptions') };
});

const prepared = z.strictObject({
  has_more: z.boolean(), data: boundedArray(z.object({
    id: remoteId, customer: remoteId, created_at: instant, body: text,
  }), 96),
});
const link = z.string().min(1).max(4096).nullable();
const threadExport = z.strictObject({
  ticket_id: remoteId,
  response: z.object({
    ...upstream, count: z.number().int().nonnegative().safe(), previous_page: link, next_page: link,
    comments: boundedArray(z.object({
      id: remoteId, author_id: remoteId, public: z.boolean(), created_at: instant, body: text,
    }), 96, 1),
  }),
});
const zendesk = z.object({
  ...upstream, count: z.number().int().nonnegative().safe(), previous_page: link, next_page: link,
  tickets: boundedArray(z.object({
    id: remoteId, requester_id: remoteId, submitter_id: remoteId,
    description: text, created_at: instant, updated_at: instant, is_public: z.literal(true).optional(),
  }), 96),
  users: boundedArray(z.object({
    id: remoteId, role: z.enum(['end-user', 'agent', 'admin']), external_id: remoteId.nullish(),
  }), 192),
  comment_exports: boundedArray(threadExport, 96).default([]),
}).transform(page => {
  const users = new Map(page.users.map(u => [u.id, u]));
  const bindings = new Map<string, string>();
  const threads = new Map(page.comment_exports.map(row => [row.ticket_id, row.response]));
  if (threads.size !== page.comment_exports.length || new Set(page.tickets.map(t => t.id)).size !== page.tickets.length) {
    throw new MonitorError(400, 'CHECK_TICKET_THREAD');
  }
  if (users.size !== page.users.length) throw new MonitorError(400, 'AMBIGUOUS_CUSTOMER_LINK');
  // The tickets endpoint provides the opening description only. A later
  // edit or reply requires the full inbound conversation before spending.
  let incomplete = !!page.next_page || !!page.previous_page || page.count !== page.tickets.length;
  const data = [];
  const seen = new Set<string>();
  let size = 0;
  for (const t of page.tickets) {
    const user = users.get(t.requester_id);
    if (!user?.external_id || user.role !== 'end-user' || t.requester_id !== t.submitter_id) {
      throw new MonitorError(400, 'CHECK_REQUESTER_IDENTITY');
    }
    const customer = user.external_id;
    if (bindings.has(customer) && bindings.get(customer) !== user.id) throw new MonitorError(400, 'AMBIGUOUS_CUSTOMER_LINK');
    bindings.set(customer, user.id);
    const thread = threads.get(t.id);
    threads.delete(t.id);
    size += thread?.comments.length ?? 1;
    if (size > 96) throw new MonitorError(413, 'TICKET_MESSAGE_LIMIT');
    data.push({ id: t.id, customer, created_at: t.created_at, body: t.description });
    if (!thread) {
      incomplete ||= Date.parse(t.updated_at) !== Date.parse(t.created_at);
      continue;
    }
    const rows = thread.comments.toSorted((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    const first = rows[0]!;
    if (!first.public || first.author_id !== t.requester_id || Date.parse(first.created_at) !== Date.parse(t.created_at) ||
        first.body !== t.description) throw new MonitorError(400, 'CHECK_TICKET_THREAD');
    incomplete ||= !!thread.previous_page || !!thread.next_page || rows.length !== thread.count;
    for (const c of rows) {
      if (seen.has(c.id) || Date.parse(c.created_at) > Date.parse(t.updated_at)) throw new MonitorError(400, 'CHECK_TICKET_THREAD');
      seen.add(c.id);
      if (c !== first && c.author_id === t.requester_id && c.public) {
        data.push({ id: 'reply.' + c.id, customer, created_at: c.created_at, body: c.body });
      }
    }
  }
  if (threads.size) throw new MonitorError(400, 'CHECK_TICKET_THREAD');
  return { data, has_more: incomplete };
});
export const tickets = z.union([prepared, zendesk]);
