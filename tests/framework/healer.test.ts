/**
 * Healer Tests
 * Unit tests for confidence-scorer.ts — no browser required.
 */
import { test, expect } from '@playwright/test';
import {
  computeSemanticSimilarity,
  computeAttributeOverlap,
  computeStructuralSimilarity,
  computeContextSimilarity,
  computeHealingConfidence,
} from '../../src/tools/confidence-scorer.js';
import type { ElementInfo, ScoredLocator } from '../../src/types/locator.types.js';

function makeElement(overrides: Partial<ElementInfo> = {}): ElementInfo {
  return {
    tagName: 'button',
    role: 'button',
    isVisible: true,
    isEnabled: true,
    xpath: '/html/body/button',
    cssPath: 'button',
    attributes: {},
    childIndex: 0,
    siblings: 1,
    ...overrides,
  };
}

function makeLocator(overrides: Partial<ScoredLocator> = {}): ScoredLocator {
  return {
    strategy: 'getByRole',
    value: 'button',
    playwrightExpression: "page.getByRole('button')",
    scores: {
      uniqueness: 1,
      visibility: 1,
      actionability: 1,
      semanticStability: 0.85,
      maintainability: 0.9,
    },
    totalScore: 0.92,
    isUnique: true,
    matchCount: 1,
    ...overrides,
  };
}

test('semantic similarity: same tag and role → high score', async () => {
  const a = makeElement({ tagName: 'button', role: 'button' });
  const b = makeElement({ tagName: 'button', role: 'button' });
  // tag(0.3) + role(0.3) = 0.6 — higher than mismatched case
  expect(computeSemanticSimilarity(a, b)).toBeGreaterThanOrEqual(0.6);
});

test('semantic similarity: different tag → lower score', async () => {
  const a = makeElement({ tagName: 'button', role: 'button' });
  const b = makeElement({ tagName: 'input', role: 'textbox' });
  expect(computeSemanticSimilarity(a, b)).toBeLessThan(0.5);
});

test('semantic similarity: matching testId prefix → adds score', async () => {
  const a = makeElement({ tagName: 'button', testId: 'submit-btn' });
  const b = makeElement({ tagName: 'button', testId: 'submit-icon' });
  const score = computeSemanticSimilarity(a, b);
  // Same tag (+0.3) + same testId prefix "submit" (+0.2) = 0.5
  expect(score).toBeGreaterThanOrEqual(0.49);
});

test('attribute overlap: identical elements → score of 1', async () => {
  const el = makeElement({ id: 'btn', name: 'submit', type: 'button', role: 'button', ariaLabel: 'Submit', testId: 'sub-btn' });
  expect(computeAttributeOverlap(el, el)).toBe(1);
});

test('attribute overlap: no shared attrs → score of 0', async () => {
  // Override role to avoid default 'button' matching between both elements
  const a = makeElement({ id: 'btn-a', role: 'button' });
  const b = makeElement({ id: 'btn-b', role: 'link' });
  // id differs, role differs → 0 shared out of 2 total
  expect(computeAttributeOverlap(a, b)).toBe(0);
});

test('structural similarity: same parent tag and childIndex → high score', async () => {
  const parent = { tagName: 'form', id: 'f1' };
  const a = makeElement({ parentInfo: parent, childIndex: 0, siblings: 3 });
  const b = makeElement({ parentInfo: parent, childIndex: 1, siblings: 3 });
  expect(computeStructuralSimilarity(a, b)).toBeGreaterThanOrEqual(0.8);
});

test('structural similarity: no parentInfo → partial score only', async () => {
  const a = makeElement({ childIndex: 0, siblings: 2 });
  const b = makeElement({ childIndex: 0, siblings: 2 });
  // No parentInfo match (0) + childIndex match (+0.3) + siblings match (+0.2) = 0.5
  expect(computeStructuralSimilarity(a, b)).toBeCloseTo(0.5, 1);
});

test('context similarity: no parentInfo → 0', async () => {
  const a = makeElement();
  const b = makeElement();
  expect(computeContextSimilarity(a, b)).toBe(0);
});

test('context similarity: same parent role → 0.5', async () => {
  const parent = { tagName: 'nav', role: 'navigation' };
  const a = makeElement({ parentInfo: parent });
  const b = makeElement({ parentInfo: parent });
  expect(computeContextSimilarity(a, b)).toBeCloseTo(0.5, 1);
});

test('confidence composite: perfect match → above 0.80', async () => {
  // Without parentInfo, contextMatch=0 and structureMatch is partial → composite ~0.81
  const el = makeElement({ tagName: 'button', role: 'button', testId: 'submit-btn' });
  const loc = makeLocator({});
  const conf = computeHealingConfidence(el, el, loc, 0);
  expect(conf.composite).toBeGreaterThanOrEqual(0.80);
});

test('confidence composite: mismatched elements → below threshold', async () => {
  const original = makeElement({ tagName: 'button', role: 'button', testId: 'submit-btn' });
  const candidate = makeElement({ tagName: 'input', role: 'textbox', testId: 'search-field' });
  const loc = makeLocator({
    scores: { uniqueness: 0.5, visibility: 0.5, actionability: 0.5, semanticStability: 0.5, maintainability: 0.5 },
  });
  const conf = computeHealingConfidence(original, candidate, loc, 0);
  expect(conf.composite).toBeLessThan(0.85);
});

test('memory bonus increases composite score', async () => {
  const el = makeElement({ tagName: 'button', role: 'button' });
  const loc = makeLocator({});
  const withoutBonus = computeHealingConfidence(el, el, loc, 0);
  const withBonus = computeHealingConfidence(el, el, loc, 0.05);
  expect(withBonus.composite).toBeGreaterThan(withoutBonus.composite);
});

test('composite score is clamped between 0 and 1', async () => {
  const el = makeElement();
  const loc = makeLocator({
    scores: { uniqueness: 1, visibility: 1, actionability: 1, semanticStability: 1, maintainability: 1 },
  });
  const conf = computeHealingConfidence(el, el, loc, 1.0); // extreme bonus
  expect(conf.composite).toBeLessThanOrEqual(1);
  expect(conf.composite).toBeGreaterThanOrEqual(0);
});
