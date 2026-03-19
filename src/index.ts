/**
 * Orchestrator — wires all AI agents and tools into a single run pipeline.
 * Supports three modes: prompt (NL → generate → run), run (execute specs), heal (run + heal).
 */
import 'dotenv/config';
import { config as appConfig } from './config/app-config.js';
import { chromium } from '@playwright/test';
import { PromptInterpreter } from './agents/prompt-interpreter.js';
import { RequirementAnalyzer } from './agents/requirement-analyzer.js';
import { TestPlanner } from './agents/test-planner.js';
import { TestGenerator } from './agents/test-generator.js';
import { TestExecutor } from './agents/test-executor.js';
import { FailureAnalyzer } from './agents/failure-analyzer.js';
import { FinalReporter } from './agents/final-reporter.js';
import { MemoryManager } from './agents/memory-manager.js';
import { Healer } from './tools/healer.js';
import { LocatorResolver } from './tools/locator-resolver.js';
import { createLogger } from './utils/logger.js';
import type { HealingGuardrails, HealingSession } from './types/healing.types.js';
import type { FinalReport, ClassifiedFailure, TestRunResult } from './types/report.types.js';

const log = createLogger('orchestrator');

export interface OrchestratorConfig {
  mode: 'prompt' | 'run' | 'heal';
  prompt?: string;
  targetUrl?: string;
  specFiles?: string[];
  dryRun?: boolean;
  guardrails?: Partial<HealingGuardrails>;
}

export class Orchestrator {
  private readonly interpreter = new PromptInterpreter();
  private readonly analyzer = new RequirementAnalyzer();
  private readonly planner = new TestPlanner();
  private readonly generator = new TestGenerator();
  private readonly executor = new TestExecutor();
  private readonly failureAnalyzer = new FailureAnalyzer();
  private readonly reporter = new FinalReporter();
  private readonly memory = new MemoryManager();

  async run(config: OrchestratorConfig): Promise<FinalReport> {
    log.info(`Starting orchestrator in "${config.mode}" mode`);
    log.info(`Target URL: ${config.targetUrl ?? appConfig.baseUrl ?? '(from prompt)'}`);
    switch (config.mode) {
      case 'prompt': return this.runPromptMode(config);
      case 'run': return this.runExecuteMode(config);
      case 'heal': return this.runHealMode(config);
      default: throw new Error(`Unknown mode: ${String(config.mode)}`);
    }
  }

  private async runPromptMode(config: OrchestratorConfig): Promise<FinalReport> {
    if (!config.prompt) throw new Error('prompt is required for prompt mode');

    const intent = await this.interpreter.interpret(config.prompt);
    const requirements = await this.analyzer.analyze(intent);

    // Use explicitly provided URL, fall back to intent's URL, then app config
    const targetUrl = config.targetUrl ?? intent.targetUrl ?? appConfig.baseUrl;

    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
    const locators = await new LocatorResolver(page).resolveAll();
    await browser.close();

    const plan = await this.planner.plan(requirements, locators);
    const files = await this.generator.generate(plan);

    return this.executeAndHeal(files.specs, targetUrl, config);
  }

  private async runExecuteMode(config: OrchestratorConfig): Promise<FinalReport> {
    if (!config.specFiles?.length) throw new Error('specFiles required for run mode');
    const targetUrl = config.targetUrl ?? process.env['BASE_URL'] ?? '';
    return this.executeAndHeal(config.specFiles, targetUrl, config);
  }

  private async runHealMode(config: OrchestratorConfig): Promise<FinalReport> {
    if (!config.specFiles?.length) throw new Error('specFiles required for heal mode');
    const targetUrl = config.targetUrl ?? process.env['BASE_URL'] ?? '';
    return this.executeAndHeal(config.specFiles, targetUrl, { ...config, dryRun: false });
  }

  /** Shared: run specs → classify failures → heal → report */
  private async executeAndHeal(
    specFiles: string[],
    targetUrl: string,
    config: OrchestratorConfig
  ): Promise<FinalReport> {
    const results: TestRunResult[] = await this.executor.runSpecs(specFiles);

    const allFailures: ClassifiedFailure[] = [];
    for (const result of results) {
      const classified = await this.failureAnalyzer.classifyFailures(result);
      allFailures.push(...classified);
    }

    const healable = allFailures.filter(f => f.isHealable);
    const unhealed: ClassifiedFailure[] = [];
    const sessions: HealingSession[] = [];

    if (healable.length > 0 && !config.dryRun && targetUrl) {
      const healer = new Healer(config.guardrails);
      const session = await healer.healSession(healable, targetUrl);
      sessions.push(session);

      const healedNames = new Set(
        session.attempts
          .filter(a => a.action === 'patched' && a.rerunResult === 'passed')
          .map(a => a.testName)
      );
      unhealed.push(...allFailures.filter(f => !f.isHealable));
      unhealed.push(...healable.filter(f => !healedNames.has(f.testCase.testName)));
    } else {
      unhealed.push(...allFailures);
    }

    return this.reporter.generateReport(results, sessions, unhealed);
  }
}
