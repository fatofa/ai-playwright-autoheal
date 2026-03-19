import 'dotenv/config';

/** Central application configuration loaded from environment variables */
export interface AppConfig {
  /** Target base URL for test execution (from BASE_URL env var) */
  baseUrl: string;
  /** Default URL path appended to baseUrl (from DEFAULT_TEST_PATH env var) */
  defaultPath: string;
  /** Glob for default spec files (from DEFAULT_SPECS_GLOB env var) */
  defaultSpecsGlob: string;
  /** Minimum confidence required for auto-healing patches (from HEALING_CONFIDENCE_THRESHOLD env var) */
  healingConfidenceThreshold: number;
  /** Anthropic API key */
  anthropicApiKey: string;
  /** Run browsers in headless mode */
  headless: boolean;
  /** Playwright browser */
  browser: string;
}

/**
 * Load and validate application configuration from environment variables.
 * BASE_URL is optional at load time — CLI validates presence before use.
 */
export function loadConfig(): AppConfig {
  return {
    baseUrl: process.env.BASE_URL ?? '',
    defaultPath: process.env.DEFAULT_TEST_PATH ?? '/',
    defaultSpecsGlob: process.env.DEFAULT_SPECS_GLOB ?? 'tests/generated/*.spec.ts',
    healingConfidenceThreshold: parseFloat(process.env.HEALING_CONFIDENCE_THRESHOLD ?? '0.85'),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
    headless: process.env.HEADLESS !== 'false',
    browser: process.env.BROWSER ?? 'chromium',
  };
}

/** Singleton config instance */
export const config = loadConfig();
