import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { compactRequired } from '../src/shells/compact-required.js';

test('closed response schemas preserve every original field and reject same-sized substitutions', () => {
  const names = ['first_required_field', 'seconds_before_release', 'verified_amount_in_minor_units',
    'approved_change_count', 'verified_source_document', 'optional_position'];
  const properties = Object.fromEntries(names.map(k => [k, { type: 'integer' }]));
  const ajv = new AjvJsonSchemaValidator();
  const closed = { type: 'object', properties, additionalProperties: false, required: names };
  for (const required of [names, names.slice(0, -1), names.slice(0, -2)]) {
    const original = { ...closed, required };
    const compact = compactRequired(original);
    const full = ajv.getValidator(original as JsonSchemaType);
    const small = ajv.getValidator(compact as JsonSchemaType);
    assert.deepEqual(compact.properties, properties);
    if (required.length >= names.length - 1) assert.ok(JSON.stringify(compact).length < JSON.stringify(original).length);
    for (let mask = 0; mask < 1 << names.length; mask++) {
      const subset = Object.fromEntries(names.flatMap((k, i) => mask & (1 << i) ? [[k, i]] : []));
      for (const obj of [subset, { ...subset, extra: 1 }, { ...subset, [names[0]!]: false }]) {
        assert.equal(small(obj).valid, full(obj).valid, JSON.stringify(obj));
      }
    }
  }
  for (const schema of [
    { ...closed, additionalProperties: true }, { ...closed, minProperties: 2 },
    { ...closed, patternProperties: { '^x': { type: 'string' } } },
    { ...closed, required: ['undeclared'] }, { ...closed, required: [names[0], names[0]] },
  ]) assert.deepEqual(compactRequired(schema), schema);
});
