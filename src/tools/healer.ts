/**
 * Healer
 * Core healing orchestrator. Launches a browser, re-scans the DOM,
 * computes confidence scores, patches code, and re-runs specs.
 */
import { chromium } from '@playwright/test';
import { LocatorResolver } from './locator-resolver.js';
import { PatchManager } from './patch-manager.js';
import { computeHealingConfidence } from './confidence-scorer.js';
import { extractBrokenLocator, findBestMatch, buildOriginalElementHint } from './healer-helpers.js';
import { TestExecutor } from '../agents/test-executor.js';
import { MemoryManager } from '../agents/memory-manager.js';
import type { ClassifiedFailure } from '../types/report.types.js';
import type { HealingAttemptRecord, HealingSession, HealingGuardrails } from '../types/healing.types.js';
import type { ElementInfo } from '../types/locator.types.js';
import { DEFAULT_GUARDRAILS } from '../types/healing.types.js';
import { createLogger } from '../utils/logger.js';

const log = createLogger('healer');

/** Zero-value HealingConfidence for skipped/failed records */
const ZERO_CONFIDENCE = {
  semanticMatch: 0, attributeMatch: 0, structureMatch: 0, contextMatch: 0,
  visibilityScore: 0, uniquenessScore: 0, actionabilityScore: 0, composite: 0,
} as const;

export class Healer {
  private readonly executor: TestExecutor;
  private readonly memory: MemoryManager;
  private readonly patchManager: PatchManager;
  private readonly guardrails: HealingGuardrails;

  constructor(guardrails: Partial<HealingGuardrails> = {}) {
    this.guardrails = { ...DEFAULT_GUARDRAILS, ...guardrails };
    this.executor = new TestExecutor();
    this.memory = new MemoryManager();
    this.patchManager = new PatchManager();
  }

  /**
   * Heal all healable failures in a session.
   * Respects maxHealingsPerRun and maxAttemptsPerStep guardrails.
   */
  async healSession(failures: ClassifiedFailure[], targetUrl: string): Promise<HealingSession> {
    const specFile = failures[0]?.testCase ? 'unknown' : 'unknown';
    const session: HealingSession = {
      specFile,
      startTime: new Date().toISOString(),
      attempts: [],
      totalHealed: 0,
      totalSkipped: 0,
      totalFailed: 0,
    };

    // Filter to only healable failures not in blocked categories
    const healable = failures.filter(
      (f) => f.isHealable && !this.guardrails.neverHealCategories.includes(f.category)
    );

    log.info(`Healing session: ${healable.length} healable of ${failures.length} total failures`);

    for (const failure of healable) {
      if (session.totalHealed >= this.guardrails.maxHealingsPerRun) {
        log.warn(`Max healings per run (${this.guardrails.maxHealingsPerRun}) reached — stopping`);
        break;
      }

      let healed = false;
      for (let attempt = 1; attempt <= this.guardrails.maxAttemptsPerStep; attempt++) {
        const record = await this.healFailure(failure, targetUrl, attempt);
        session.attempts.push(record);

        if (record.action === 'patched' && record.rerunResult === 'passed') {
          session.totalHealed++;
          healed = true;
          break;
        }
        if (record.action === 'skipped_low_confidence' || record.action === 'not_healable') {
          session.totalSkipped++;
          break;
        }
      }
      if (!healed && session.attempts[session.attempts.length - 1]?.action !== 'skipped_low_confidence') {
        session.totalFailed++;
      }
    }

    session.endTime = new Date().toISOString();
    log.info(`Session done — healed: ${session.totalHealed}, skipped: ${session.totalSkipped}, failed: ${session.totalFailed}`);
    return session;
  }

  /**
   * Attempt to heal a single failure.
   * Opens browser, re-scans DOM, finds best locator, patches code.
   */
  async healFailure(
    failure: ClassifiedFailure,
    targetUrl: string,
    attemptNumber: number
  ): Promise<HealingAttemptRecord> {
    const specFile = failure.testCase.artifacts?.screenshot
      ? failure.testCase.artifacts.screenshot.replace(/\/[^/]+$/, '') // rough guess
      : 'unknown.spec.ts';
    const testName = failure.testCase.testName;
    const brokenLocator = extractBrokenLocator(failure.testCase.error) ?? '';

    const base = { attemptNumber, timestamp: new Date().toISOString(), specFile, testName, originalLocator: brokenLocator };

    if (!brokenLocator) {
      log.warn(`No locator extracted for test: ${testName}`);
      return { ...base, confidence: { ...ZERO_CONFIDENCE }, action: 'not_healable' };
    }

    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

      const candidates = await new LocatorResolver(page).resolveAll();
      const match = findBestMatch(brokenLocator, candidates);

      if (!match) {
        log.warn(`No DOM match found for: ${brokenLocator}`);
        return { ...base, confidence: { ...ZERO_CONFIDENCE }, action: 'skipped_low_confidence' };
      }

      // Build a stub ElementInfo from the expression to compare against candidate
      const hint = buildOriginalElementHint(brokenLocator);
      const originalEl: ElementInfo = {
        tagName: 'div', isVisible: true, isEnabled: true,
        xpath: '', cssPath: '', attributes: {}, childIndex: 0, siblings: 1,
        ...hint,
      };

      // Check memory for bonus
      const stableLocator = await this.memory.getStableLocator(targetUrl, match.element.testId ?? testName);
      const memoryBonus = stableLocator?.playwrightExpression === match.recommended.playwrightExpression ? 0.05 : 0;

      const confidence = computeHealingConfidence(originalEl, match.element, match.recommended, memoryBonus);

      if (confidence.composite < this.guardrails.confidenceThreshold) {
        log.info(`Confidence ${confidence.composite.toFixed(2)} below threshold ${this.guardrails.confidenceThreshold} — skipping`);
        return { ...base, confidence, action: 'skipped_low_confidence', selectedLocatorExpression: match.recommended.playwrightExpression };
      }

      // Patch the file
      let diff: string;
      try {
        diff = await this.patchManager.patchLocator(specFile, brokenLocator, match.recommended.playwrightExpression);
      } catch (err) {
        log.error(`Patch failed: ${err}`);
        return { ...base, confidence, action: 'skipped_low_confidence' };
      }

      // Validate compile
      const compiles = await this.patchManager.validateCompiles(specFile);
      if (!compiles) {
        // Revert by re-patching back
        await this.patchManager.patchLocator(specFile, match.recommended.playwrightExpression, brokenLocator).catch(() => {});
        log.warn(`Post-patch compile failed — reverted`);
        return { ...base, confidence, action: 'skipped_low_confidence', diff };
      }

      // Re-run spec
      const rerunResult = await this.executor.runSpec(specFile);
      const passed = rerunResult.failed === 0;

      if (passed) {
        await this.memory.recordLocatorSuccess(targetUrl, match.element.testId ?? testName, match.recommended);
      }

      log.info(`Heal attempt ${attemptNumber} for "${testName}": ${passed ? 'passed' : 'failed'}`);
      return {
        ...base,
        confidence,
        action: 'patched',
        diff,
        selectedLocatorExpression: match.recommended.playwrightExpression,
        rerunResult: passed ? 'passed' : 'failed',
      };
    } finally {
      await browser.close();
    }
  }
}
