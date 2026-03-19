/**
 * Memory Persistence Tests — MemoryManager read/write without a real browser.
 * Uses temp paths for test isolation; cleans up after each run.
 */
import { test, expect } from '@playwright/test';
import { MemoryManager } from '../../src/agents/memory-manager.js';
import { unlink, mkdir } from 'fs/promises';
import { join } from 'path';

const TMP_DIR = join(process.cwd(), 'tests/framework/tmp');
const TMP_LOC = join(TMP_DIR, 'test-locator-history.json');
const TMP_HEAL = join(TMP_DIR, 'test-healing-log.json');

// Ensure tmp dir exists before tests run
test.beforeAll(async () => {
  await mkdir(TMP_DIR, { recursive: true });
});

test.afterAll(async () => {
  await unlink(TMP_LOC).catch(() => {});
  await unlink(TMP_HEAL).catch(() => {});
});

test('getStableLocator returns null for unknown element', async () => {
  const mm = new MemoryManager(
    'tests/framework/tmp/test-locator-history.json',
    'tests/framework/tmp/test-healing-log.json'
  );
  const result = await mm.getStableLocator('https://example.com', 'unknown-btn');
  expect(result).toBeNull();
});

test('recordLocatorSuccess then getStableLocator returns it', async () => {
  const mm = new MemoryManager(
    'tests/framework/tmp/test-locator-history.json',
    'tests/framework/tmp/test-healing-log.json'
  );

  const locator = {
    strategy: 'getByRole' as const,
    value: 'button',
    playwrightExpression: "page.getByRole('button', { name: 'Submit' })",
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
  };

  await mm.recordLocatorSuccess('https://example.com', 'submit-btn', locator);
  const retrieved = await mm.getStableLocator('https://example.com', 'submit-btn');
  expect(retrieved).not.toBeNull();
  expect(retrieved?.value).toBe('button');
});

test('getStableLocator returns highest-success locator when multiple exist', async () => {
  const mm = new MemoryManager(
    'tests/framework/tmp/test-locator-history.json',
    'tests/framework/tmp/test-healing-log.json'
  );

  // Record a second success to raise successCount
  const locator = {
    strategy: 'getByRole' as const,
    value: 'button',
    playwrightExpression: "page.getByRole('button', { name: 'Submit' })",
    scores: { uniqueness: 1, visibility: 1, actionability: 1, semanticStability: 0.85, maintainability: 0.9 },
    totalScore: 0.92,
    isUnique: true,
    matchCount: 1,
  };
  await mm.recordLocatorSuccess('https://example.com', 'submit-btn', locator);
  const result = await mm.getStableLocator('https://example.com', 'submit-btn');
  expect(result).not.toBeNull();
  expect(result?.strategy).toBe('getByRole');
});

test('recordHealing appends to healing log and getHealingHistory retrieves it', async () => {
  const mm = new MemoryManager(
    'tests/framework/tmp/test-locator-history.json',
    'tests/framework/tmp/test-healing-log.json'
  );

  // HealingAttempt shape from healing.types.ts — uses testFile, not specFile
  const attempt = {
    timestamp: new Date().toISOString(),
    testFile: 'tests/generated/test.spec.ts',
    stepDescription: 'click submit button',
    failureCategory: 'locator_not_found' as const,
    originalLocator: "page.getByTestId('old-btn')",
    replacementCandidate: null,
    confidenceScore: 0.87,
    patchApplied: true,
    patchDiff: '- old\n+ new',
    outcome: 'success' as const,
    attemptNumber: 1,
  };

  await mm.recordHealing(attempt);
  const history = await mm.getHealingHistory('tests/generated/test.spec.ts');
  expect(history.length).toBeGreaterThan(0);
  expect(history[0]?.testFile).toBe('tests/generated/test.spec.ts');
});

test('getHealingHistory returns empty array for unknown spec', async () => {
  const mm = new MemoryManager(
    'tests/framework/tmp/test-locator-history.json',
    'tests/framework/tmp/test-healing-log.json'
  );
  const history = await mm.getHealingHistory('tests/generated/nonexistent.spec.ts');
  expect(history).toEqual([]);
});
