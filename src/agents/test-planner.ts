/**
 * Test Planner Agent
 * Maps TestRequirements + locator data into a detailed ExtendedTestPlan
 * with spec files, page objects, fixtures, and suite configuration.
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { askClaudeStructured } from '../utils/claude-client.js';
import { createLogger } from '../utils/logger.js';
import type { TestRequirements, ExtendedTestPlan } from '../types/test-plan.types.js';
import type { RankedLocatorSet } from '../types/locator.types.js';

const log = createLogger('test-planner');

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadPromptTemplate(name: string): string {
  const templatePath = join(__dirname, '../../ai/prompts', `${name}.md`);
  try {
    return readFileSync(templatePath, 'utf-8');
  } catch {
    return 'You are a Playwright test automation expert. Create a detailed test plan.';
  }
}

/** JSON schema for the create_test_plan tool */
const TEST_PLAN_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    specFiles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          filePath: { type: 'string' },
          testCases: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                flow: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    steps: { type: 'array', items: { type: 'string' } },
                    expectedOutcome: { type: 'string' },
                    priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                  },
                  required: ['name', 'steps', 'expectedOutcome', 'priority'],
                },
                locators: { type: 'array', items: { type: 'string' } },
              },
              required: ['name', 'flow', 'locators'],
            },
          },
        },
        required: ['filePath', 'testCases'],
      },
    },
    pageObjects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          filePath: { type: 'string' },
          className: { type: 'string' },
          url: { type: 'string' },
          elements: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                locatorExpression: { type: 'string' },
              },
              required: ['name', 'locatorExpression'],
            },
          },
          methods: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                description: { type: 'string' },
              },
              required: ['name', 'description'],
            },
          },
        },
        required: ['filePath', 'className', 'url', 'elements', 'methods'],
      },
    },
    fixtures: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          filePath: { type: 'string' },
          name: { type: 'string' },
          setup: { type: 'string' },
          teardown: { type: 'string' },
        },
        required: ['filePath', 'name', 'setup'],
      },
    },
    testData: { type: 'array', items: { type: 'object' } },
    suiteConfig: {
      type: 'object',
      properties: {
        parallel: { type: 'boolean' },
        retries: { type: 'integer' },
        timeout: { type: 'integer' },
      },
      required: ['parallel', 'retries', 'timeout'],
    },
  },
  required: ['specFiles', 'pageObjects', 'fixtures', 'testData', 'suiteConfig'],
};

/** Build locator summary string for injection into the planner prompt */
function summarizeLocators(locatorSets: RankedLocatorSet[]): string {
  if (locatorSets.length === 0) return 'No locator data available.';

  return locatorSets
    .map((set) => {
      const top = set.recommended;
      return `- Element: ${set.element.tagName}${set.element.id ? `#${set.element.id}` : ''} → ${top.playwrightExpression} (score=${top.totalScore.toFixed(2)})`;
    })
    .join('\n');
}

export class TestPlanner {
  /**
   * Create an ExtendedTestPlan from requirements and optional locator data.
   * Critical/high priority flows get their own spec files; medium/low are grouped.
   */
  async plan(
    requirements: TestRequirements,
    locatorSets: RankedLocatorSet[] = []
  ): Promise<ExtendedTestPlan> {
    log.info(`Planning tests for ${requirements.flows.length} flows...`);
    const systemPrompt = loadPromptTemplate('test-planner');

    const locatorSummary = summarizeLocators(locatorSets);

    const userMessage = [
      `Create a detailed Playwright test plan for the following requirements:`,
      ``,
      `Flows (${requirements.flows.length}):`,
      requirements.flows.map((f) => `  - [${f.priority}] ${f.name}: ${f.steps.join(' → ')}`).join('\n'),
      ``,
      `Preconditions: ${requirements.preconditions.join(', ') || 'none'}`,
      `Edge Cases: ${requirements.edgeCases.join(', ') || 'none'}`,
      `Auth Required: ${requirements.authRequired}`,
      `Complexity: ${requirements.estimatedComplexity}`,
      ``,
      `Available Locators:`,
      locatorSummary,
    ].join('\n');

    const plan = await askClaudeStructured<ExtendedTestPlan>(
      systemPrompt,
      userMessage,
      'create_test_plan',
      'Create a detailed Playwright test plan with spec files, page objects, and fixtures',
      TEST_PLAN_SCHEMA
    );

    log.info(`Plan created: ${plan.specFiles.length} spec files, ${plan.pageObjects.length} page objects`);
    return plan;
  }
}
