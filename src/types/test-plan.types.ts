/** Structured intent parsed from natural language prompt */
export interface ParsedIntent {
  targetUrl: string;
  flowDescription: string;
  scenarios: TestScenario[];
  preconditions: string[];
  assumptions: string[];
  tags: string[];
}

export interface TestScenario {
  id: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  steps: TestStep[];
  expectedOutcome: string;
  edgeCases: string[];
}

export interface TestStep {
  order: number;
  action: 'navigate' | 'click' | 'fill' | 'select' | 'assert' | 'wait' | 'hover' | 'custom';
  target: string;
  value?: string;
  assertion?: string;
}

/** Test plan output from TestPlanner agent */
export interface TestPlan {
  id: string;
  createdAt: string;
  promptSummary: string;
  intent: ParsedIntent;
  suiteStrategy: SuiteStrategy;
  generatedFiles: string[];
}

export interface SuiteStrategy {
  fixtureApproach: 'shared_context' | 'isolated';
  storageState: boolean;
  parallelism: boolean;
  tagging: string[];
}

/** Structured intent from Prompt Interpreter */
export interface TestIntent {
  action: 'generate' | 'heal' | 'validate' | 'explore';
  targetUrl: string;
  description: string;
  userFlows: string[];
  constraints: string[];
  environment: Record<string, string>;
}

/** Expanded requirements from Requirement Analyzer */
export interface TestRequirements {
  flows: TestFlow[];
  preconditions: string[];
  edgeCases: string[];
  testDataNeeds: TestDataNeed[];
  authRequired: boolean;
  estimatedComplexity: 'simple' | 'moderate' | 'complex';
}

export interface TestFlow {
  name: string;
  steps: string[];
  expectedOutcome: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface TestDataNeed {
  name: string;
  type: string;
  source: 'fixture' | 'api' | 'generated';
  example: unknown;
}

/** Extended plan with spec + page object details */
export interface ExtendedTestPlan {
  specFiles: PlannedSpec[];
  pageObjects: PlannedPageObject[];
  fixtures: PlannedFixture[];
  testData: TestDataNeed[];
  suiteConfig: {
    parallel: boolean;
    retries: number;
    timeout: number;
  };
}

export interface PlannedSpec {
  filePath: string;
  testCases: { name: string; flow: TestFlow; locators: string[] }[];
}

export interface PlannedPageObject {
  filePath: string;
  className: string;
  url: string;
  elements: { name: string; locatorExpression: string }[];
  methods: { name: string; description: string }[];
}

export interface PlannedFixture {
  filePath: string;
  name: string;
  setup: string;
  teardown?: string;
}

/** Output from TestGenerator */
export interface GeneratedFiles {
  specs: string[];
  pageObjects: string[];
}
