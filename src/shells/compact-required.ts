// A closed object with N declared keys and all N required has exactly N keys.
// This saves the second copy of the names without permitting any omissions.
// Leave open objects and objects with pattern-based keys alone.
export function compactRequired(value: Record<string, unknown>): Record<string, unknown> {
  if (value.type !== 'object' || value.additionalProperties !== false || value.patternProperties ||
    value.minProperties !== undefined || !Array.isArray(value.required) || !value.required.length || !value.properties) return value;
  const names = Object.keys(value.properties);
  const { required, ...rest } = value;
  const fields = new Set(required);
  const optional = names.filter(k => !fields.has(k));
  if (fields.size !== required.length || fields.size + optional.length !== names.length) return value;
  if (optional.length === 0) return { ...rest, minProperties: names.length };
  // If the only optional key is supplied, it cannot stand in for a required
  // key. Use the conditional only for long key lists and never overwrite one.
  if (optional.length !== 1 || 'if' in value || 'then' in value || 'else' in value) return value;
  const guard = { minProperties: fields.size, if: { required: optional }, then: { minProperties: names.length } };
  return JSON.stringify(guard).length < JSON.stringify({ required }).length ? { ...rest, ...guard } : value;
}

// Singletons and homogeneous enumerations imply their type. String lengths
// and numeric bounds apply only to instances of their respective JSON types.
// Retain each alternative when a keyword can affect both branches.
export function compactResponseScalar(value: Record<string, unknown>): Record<string, unknown> {
  const { type, enum: choices, anyOf } = value;
  if ((type === 'string' || type === 'number' || type === 'boolean') &&
    (typeof value.const === type || (Array.isArray(choices) && choices.every(item => typeof item === type)))) {
    const { type: _type, ...rest } = value;
    return rest;
  }
  if (!Array.isArray(anyOf) || anyOf.length !== 2 ||
      Object.keys(value).some(key => !['anyOf', 'default', 'description'].includes(key))) return value;
  const text = anyOf.find(x => x?.type === 'string');
  const number = anyOf.find(x => x?.type === 'integer' || x?.type === 'number');
  const nil = anyOf.find(x => x?.type === 'null');
  if ((text && !Object.keys(text).every(k => ['type', 'minLength', 'maxLength', 'pattern'].includes(k))) ||
      (number && !Object.keys(number).every(k => ['type', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'].includes(k))) ||
      (nil && Object.keys(nil).length !== 1)) return value;
  const a = text ?? number;
  const b = nil ?? number;
  if (!a || !b || a === b) return value;
  const { anyOf: _anyOf, ...meta } = value;
  return { ...meta, ...a, ...b, type: [a.type, b.type] };
}
