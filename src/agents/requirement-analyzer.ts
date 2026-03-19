/**
 * Requirement Analyzer Agent
 * Expands structured TestIntent into detailed TestRequirements with flows,
 * preconditions, edge cases, and complexity assessment.
 */
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { askClaudeStructured } from '../utils/claude-client.js';
import { createLogger } from '../utils/logger.js';
import type { TestIntent, TestRequirements } from '../types/test-plan.types.js';

const log = createLogger('requirement-analyzer');

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadPromptTemplate(name: string): string {
  const templatePath = join(__dirname, '../../ai/prompts', `${name}.md`);
  try {
    return readFileSync(templatePath, 'utf-8');
  } catch {
    return 'You are a test automation expert. Analyze requirements and create detailed test flows.';
  }
}

/** JSON schema for the analyze_test_requirements tool */
const REQUIREMENTS_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    flows: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          steps: { type: 'array', items: { type: 'string' } },
          expectedOutcome: { type: 'string' },
          priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        },
        required: ['name', 'steps', 'expectedOutcome', 'priority'],
      },
    },
    preconditions: { type: 'array', items: { type: 'string' } },
    edgeCases: { type: 'array', items: { type: 'string' } },
    testDataNeeds: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string' },
          source: { type: 'string', enum: ['fixture', 'api', 'generated'] },
          example: {},
        },
        required: ['name', 'type', 'source', 'example'],
      },
    },
    authRequired: { type: 'boolean' },
    estimatedComplexity: { type: 'string', enum: ['simple', 'moderate', 'complex'] },
  },
  required: ['flows', 'preconditions', 'edgeCases', 'testDataNeeds', 'authRequired', 'estimatedComplexity'],
};

export class RequirementAnalyzer {
  /**
   * Expand TestIntent into detailed TestRequirements.
   * Throws if no flows are returned from analysis.
   */
  async analyze(intent: TestIntent): Promise<TestRequirements> {
    log.info(`Analyzing requirements for: ${intent.targetUrl}`);
    const systemPrompt = loadPromptTemplate('requirement-analyzer');

    const userMessage = [
      `Analyze the following test automation intent and expand it into detailed requirements:`,
      ``,
      `Action: ${intent.action}`,
      `Target URL: ${intent.targetUrl}`,
      `Description: ${intent.description}`,
      `User Flows: ${intent.userFlows.join(', ')}`,
      `Constraints: ${intent.constraints.join(', ') || 'none'}`,
    ].join('\n');

    const requirements = await askClaudeStructured<TestRequirements>(
      systemPrompt,
      userMessage,
      'analyze_test_requirements',
      'Analyze test intent and expand into detailed requirements with flows',
      REQUIREMENTS_SCHEMA
    );

    if (!requirements.flows || requirements.flows.length === 0) {
      throw new Error('RequirementAnalyzer returned no test flows — cannot proceed');
    }

    log.info(`Analyzed ${requirements.flows.length} flows (complexity=${requirements.estimatedComplexity})`);
    return requirements;
  }
}
