import { z } from 'zod';
import { parseOfferCopy } from './offer.js';

const cue = /^(?:(\d{2}):)?([0-5]\d):([0-5]\d)[,.](\d{3})\s+-->\s+(?:(\d{2}):)?([0-5]\d):([0-5]\d)[,.](\d{3})(?:\s+.*)?$/;
const seconds = (m: RegExpExecArray, i: number) =>
  Number(m[i] ?? 0) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]) + Number(m[i + 3]) / 1000;

export const captions = z.string().min(12).max(48000).describe('WebVTT or SRT. Up to 500 cues, 20 coupon mentions.').transform((raw, ctx) => {
  const mentions: { code: string; at_seconds: number }[] = [];
  const blocks = raw.trim().replace(/\r\n?/g, '\n').split(/\n\n+/);
  const fail = (message: string) => { ctx.addIssue({ code: 'custom', message }); return z.NEVER; };
  if (blocks.length > 501) return fail('Too many caption cues.');
  for (const [i, block] of blocks.entries()) {
    if (!i && /^WEBVTT(?:[ \t].*)?$/.test(block)) continue;
    const lines = block.split('\n');
    const j = lines[0]!.includes('-->') ? 0 : 1;
    const match = cue.exec(lines[j]?.trim() ?? '');
    if (!match || !lines[j + 1]) return fail('Check timing and text in cue ' + i);
    const at_seconds = seconds(match, 1);
    const end = seconds(match, 5);
    if (at_seconds >= end || end > 86400) return fail('Check cue interval ' + i);
    const text = lines.slice(j + 1).join(' ').replace(/<[^>]{1,100}>/g, '');
    const codes = parseOfferCopy(text).codes;
    if (codes.length >= 10 || mentions.length + codes.length > 20) return fail('Split long coupon lists before checking.');
    for (const code of codes) mentions.push({ code, at_seconds });
  }
  return mentions.length ? mentions : fail('No unambiguous coupon cue was found.');
});
