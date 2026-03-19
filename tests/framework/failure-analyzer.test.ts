import { test, expect } from '@playwright/test';
import { FailureAnalyzer } from '../../src/agents/failure-analyzer.js';
import type { TestRunResult, TestCaseResult } from '../../src/types/report.types.js';

/** Build a minimal TestRunResult with one failed test case. */
function makeResult(errorMsg: string, locator?: string): TestRunResult {
  const testCase: TestCaseResult = {
    testName: 'mock test',
    status: 'failed',
    duration: 100,
    retries: 0,
    artifacts: {},
    error: {
      message: errorMsg,
      stack: errorMsg,
      locator,
    },
  };
  return {
    specFile: 'mock.spec.ts',
    totalTests: 1,
    passed: 0,
    failed: 1,
    skipped: 0,
    duration: 100,
    results: [testCase],
    artifacts: { reportDir: 'reports/', tracesDir: 'test-results/', screenshotsDir: 'test-results/' },
  };
}

test('classifies locator_not_found correctly', async () => {
  const analyzer = new FailureAnalyzer();
  const result = makeResult('waiting for locator(".submit-btn") to be visible');
  const failures = await analyzer.classifyFailures(result);
  expect(failures).toHaveLength(1);
  expect(failures[0].category).toBe('locator_not_found');
  expect(failures[0].isHealable).toBe(true);
  expect(failures[0].confidence).toBeGreaterThanOrEqual(0.9);
});

test('classifies assertion_mismatch as NOT healable', async () => {
  const analyzer = new FailureAnalyzer();
  const result = makeResult('expect(received).toBe(expected)\nexpected: "Hello" received: "World"');
  const failures = await analyzer.classifyFailures(result);
  expect(failures).toHaveLength(1);
  expect(failures[0].category).toBe('assertion_mismatch');
  expect(failures[0].isHealable).toBe(false);
  expect(failures[0].suggestedAction).toContain('HUMAN REVIEW');
});

test('classifies locator_ambiguous as healable', async () => {
  const analyzer = new FailureAnalyzer();
  const result = makeResult('strict mode violation: locator(".btn") resolved to 3 elements');
  const failures = await analyzer.classifyFailures(result);
  expect(failures).toHaveLength(1);
  expect(failures[0].category).toBe('locator_ambiguous');
  expect(failures[0].isHealable).toBe(true);
});

test('classifies network_error as NOT healable', async () => {
  const analyzer = new FailureAnalyzer();
  const result = makeResult('net::ERR_CONNECTION_REFUSED at https://localhost:3000/api/data');
  const failures = await analyzer.classifyFailures(result);
  expect(failures).toHaveLength(1);
  expect(failures[0].category).toBe('network_error');
  expect(failures[0].isHealable).toBe(false);
});

test('returns empty array for passing run', async () => {
  const analyzer = new FailureAnalyzer();
  const passingResult: TestRunResult = {
    specFile: 'passing.spec.ts',
    totalTests: 2,
    passed: 2,
    failed: 0,
    skipped: 0,
    duration: 200,
    results: [
      { testName: 'test 1', status: 'passed', duration: 100, retries: 0, artifacts: {} },
      { testName: 'test 2', status: 'passed', duration: 100, retries: 0, artifacts: {} },
    ],
    artifacts: { reportDir: 'reports/', tracesDir: 'test-results/', screenshotsDir: 'test-results/' },
  };
  const failures = await analyzer.classifyFailures(passingResult);
  expect(failures).toHaveLength(0);
});

test('classifies timeout_action as healable when locator present', async () => {
  const analyzer = new FailureAnalyzer();
  const result = makeResult('locator(".submit") timeout waiting for element to be stable', '.submit');
  const failures = await analyzer.classifyFailures(result);
  expect(failures).toHaveLength(1);
  expect(failures[0].category).toBe('timeout_action');
  expect(failures[0].isHealable).toBe(true);
});
