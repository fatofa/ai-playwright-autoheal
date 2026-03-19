import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { createLogger } from '../utils/logger.js';
import { renderHtmlReport } from '../utils/html-report-template.js';
import type {
  FinalReport,
  TestRunResult,
  ClassifiedFailure,
  ReportSummary,
  ReportMetadata,
} from '../types/report.types.js';
import type { HealingSession } from '../types/healing.types.js';

const log = createLogger('final-reporter');

export class FinalReporter {
  private readonly outputDir: string;

  constructor(outputDir = 'reports') {
    this.outputDir = outputDir;
  }

  /**
   * Generate JSON + HTML reports and return the FinalReport object.
   */
  async generateReport(
    results: TestRunResult[],
    healingSessions: HealingSession[],
    unhealedFailures: ClassifiedFailure[]
  ): Promise<FinalReport> {
    const summary = this.computeSummary(results, healingSessions);
    const metadata = this.getMetadata();

    const report: FinalReport = {
      summary,
      testResults: results,
      healingSessions,
      unhealedFailures,
      metadata,
    };

    await mkdir(this.outputDir, { recursive: true });

    const jsonPath = join(this.outputDir, 'report.json');
    const htmlPath = join(this.outputDir, 'report.html');

    await writeFile(jsonPath, JSON.stringify(report, null, 2), 'utf-8');
    log.info(`JSON report written to ${jsonPath}`);

    await writeFile(htmlPath, renderHtmlReport(report), 'utf-8');
    log.info(`HTML report written to ${htmlPath}`);

    return report;
  }

  private computeSummary(
    results: TestRunResult[],
    healingSessions: HealingSession[]
  ): ReportSummary {
    const totalTests = results.reduce((s, r) => s + r.totalTests, 0);
    const passed = results.reduce((s, r) => s + r.passed, 0);
    const failed = results.reduce((s, r) => s + r.failed, 0);
    const duration = results.reduce((s, r) => s + r.duration, 0);

    // Count healed: attempts where action==='patched' and rerunResult==='passed'
    const healed = healingSessions.reduce((s, sess) =>
      s + sess.attempts.filter(a => a.action === 'patched' && a.rerunResult === 'passed').length, 0
    );

    const skippedHealing = healingSessions.reduce((s, sess) =>
      s + sess.attempts.filter(a => a.action === 'skipped_low_confidence').length, 0
    );

    const healableCount = healed + failed;
    const pct = healableCount > 0 ? Math.round((healed / healableCount) * 100) : 0;
    const healingRate = `${healed}/${healableCount} (${pct}%)`;

    return {
      totalTests,
      passed,
      failed,
      healed,
      skippedHealing,
      healingRate,
      duration,
      timestamp: new Date().toISOString(),
    };
  }

  private getMetadata(): ReportMetadata {
    return {
      environment: process.env['NODE_ENV'] ?? 'unknown',
      baseUrl: process.env['BASE_URL'] ?? '',
      browser: process.env['BROWSER'] ?? 'chromium',
      commitSha: process.env['GITHUB_SHA'],
      branch: process.env['GITHUB_REF_NAME'],
      runId: process.env['GITHUB_RUN_ID'],
    };
  }
}
