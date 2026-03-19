/**
 * Test Generator Agent
 * Generates runnable Playwright TypeScript spec files and page objects
 * from an ExtendedTestPlan using Claude's code generation capabilities.
 */
import { writeFile } from 'fs/promises';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';
import { askClaude } from '../utils/claude-client.js';
import { createLogger } from '../utils/logger.js';
import { ensureDir } from '../utils/file-utils.js';
import type { ExtendedTestPlan, PlannedPageObject, PlannedSpec, GeneratedFiles } from '../types/test-plan.types.js';

const log = createLogger('test-generator');
const execAsync = promisify(exec);
const __dirname = dirname(fileURLToPath(import.meta.url));

/** Security patterns that should not appear in generated code */
const DANGEROUS_PATTERNS = ['eval(', 'exec(', 'fs.rm(', 'child_process', '__proto__'];

function loadPromptTemplate(name: string): string {
  const templatePath = join(__dirname, '../../ai/prompts', `${name}.md`);
  try {
    return readFileSync(templatePath, 'utf-8');
  } catch {
    return '';
  }
}

/** Strip markdown code fences if Claude wraps output in them */
function extractCode(raw: string): string {
  const fenceMatch = raw.match(/```(?:typescript|ts)?\n([\s\S]*?)```/);
  return fenceMatch ? fenceMatch[1].trim() : raw.trim();
}

/** Warn if generated code contains dangerous patterns */
function auditCode(code: string, filePath: string): void {
  for (const pattern of DANGEROUS_PATTERNS) {
    if (code.includes(pattern)) {
      log.warn(`Security: dangerous pattern "${pattern}" found in generated ${filePath}`);
    }
  }
}

/** Generate a single page object file */
async function generatePageObject(po: PlannedPageObject, systemPrompt: string): Promise<void> {
  const userMessage = [
    `Generate a Playwright TypeScript page object class with these details:`,
    ``,
    `Class Name: ${po.className}`,
    `File Path: ${po.filePath}`,
    `URL: ${po.url}`,
    ``,
    `Elements:`,
    po.elements.map((e) => `  - ${e.name}: ${e.locatorExpression}`).join('\n'),
    ``,
    `Methods:`,
    po.methods.map((m) => `  - ${m.name}: ${m.description}`).join('\n'),
  ].join('\n');

  const raw = await askClaude(systemPrompt, userMessage, { maxTokens: 2048 });
  const code = extractCode(raw);
  auditCode(code, po.filePath);

  await ensureDir(dirname(po.filePath));
  await writeFile(po.filePath, code, 'utf-8');
  log.info(`Generated page object: ${po.filePath}`);
}

/** Generate a single spec file */
async function generateSpec(spec: PlannedSpec, systemPrompt: string): Promise<void> {
  const userMessage = [
    `Generate a complete Playwright TypeScript spec file:`,
    ``,
    `File Path: ${spec.filePath}`,
    ``,
    `Test Cases:`,
    spec.testCases
      .map(
        (tc) =>
          `  Test: "${tc.name}"\n  Flow: ${tc.flow.name}\n  Steps: ${tc.flow.steps.join(' → ')}\n  Expected: ${tc.flow.expectedOutcome}\n  Locators: ${tc.locators.join(', ')}`
      )
      .join('\n\n'),
  ].join('\n');

  const raw = await askClaude(systemPrompt, userMessage, { maxTokens: 4096 });
  const code = extractCode(raw);
  auditCode(code, spec.filePath);

  await ensureDir(dirname(spec.filePath));
  await writeFile(spec.filePath, code, 'utf-8');
  log.info(`Generated spec: ${spec.filePath}`);
}

/** Try running tsc --noEmit and log result without throwing */
async function tryTypeCheck(): Promise<void> {
  try {
    await execAsync('npx tsc --noEmit', { cwd: process.cwd() });
    log.info('TypeScript compile check passed');
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log.warn(`TypeScript compile check warnings/errors:\n${msg}`);
  }
}

export class TestGenerator {
  /**
   * Generate all spec files and page objects from an ExtendedTestPlan.
   * Runs a non-fatal compile check after generation.
   */
  async generate(plan: ExtendedTestPlan): Promise<GeneratedFiles> {
    const specSystemPrompt = loadPromptTemplate('test-generator-spec');
    const poSystemPrompt = loadPromptTemplate('test-generator-po');

    const generatedPageObjects: string[] = [];
    const generatedSpecs: string[] = [];

    // Generate page objects first (specs import them)
    for (const po of plan.pageObjects) {
      await generatePageObject(po, poSystemPrompt);
      generatedPageObjects.push(po.filePath);
    }

    // Generate spec files
    for (const spec of plan.specFiles) {
      await generateSpec(spec, specSystemPrompt);
      generatedSpecs.push(spec.filePath);
    }

    log.info(`Generation complete: ${generatedSpecs.length} specs, ${generatedPageObjects.length} page objects`);

    await tryTypeCheck();

    return { specs: generatedSpecs, pageObjects: generatedPageObjects };
  }
}
