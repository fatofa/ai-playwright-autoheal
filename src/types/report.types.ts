import { HealingAttempt, FailureCategory } from './healing.types.js';
import type { HealingSession } from './healing.types.js';

export interface TestRunReport {
  id: string;
  startedAt: string;
  completedAt: string;
  targetUrl: string;
  promptSummary: string;
  summary: RunSummary;
  testResults: TestResult[];
  healingActions: HealingAttempt[];
  overallStatus: 'passed' | 'failed' | 'partial';
}

export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  healed: number;
  skipped: number;
  healingAttempts: number;
}

export interface TestResult {
  testId: string;
  title: string;
  status: 'passed' | 'failed' | 'skipped';
  duration: number;
  failureCategory?: FailureCategory;
  error?: string;
  screenshotPath?: string;
  tracePath?: string;
  healingApplied: boolean;
}

/** Structured execution result for a single spec file */
export interface TestRunResult {
  specFile: string;
  totalTests: number;
  passed: number;
  failed: number;
  skipped: number;
  duration: number;
  results: TestCaseResult[];
  artifacts: RunArtifacts;
}

export interface TestCaseResult {
  testName: string;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut';
  duration: number;
  error?: TestError;
  retries: number;
  artifacts: {
    screenshot?: string;
    trace?: string;
    video?: string;
  };
}

export interface TestError {
  message: string;
  stack: string;
  snippet?: string;
  locator?: string;
  /** Playwright action that triggered the failure: fill, click, waitFor, etc. */
  lastAction?: string;
  /** Failing function name extracted from the first user-code stack frame */
  failingStep?: string;
  expected?: string;
  actual?: string;
}

export interface ClassifiedFailure {
  testCase: TestCaseResult;
  category: string; // FailureCategory from healing.types
  isHealable: boolean;
  confidence: number;
  suggestedAction: string;
  analysis: string;
}

export interface RunArtifacts {
  reportDir: string;
  tracesDir: string;
  screenshotsDir: string;
}

export interface TraceAnalysis {
  actions: TraceAction[];
  failedAction?: TraceAction;
  networkRequests: NetworkRequest[];
  consoleErrors: string[];
  totalDuration: number;
  failureTimestamp?: number;
}

export interface TraceAction {
  type: string;
  title: string;
  timestamp: number;
  duration: number;
  error?: string;
  locator?: string;
}

export interface NetworkRequest {
  url: string;
  method: string;
  status: number;
  duration: number;
  failed: boolean;
}

/** Complete final report written to disk */
export interface FinalReport {
  summary: ReportSummary;
  testResults: TestRunResult[];
  healingSessions: HealingSession[];
  unhealedFailures: ClassifiedFailure[];
  metadata: ReportMetadata;
}

export interface ReportSummary {
  totalTests: number;
  passed: number;
  failed: number;
  healed: number;
  skippedHealing: number;
  healingRate: string;   // "3/5 (60%)"
  duration: number;      // ms
  timestamp: string;     // ISO
}

export interface ReportMetadata {
  environment: string;
  baseUrl: string;
  browser: string;
  commitSha?: string;
  branch?: string;
  runId?: string;
}
