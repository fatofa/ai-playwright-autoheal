/**
 * Healing Loop Tests — validates DEFAULT_GUARDRAILS constants without a real browser.
 * These are the hard safety rules that the healing engine enforces.
 */
import { test, expect } from '@playwright/test';
import { DEFAULT_GUARDRAILS } from '../../src/types/healing.types.js';

test('DEFAULT_GUARDRAILS has correct numeric values', () => {
  expect(DEFAULT_GUARDRAILS.maxAttemptsPerStep).toBe(3);
  expect(DEFAULT_GUARDRAILS.maxHealingsPerRun).toBe(10);
  expect(DEFAULT_GUARDRAILS.confidenceThreshold).toBe(0.85);
});

test('DEFAULT_GUARDRAILS requireApprovalForCritical defaults to false', () => {
  expect(DEFAULT_GUARDRAILS.requireApprovalForCritical).toBe(false);
});

test('neverHealCategories contains all hard-blocked categories', () => {
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('assertion_mismatch');
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('real_app_bug');
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('network_error');
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('auth_issue');
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('test_data_issue');
});

test('neverHealCategories does NOT block healable locator categories', () => {
  expect(DEFAULT_GUARDRAILS.neverHealCategories).not.toContain('locator_not_found');
  expect(DEFAULT_GUARDRAILS.neverHealCategories).not.toContain('locator_ambiguous');
});

test('assertion_mismatch is always in neverHealCategories — hard block must never be removed', () => {
  // This is the critical invariant: assertion failures are NEVER auto-healed
  expect(DEFAULT_GUARDRAILS.neverHealCategories).toContain('assertion_mismatch');
});

test('DEFAULT_GUARDRAILS neverHealCategories is a non-empty array', () => {
  expect(Array.isArray(DEFAULT_GUARDRAILS.neverHealCategories)).toBe(true);
  expect(DEFAULT_GUARDRAILS.neverHealCategories.length).toBeGreaterThan(0);
});
