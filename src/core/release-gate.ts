import { z } from 'zod';

/** Stable routing fields. Each product adds its own evidence and remediation. */
export const ReleaseDecisionSchema = z.object({
  release_gate: z.object({
    decision: z.enum(['PASS', 'REVIEW', 'BLOCK']).describe(
      'PASS clears the supplied checks only. REVIEW needs evidence or human review. BLOCK requires a correction before release.',
    ),
    reason_codes: z.array(z.string().min(1)).describe('Machine-readable reasons for this decision.'),
  }).passthrough().refine(({ decision, reason_codes }) =>
    (decision === 'PASS') === (reason_codes.length === 0) && new Set(reason_codes).size === reason_codes.length,
  'Return unique reasons for BLOCK and REVIEW, and no reasons for PASS.'),
  verdict: z.string().describe('Domain-specific screening result. Automate from release_gate.decision.'),
  risk_level: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  meta: z.object({
    rules_version: z.string().min(1),
    as_of_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }).passthrough(),
}).passthrough();

export type ReleaseGate = z.infer<typeof ReleaseDecisionSchema>['release_gate'];

export const ReleaseFindingSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(['INFO', 'MEDIUM', 'HIGH', 'CRITICAL']),
  message: z.string().optional(),
}).passthrough();

export function releaseGate(decision: ReleaseGate['decision'], codes: readonly string[]): ReleaseGate {
  return { decision, reason_codes: [...new Set(codes)] };
}
