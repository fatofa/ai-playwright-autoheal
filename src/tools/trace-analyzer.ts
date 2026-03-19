/**
 * Trace Analyzer
 * Extracts context from Playwright trace files and test-results directory.
 * v1: File-system based extraction. ZIP trace parsing deferred to v2.
 */
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { createLogger } from '../utils/logger.js';
import type { TraceAnalysis, TraceAction, TestError } from '../types/report.types.js';

const log = createLogger('trace-analyzer');

export class TraceAnalyzer {
  /**
   * Analyze artifacts from a test-results directory entry.
   * Returns best-effort analysis without requiring ZIP parsing.
   */
  async analyzeFromArtifacts(
    testResultsDir: string,
    testName: string,
    error?: TestError
  ): Promise<TraceAnalysis> {
    const traceFiles = this.listTraceFiles(testResultsDir);
    const consoleErrors = error?.stack ? this.extractConsoleErrors(error.stack) : [];

    // Build a minimal failed action from error context if locator info available
    let failedAction: TraceAction | undefined;
    if (error?.locator) {
      failedAction = {
        type: 'action',
        title: error.message.slice(0, 120),
        timestamp: 0,
        duration: 0,
        error: error.message,
        locator: error.locator,
      };
    }

    log.debug(
      `analyzeFromArtifacts: testName=${testName}, traces=${traceFiles.length}, consoleErrors=${consoleErrors.length}`
    );

    return {
      actions: [],        // Full action list requires ZIP parsing (v2)
      failedAction,
      networkRequests: [], // Network timeline requires ZIP parsing (v2)
      consoleErrors,
      totalDuration: 0,
      failureTimestamp: undefined,
    };
  }

  /** List all .zip trace files in a directory. */
  listTraceFiles(dir: string): string[] {
    if (!existsSync(dir)) return [];
    try {
      return readdirSync(dir, { recursive: true } as Parameters<typeof readdirSync>[1])
        .map((f) => String(f))
        .filter((f) => f.endsWith('.zip'))
        .map((f) => join(dir, f));
    } catch {
      return [];
    }
  }

  /**
   * Extract console error patterns from an error stack.
   * Heuristic: find lines containing console.error-like patterns.
   */
  private extractConsoleErrors(stack: string): string[] {
    const lines = stack.split('\n');
    return lines
      .filter((line) => {
        const l = line.toLowerCase();
        return (
          l.includes('console.error') ||
          l.includes('uncaught') ||
          l.includes('unhandled') ||
          l.includes('typeerror') ||
          l.includes('referenceerror')
        );
      })
      .map((l) => l.trim())
      .filter(Boolean);
  }
}
