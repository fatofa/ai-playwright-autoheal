/**
 * Failure Analyzer
 * Classifies test failures into categories and determines healability.
 * Uses deterministic rules first, Claude fallback for ambiguous cases.
 */
import { askClaude } from '../utils/claude-client.js';
import { createLogger } from '../utils/logger.js';
import type { TestRunResult, TestCaseResult, TestError, ClassifiedFailure } from '../types/report.types.js';

const log = createLogger('failure-analyzer');

/** Categories that can be auto-healed by the framework */
const HEALABLE_CATEGORIES = new Set([
  'locator_not_found',
  'locator_ambiguous',
  'timeout_action',
]);

/** Suggested actions per category */
const SUGGESTED_ACTIONS: Record<string, string> = {
  locator_not_found: 'Re-scan DOM and find replacement locator',
  locator_ambiguous: 'Narrow locator with more specific filter',
  timeout_navigation: 'HUMAN REVIEW REQUIRED: navigation timeout may be app bug',
  timeout_action: 'Add explicit wait before action',
  timeout_assertion: 'HUMAN REVIEW REQUIRED: assertion timeout',
  assertion_mismatch: 'HUMAN REVIEW REQUIRED: assertion value mismatch',
  test_data_issue: 'HUMAN REVIEW REQUIRED: test data problem',
  network_error: 'HUMAN REVIEW REQUIRED: network/infrastructure issue',
  app_bug: 'HUMAN REVIEW REQUIRED: possible application bug',
  unknown: 'HUMAN REVIEW REQUIRED: unclassified failure',
};

const ALL_CATEGORIES = Object.keys(SUGGESTED_ACTIONS).join(', ');

export class FailureAnalyzer {
  /**
   * Classify all failures in a TestRunResult.
   * Returns only failed test cases with classification.
   */
  async classifyFailures(runResult: TestRunResult): Promise<ClassifiedFailure[]> {
    const failures = runResult.results.filter(
      (r) => r.status === 'failed' || r.status === 'timedOut'
    );

    const classified: ClassifiedFailure[] = [];
    for (const testCase of failures) {
      const classified_ = await this.classifyOne(testCase);
      classified.push(classified_);
    }
    return classified;
  }

  private async classifyOne(testCase: TestCaseResult): Promise<ClassifiedFailure> {
    const error = testCase.error;
    if (!error) {
      return this.buildResult(testCase, 'unknown', 0.5, 'No error details available');
    }

    const det = this.classifyDeterministic(error);
    if (det) {
      return this.buildResult(testCase, det.category, det.confidence, '');
    }

    // Fall back to Claude for ambiguous errors
    log.debug(`Falling back to Claude for: ${error.message.slice(0, 80)}`);
    const claude = await this.classifyWithClaude(error);
    return this.buildResult(testCase, claude.category, claude.confidence, claude.analysis);
  }

  /** Classify a single test error deterministically. Returns null if genuinely ambiguous. */
  private classifyDeterministic(error: TestError): { category: string; confidence: number } | null {
    const msg = error.message.toLowerCase();
    // Whether a locator or action context is available from error extraction
    const hasLocatorContext = Boolean(error.locator || error.lastAction);
    // Playwright actions that indicate the failure is locator/interaction related
    const actionKeywords = ['fill', 'click', 'waitfor', 'type', 'press', 'check', 'hover', 'focus', 'select', 'tap', 'dblclick'];
    const hasLocatorAction = hasLocatorContext ||
      // Check both case variants: "locator.fill" and "Locator.fill"
      actionKeywords.some(a => msg.includes(`locator.${a}`) || msg.includes(`Locator.${a}`)) ||
      (error.lastAction != null && actionKeywords.includes(error.lastAction));

    // Whether the message looks like a value-mismatch assertion (never healed)
    const isAssertionLike = msg.includes('expect(') ||
      msg.includes('timed out retrying') ||
      (msg.includes('expected') && msg.includes('received'));

    if (msg.includes('waiting for locator') || msg.includes('no element matches') || msg.includes('not found')) {
      return { category: 'locator_not_found', confidence: 0.95 };
    }
    if (msg.includes('strict mode violation') || (msg.includes('resolved to') && msg.includes('elements'))) {
      return { category: 'locator_ambiguous', confidence: 0.95 };
    }
    if (msg.includes('navigation') && msg.includes('timeout')) {
      return { category: 'timeout_navigation', confidence: 0.90 };
    }
    // Broaden timeout_action: any locator/action timeout — but guard assertion-style messages
    if (msg.includes('timeout') && !msg.includes('navigation') && !isAssertionLike) {
      const confidence = hasLocatorAction ? 0.88 : 0.70;
      return { category: 'timeout_action', confidence };
    }
    if (msg.includes('expect') && msg.includes('timeout')) {
      return { category: 'timeout_assertion', confidence: 0.85 };
    }
    if (msg.includes('expect(') || (msg.includes('expected') && msg.includes('received'))) {
      return { category: 'assertion_mismatch', confidence: 0.90 };
    }
    if (msg.includes('net::') || msg.includes('err_') || msg.includes('econnrefused')) {
      return { category: 'network_error', confidence: 0.92 };
    }

    return null;
  }

  /**
   * Deterministic-only fallback for when Claude is unavailable.
   * Attempts a broader classification pass with lower confidence.
   */
  private classifyDeterministicFallback(
    error: TestError
  ): { category: string; confidence: number; analysis: string } {
    const msg = error.message.toLowerCase();

    if (msg.includes('timeout') && !msg.includes('navigation')) {
      const hasAction = Boolean(error.lastAction || error.locator);
      return {
        category: 'timeout_action',
        confidence: hasAction ? 0.65 : 0.55,
        analysis: `Deterministic fallback: timeout detected${error.lastAction ? ` on ${error.lastAction}` : ''}`,
      };
    }
    return { category: 'unknown', confidence: 0.30, analysis: 'Deterministic fallback: unclassified' };
  }

  /** Fall back to Claude for ambiguous error classification. On failure, uses deterministic fallback. */
  private async classifyWithClaude(
    error: TestError
  ): Promise<{ category: string; confidence: number; analysis: string }> {
    const stackLines = error.stack.split('\n').slice(0, 3).join('\n');
    const userMessage =
      `Classify this Playwright test error into one of these categories: ${ALL_CATEGORIES}.\n` +
      `Error message: ${error.message}\n` +
      `Stack (first 3 lines): ${stackLines}\n` +
      `Respond with just the category name.`;

    try {
      const response = await askClaude(
        'You are a test failure classifier. Respond with only the category name.',
        userMessage,
        { maxTokens: 50 }
      );
      const category = response.trim().toLowerCase().replace(/[^a-z_]/g, '');
      const valid = SUGGESTED_ACTIONS[category] ? category : 'unknown';
      return { category: valid, confidence: 0.70, analysis: response.trim() };
    } catch (err) {
      // Claude unavailable (auth, network, quota) — do NOT abort. Fall back to deterministic pass.
      log.warn(`Claude classification failed: ${err} — using deterministic fallback`);
      return this.classifyDeterministicFallback(error);
    }
  }

  private isHealable(category: string): boolean {
    return HEALABLE_CATEGORIES.has(category);
  }

  private getSuggestedAction(category: string, _isHealable: boolean): string {
    return SUGGESTED_ACTIONS[category] ?? SUGGESTED_ACTIONS['unknown'];
  }

  private buildResult(
    testCase: TestCaseResult,
    category: string,
    confidence: number,
    analysis: string
  ): ClassifiedFailure {
    const healable = this.isHealable(category);
    return {
      testCase,
      category,
      isHealable: healable,
      confidence,
      suggestedAction: this.getSuggestedAction(category, healable),
      analysis,
    };
  }
}
