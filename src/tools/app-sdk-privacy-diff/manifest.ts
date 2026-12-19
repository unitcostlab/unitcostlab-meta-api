import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { expectInput, InputIssue, readObject, record } from './dependencies.js';

const invalid = 'Supply a PrivacyInfo.xcprivacy dictionary in standard XML plist or plutil JSON.';
const appleDoctype = /^\s*plist\s+PUBLIC\s+["']-\/\/Apple\/\/DTD PLIST 1\.0\/\/EN["']\s+["']https?:\/\/www\.apple\.com\/DTDs\/PropertyList-1\.0\.dtd["']\s*$/;
const allowedTags = new Set(['plist', 'array', 'dict', 'key', 'string', 'true', 'false']);

interface Element {
  tag: string;
  text: string;
  children: Array<{ tag: string; value: unknown }>;
}

// Saxes parses the document in memory. It does not resolve the plist DTD.
// Only the plist types used by Apple privacy manifests are accepted here.
function parsePlist(text: string): Record<string, unknown> {
  const parser = new SaxesParser();
  const stack: Element[] = [];
  let count = 0;
  let root: unknown;
  parser.on('error', () => { throw new InputIssue(invalid); });
  parser.on('doctype', (d) => expectInput(appleDoctype.test(d), invalid));
  parser.on('opentag', ({ name, attributes }) => {
    expectInput(++count <= 1200 && stack.length < 10 && allowedTags.has(name), invalid);
    expectInput(stack.length ? name !== 'plist' : name === 'plist', invalid);
    expectInput(Object.keys(attributes).every((key) => name === 'plist' && key === 'version' && attributes[key] === '1.0'), invalid);
    stack.push({ tag: name, text: '', children: [] });
  });
  const append = (value: string) => {
    const node = stack.at(-1);
    if (node) node.text += value;
  };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    const node = stack.pop();
    expectInput(node, invalid);
    const { children, tag } = node;
    const string = tag === 'key' || tag === 'string';
    expectInput(string || !node.text.trim(), invalid);
    let value: unknown;
    if (tag === 'plist') {
      expectInput(children.length === 1 && children[0]?.tag === 'dict', invalid);
      root = children[0].value;
      return;
    }
    if (tag === 'dict') {
      const dict: Record<string, unknown> = Object.create(null);
      for (let i = 0; i < children.length; i += 2) {
        const key = children[i];
        const item = children[i + 1];
        expectInput(key?.tag === 'key' && typeof key.value === 'string' && item && item.tag !== 'key', invalid);
        expectInput(!Object.hasOwn(dict, key.value), invalid);
        dict[key.value] = item.value;
      }
      value = dict;
    } else if (tag === 'array') {
      expectInput(children.every((x) => x.tag !== 'key'), invalid);
      value = children.map((x) => x.value);
    } else {
      expectInput(!children.length, invalid);
      value = string ? node.text : tag === 'true';
    }
    stack.at(-1)?.children.push({ tag, value });
  });
  parser.write(text).close();
  expectInput(record(root), invalid);
  return root;
}

const token = z.string().min(1).max(128);
const nativeManifest = z.object({
  NSPrivacyTracking: z.boolean().optional(),
  NSPrivacyTrackingDomains: z.array(z.string().max(255)).max(120).optional(),
  NSPrivacyAccessedAPITypes: z.array(z.object({
    NSPrivacyAccessedAPIType: token,
    NSPrivacyAccessedAPITypeReasons: z.array(token).max(24).default([]),
  }).strict()).max(40).default([]),
  NSPrivacyCollectedDataTypes: z.array(z.object({
    NSPrivacyCollectedDataType: token,
    NSPrivacyCollectedDataTypeLinked: z.boolean().optional(),
    NSPrivacyCollectedDataTypeTracking: z.boolean().optional(),
    NSPrivacyCollectedDataTypePurposes: z.array(token).max(12).default([]),
  }).strict()).max(80).default([]),
}).strict();

export interface PrivacyManifest {
  native: boolean;
  emptyApiList?: boolean;
  tracking?: boolean;
  domains?: string[];
  apis: Array<{ category: string; reasons?: string[] }>;
  data: Array<{ type: string; linked?: boolean; tracking?: boolean; purposes?: string[] }>;
}

export function parseManifest(raw: string): PrivacyManifest {
  const text = raw.trim();
  const obj = text.startsWith('<') ? parsePlist(text) : readObject(text, invalid);
  const result = nativeManifest.safeParse(obj);
  if (!result.success) {
    const path = result.error.issues[0]?.path.join('.');
    throw new InputIssue(invalid + (path ? ' Check ' + path + '.' : ' Check the four Apple top-level keys.'));
  }
  const plist = result.data;
  return {
    native: true,
    emptyApiList: Object.hasOwn(obj, 'NSPrivacyAccessedAPITypes') && !plist.NSPrivacyAccessedAPITypes.length,
    tracking: plist.NSPrivacyTracking,
    domains: plist.NSPrivacyTrackingDomains,
    apis: plist.NSPrivacyAccessedAPITypes.map((v) => ({
      category: v.NSPrivacyAccessedAPIType, reasons: v.NSPrivacyAccessedAPITypeReasons,
    })),
    data: plist.NSPrivacyCollectedDataTypes.map((v) => ({
      type: v.NSPrivacyCollectedDataType, linked: v.NSPrivacyCollectedDataTypeLinked,
      tracking: v.NSPrivacyCollectedDataTypeTracking, purposes: v.NSPrivacyCollectedDataTypePurposes,
    })),
  };
}
