import { LocatorCandidate } from './locator.types.js';

/** Failure classification categories */
export type FailureCategory =
  | 'locator_issue'
  | 'timing_issue'
  | 'assertion_mismatch'
  | 'test_data_issue'
  | 'real_app_bug'
  | 'network_error'
  | 'auth_issue'
  | 'unknown';

/** Result of failure analysis */
export interface FailureAnalysis {
  category: FailureCategory;
  confidence: number;
  reason: string;
  rawError: string;
  suggestedAction: HealingAction;
  requiresHumanReview: boolean;
}

export type HealingAction =
  | 'replace_locator'
  | 'improve_wait'
  | 'flag_human'
  | 'skip'
  | 'none';

/** A single healing attempt record */
export interface HealingAttempt {
  timestamp: string;
  testFile: string;
  stepDescription: string;
  failureCategory: FailureCategory;
  originalLocator: string;
  replacementCandidate: LocatorCandidate | null;
  confidenceScore: number;
  patchApplied: boolean;
  patchDiff: string;
  outcome: 'success' | 'failed' | 'skipped' | 'awaiting_human';
  attemptNumber: number;
}

/** Full healing log file schema */
export interface HealingLog {
  version: string;
  maxAttemptsPerStep: number;
  confidenceThreshold: number;
  entries: HealingAttempt[];
}

/** 7-component confidence model for a healing candidate */
export interface HealingConfidence {
  semanticMatch: number;      // 0-1: same role/testId/tag?
  attributeMatch: number;     // 0-1: shared key attributes?
  structureMatch: number;     // 0-1: same DOM position?
  contextMatch: number;       // 0-1: same parent/sibling context?
  visibilityScore: number;    // 0-1: element visible?
  uniquenessScore: number;    // 0-1: locator unique?
  actionabilityScore: number; // 0-1: element interactive?
  composite: number;          // weighted average (0-1)
}

/** Record of a single healing attempt */
export interface HealingAttemptRecord {
  attemptNumber: number;
  timestamp: string;
  specFile: string;
  testName: string;
  originalLocator: string;
  selectedLocatorExpression?: string;
  confidence: HealingConfidence;
  action: 'patched' | 'skipped_low_confidence' | 'max_attempts_reached' | 'not_healable';
  diff?: string;
  rerunResult?: 'passed' | 'failed';
}

/** Summary of healing across multiple failures */
export interface HealingSession {
  specFile: string;
  startTime: string;
  endTime?: string;
  attempts: HealingAttemptRecord[];
  totalHealed: number;
  totalSkipped: number;
  totalFailed: number;
}

/** Configuration guardrails for the healing engine */
export interface HealingGuardrails {
  maxAttemptsPerStep: number;          // default: 3
  maxHealingsPerRun: number;           // default: 10
  confidenceThreshold: number;         // default: 0.85
  requireApprovalForCritical: boolean; // default: false
  neverHealCategories: string[];       // categories that can NEVER be healed
}

/** Default guardrails configuration */
export const DEFAULT_GUARDRAILS: HealingGuardrails = {
  maxAttemptsPerStep: 3,
  maxHealingsPerRun: 10,
  confidenceThreshold: 0.85,
  requireApprovalForCritical: false,
  neverHealCategories: [
    'assertion_mismatch',
    'test_data_issue',
    'real_app_bug',
    'network_error',
    'auth_issue',
  ],
};
