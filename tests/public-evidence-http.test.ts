import assert from 'node:assert/strict';
import net from 'node:net';
import { describe, it } from 'node:test';
import { isBlockedIpAddress, readBoundedText, safePublicFetch, UnsafeTargetError } from '../src/core/safe-http.js';

const address = '93.184.216.34';
const lookupFn = async () => [{ address }];

describe('Bounded public evidence for domain and storefront checks', () => {
  it('passes exactly the approved addresses into the actual dialer without resolving twice', async t => {
    let resolved = 0;
    let dialed = 0;
    const answers = [{ address }, { address: '2606:4700:4700::1111' }];
    t.mock.method(net, 'connect', (options: { host: string; lookup: net.LookupFunction }) => {
      assert.equal(options.host, 'store.example');
      const socket = new net.Socket();
      options.lookup(options.host, { all: true }, (err, result) => {
        assert.ifError(err);
        assert.deepEqual(result, answers.map(a => ({ ...a, family: net.isIP(a.address) })));
        dialed++;
      });
      // Stop the transport here. No DNS server or remote socket is used.
      queueMicrotask(() => socket.destroy(new Error('mock connection stopped')));
      return socket;
    });
    await assert.rejects(safePublicFetch('http://store.example/products.json', {
      lookupFn: async () => ++resolved === 1 ? answers : [{ address: '127.0.0.1' }],
    }), /fetch failed/);
    assert.equal(resolved, 1);
    assert.equal(dialed, 1);
  });

  it('rejects mixed public and non-public answers, including IPv6 aliases and mapped IPv4', async () => {
    for (const bad of [
      '0:0:0:0:0:0:0:1', '::ffff:7f00:1', '::ffff:169.254.169.254', 'fc00::f', 'fe80::1',
      '2001:db8::ff', '2002:7f00:1::', '10.0.1.2', '127.0.0.1', '169.254.169.254',
    ]) {
      assert.equal(isBlockedIpAddress(bad), true, bad);
      await assert.rejects(safePublicFetch('https://store.example', {
        lookupFn: async () => [{ address }, { address: bad }],
        fetchImpl: async () => assert.fail('mixed answers must not reach the request'),
      }), UnsafeTargetError);
    }
    assert.equal(isBlockedIpAddress('2606:4700:4700::1111'), false);
  });

  it('checks every hop, releases the previous stream and rejects redirects before changing source', async () => {
    for (const to of ['http://store.example/page', 'https://other.example/page', 'https://store.example/page']) {
      let cancelled = false;
      const hosts: string[] = [];
      const result = safePublicFetch('https://store.example/', {
        lookupFn: async host => {
          hosts.push(host);
          return [{ address: hosts.length === 1 ? address : '127.0.0.1' }];
        },
        allowRedirect: (from, next) => from.origin === next.origin,
        fetchImpl: async (_, opts) => {
          assert.equal(opts.redirect, 'manual');
          return new Response(new ReadableStream({ cancel() { cancelled = true; } }),
            { status: 302, headers: { location: to } });
        },
      });
      await assert.rejects(result, to.startsWith('https://other') ? /changed the requested data source/ : UnsafeTargetError);
      assert.equal(cancelled, true);
      assert.deepEqual(hosts, to.startsWith('https://store') ? ['store.example', 'store.example'] : ['store.example']);
    }
  });

  it('uses the same deadline for slow DNS and the response across redirects', async t => {
    const deadline = new AbortController();
    const timer = t.mock.method(AbortSignal, 'timeout', () => deadline.signal);
    let count = 0;
    const request = safePublicFetch('https://store.example', {
      timeoutMs: 500, lookupFn: async () => {
        if (++count === 1) return lookupFn();
        queueMicrotask(() => deadline.abort(new Error('test deadline')));
        return new Promise<never>(() => {});
      },
      fetchImpl: async (_, opts) => {
        assert.equal(opts.signal, deadline.signal);
        return new Response(null, { status: 307, headers: { location: '/next' } });
      },
    });
    await assert.rejects(request, /test deadline/);
    assert.equal(timer.mock.callCount(), 1);
    assert.equal(count, 2);
  });

  it('counts bytes across chunks, detects overflow, and cancels unread data', async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(Buffer.from('A')); c.enqueue(Buffer.from('中B')); },
      cancel() { cancelled = true; },
    });
    assert.deepEqual(await readBoundedText({ body: source }, 4), { text: 'A中', truncated: true });
    assert.ok(cancelled);
    assert.deepEqual(await readBoundedText(new Response('A中'), 4), { text: 'A中', truncated: false });
    const result = await safePublicFetch('https://store.example', {
      maxBytes: 4, lookupFn, fetchImpl: async () => new Response('12345'),
    });
    assert.equal(result.truncated, true);
    assert.equal(result.bodyText, '1234');
  });
});
