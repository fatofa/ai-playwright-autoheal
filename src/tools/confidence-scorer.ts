/**
 * Confidence Scorer
 * Pure functions implementing the 7-component confidence model for healing candidates.
 * No external dependencies — only types.
 */
import type { ElementInfo, ScoredLocator } from '../types/locator.types.js';
import type { HealingConfidence } from '../types/healing.types.js';

/** Compute semantic similarity between original and candidate element */
export function computeSemanticSimilarity(original: ElementInfo, candidate: ElementInfo): number {
  let score = 0;
  // Same tag: +0.3
  if (original.tagName === candidate.tagName) score += 0.3;
  // Same role: +0.3
  if (original.role && candidate.role && original.role === candidate.role) score += 0.3;
  // testId prefix match: +0.2
  if (original.testId && candidate.testId) {
    const origPrefix = original.testId.split('-')[0];
    const candPrefix = candidate.testId.split('-')[0];
    if (origPrefix === candPrefix) score += 0.2;
  }
  // Same type attribute: +0.2
  if (original.type && candidate.type && original.type === candidate.type) score += 0.2;
  // Normalize: factors always sum to 1.0 (0.3+0.3+0.2+0.2)
  return Math.min(1, score);
}

/** Compute attribute overlap between original and candidate */
export function computeAttributeOverlap(original: ElementInfo, candidate: ElementInfo): number {
  // Key attributes to compare
  const keys: Array<keyof ElementInfo> = ['id', 'name', 'type', 'role', 'ariaLabel', 'testId'];
  let shared = 0;
  let total = 0;

  for (const key of keys) {
    const origVal = original[key];
    const candVal = candidate[key];
    const hasOrig = origVal !== undefined && origVal !== null && origVal !== '';
    const hasCand = candVal !== undefined && candVal !== null && candVal !== '';
    if (hasOrig || hasCand) {
      total++;
      if (hasOrig && hasCand && origVal === candVal) shared++;
    }
  }

  return total === 0 ? 0 : shared / total;
}

/** Compute structural similarity based on DOM position */
export function computeStructuralSimilarity(original: ElementInfo, candidate: ElementInfo): number {
  let score = 0;
  // Same parent tag: +0.5
  if (original.parentInfo && candidate.parentInfo &&
      original.parentInfo.tagName === candidate.parentInfo.tagName) {
    score += 0.5;
  }
  // Child index within 2 positions: +0.3
  if (Math.abs(original.childIndex - candidate.childIndex) <= 2) {
    score += 0.3;
  }
  // Similar sibling count (within 2): +0.2
  if (Math.abs(original.siblings - candidate.siblings) <= 2) {
    score += 0.2;
  }
  return Math.min(1, score);
}

/** Compute context similarity based on parent/sibling info */
export function computeContextSimilarity(original: ElementInfo, candidate: ElementInfo): number {
  if (!original.parentInfo || !candidate.parentInfo) return 0;
  let score = 0;
  // Same parent role: +0.5
  if (original.parentInfo.role && candidate.parentInfo.role &&
      original.parentInfo.role === candidate.parentInfo.role) {
    score += 0.5;
  }
  // Same parent id: +0.5
  if (original.parentInfo.id && candidate.parentInfo.id &&
      original.parentInfo.id === candidate.parentInfo.id) {
    score += 0.5;
  }
  return Math.min(1, score);
}

/**
 * Compute full 7-component healing confidence.
 * @param original - ElementInfo of the broken element (inferred from error context)
 * @param candidate - ElementInfo of the replacement candidate
 * @param candidateLocator - ScoredLocator for the candidate
 * @param memoryBonus - 0.05 if this locator was previously successful, else 0
 */
export function computeHealingConfidence(
  original: ElementInfo,
  candidate: ElementInfo,
  candidateLocator: ScoredLocator,
  memoryBonus = 0
): HealingConfidence {
  const weights = {
    semanticMatch: 0.20,
    attributeMatch: 0.20,
    structureMatch: 0.10,
    contextMatch: 0.10,
    visibilityScore: 0.10,
    uniquenessScore: 0.15,
    actionabilityScore: 0.15,
  };

  const scores: Omit<HealingConfidence, 'composite'> = {
    semanticMatch: computeSemanticSimilarity(original, candidate),
    attributeMatch: computeAttributeOverlap(original, candidate),
    structureMatch: computeStructuralSimilarity(original, candidate),
    contextMatch: computeContextSimilarity(original, candidate),
    visibilityScore: candidateLocator.scores.visibility,
    uniquenessScore: candidateLocator.scores.uniqueness,
    actionabilityScore: candidateLocator.scores.actionability,
  };

  const raw = Object.entries(weights).reduce(
    (sum, [key, weight]) => sum + scores[key as keyof typeof scores] * weight,
    0
  );

  return {
    ...scores,
    composite: Math.min(1, Math.max(0, raw + memoryBonus)),
  };
}
