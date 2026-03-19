/**
 * Test Executor
 * Runs Playwright spec files programmatically and captures structured results.
 * Uses Playwright's JSON reporter to parse output.
 */
import { exec } from 'child_process';
import { promisify } from 'util';
import { existsSync, readdirSync } from 'fs';
import { join, basename } from 'path';
import { createLogger } from '../utils/logger.js';
import type { TestRunResult, TestCaseResult, TestError, RunArtifacts } from '../types/report.types.js';

const execAsync = promisify(exec);
const log = createLogger('test-executor');

export class TestExecutor {
  private readonly outputDir: string;

  constructor(outputDir = 'test-results') {
    this.outputDir = outputDir;
  }

  /** Run one or more spec files and return structured results. */
  async runSpecs(specFiles: string[]): Promise<TestRunResult[]> {
    const results: TestRunResult[] = [];
    for (const specFile of specFiles) {
      results.push(await this.runSpec(specFile));
    }
    return results;
  }

  /** Run a single spec file and return its result. */
  async runSpec(specFile: string): Promise<TestRunResult> {
    const jsonOutputPath = join(this.outputDir, `report-${Date.now()}.json`);
    const cmd = this.buildCommand(specFile, jsonOutputPath);

    log.info(`Running spec: ${specFile}`);
    let stdout = '';
    try {
      const result = await execAsync(cmd);
      stdout = result.stdout;
    } catch (err: unknown) {
      // Non-zero exit = tests failed, not a crash. Grab stdout from error.
      const execErr = err as { stdout?: string; stderr?: string };
      stdout = execErr.stdout ?? '';
      if (!stdout.trim()) {
        log.warn(`No stdout from spec run: ${specFile}`);
      }
    }

    // Parse JSON from stdout (Playwright JSON reporter writes formatted JSON to stdout).
    // stdout is clean (no 2>&1) so the first { is always the start of the JSON report.
    let parsed: unknown = null;
    const jsonStart = stdout.indexOf('{');
    if (jsonStart !== -1) {
      try {
        parsed = JSON.parse(stdout.slice(jsonStart));
      } catch {
        log.warn('Failed to parse Playwright JSON output — returning empty result');
      }
    }

    const runResult = this.parsePlaywrightJson(parsed, specFile);
    log.info(
      `${specFile}: ${runResult.passed} passed, ${runResult.failed} failed, ${runResult.skipped} skipped`
    );
    return runResult;
  }

  private buildCommand(specFile: string, _jsonOutputPath: string): string {
    // Use JSON reporter (stdout only — keep stderr separate to avoid JSON contamination)
    return `npx playwright test "${specFile}" --reporter=json`;
  }

  private parsePlaywrightJson(rawJson: unknown, specFile: string): TestRunResult {
    const artifacts = this.collectArtifacts(specFile);
    const empty: TestRunResult = {
      specFile,
      totalTests: 0,
      passed: 0,
      failed: 0,
      skipped: 0,
      duration: 0,
      results: [],
      artifacts,
    };

    if (!rawJson || typeof rawJson !== 'object') return empty;

    const json = rawJson as Record<string, unknown>;
    const suites = (json['suites'] as unknown[]) ?? [];
    const testCases: TestCaseResult[] = [];

    // Playwright JSON structure: suites wrap the file, then describe() blocks are nested suites.
    // Must recurse: suites[file] → suites[describe] → specs[] → tests[] → results[]
    const collectFromSuite = (suite: unknown): void => {
      const s = suite as Record<string, unknown>;

      // Extract test cases from specs at this suite level
      const specs = (s['specs'] as unknown[]) ?? [];
      for (const spec of specs) {
        const sp = spec as Record<string, unknown>;
        const tests = (sp['tests'] as unknown[]) ?? [];
        for (const t of tests) {
          const testObj = t as Record<string, unknown>;
          const results = (testObj['results'] as unknown[]) ?? [];
          const lastResult = results[results.length - 1] as Record<string, unknown> | undefined;
          if (!lastResult) continue;

          const status = String(lastResult['status'] ?? 'skipped') as TestCaseResult['status'];
          const duration = Number(lastResult['duration'] ?? 0);
          const error = this.extractTestError(lastResult);
          const retries = results.length - 1;

          testCases.push({
            testName: String(sp['title'] ?? testObj['title'] ?? 'unknown'),
            status,
            duration,
            error,
            retries,
            artifacts: {},
          });
        }
      }

      // Recurse into nested suites (describe() blocks)
      const nested = (s['suites'] as unknown[]) ?? [];
      for (const child of nested) {
        collectFromSuite(child);
      }
    };

    for (const suite of suites) {
      collectFromSuite(suite);
    }

    const stats = json['stats'] as Record<string, unknown> | undefined;
    const passed = testCases.filter((r) => r.status === 'passed').length;
    const failed = testCases.filter((r) => r.status === 'failed' || r.status === 'timedOut').length;
    const skipped = testCases.filter((r) => r.status === 'skipped').length;

    return {
      specFile,
      totalTests: testCases.length,
      passed,
      failed,
      skipped,
      duration: Number(stats?.['duration'] ?? 0),
      results: testCases,
      artifacts,
    };
  }

  private extractTestError(result: unknown): TestError | undefined {
    const r = result as Record<string, unknown>;
    const err = r['error'] as Record<string, unknown> | undefined;
    if (!err) return undefined;

    const message = String(err['message'] ?? '');
    const stack = String(err['value'] ?? err['stack'] ?? message);

    // Extract locator string: locator('...') or getByPlaceholder('...') etc.
    const locatorMatch = stack.match(/(?:locator|getBy\w+)\(['"`]([^'"`]+)['"`]\)/);
    const locator = locatorMatch?.[1];

    // Extract Playwright action from message: "locator.fill:", "Locator.waitFor:", etc.
    // No ^ anchor — message may have an "Error: " prefix before the locator action.
    const actionMatch = message.match(/(?:locator|Locator)\.(\w+):/i);
    const lastAction = actionMatch?.[1]?.toLowerCase();

    // Extract failing step: first non-node_modules user-code stack frame (.ts or .js)
    const frameMatch = stack
      .split('\n')
      .slice(1)
      .find(line => (line.includes('.ts:') || line.includes('.js:')) && !line.includes('node_modules'));
    const stepMatch = frameMatch?.match(/at (?:async )?(?:[\w.]+\.)?(\w+)\s*\(/);
    const failingStep = stepMatch?.[1];

    return { message, stack, locator, lastAction, failingStep };
  }

  private collectArtifacts(specFile: string): RunArtifacts {
    return {
      reportDir: 'reports/',
      tracesDir: this.outputDir,
      screenshotsDir: this.outputDir,
    };
  }
}
