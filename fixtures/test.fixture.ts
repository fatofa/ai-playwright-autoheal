import { test as base, expect, Page } from '@playwright/test';

/** Minimal wrapper enabling auto-healing context on a Page */
export interface AutoHealPage {
  page: Page;
  /** True when auto-healing is enabled for this test run */
  healingEnabled: boolean;
}

type AutoHealFixtures = {
  autoHealPage: AutoHealPage;
};

/** Extended Playwright test with auto-healing fixture */
export const test = base.extend<AutoHealFixtures>({
  autoHealPage: async ({ page }, use) => {
    const healingEnabled = process.env.AUTO_HEAL !== 'false';
    await use({ page, healingEnabled });
  },
});

export { expect };
