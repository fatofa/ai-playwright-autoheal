import { test, expect } from '@playwright/test';
import { DemoQATextBoxPage } from '../../pages/demoqa-text-box.page.js';
import { validTextBox } from '../../data/demoqa/text-box.data.js';

/**
 * DemoQA Text Box E2E Tests
 * Target: {baseURL}/text-box (baseURL set via BASE_URL env or playwright.config.ts)
 */

test.describe('DemoQA Text Box', () => {
  let textBoxPage: DemoQATextBoxPage;

  test.beforeEach(async ({ page }) => {
    textBoxPage = new DemoQATextBoxPage(page);
    await textBoxPage.navigateToTextBox();
  });

  test('should submit text box form and verify output values', async () => {
    const data = validTextBox.complete;

    await textBoxPage.fillFullName(data.fullName);
    await textBoxPage.fillEmail(data.email);
    await textBoxPage.fillCurrentAddress(data.currentAddress);
    await textBoxPage.fillPermanentAddress(data.permanentAddress);
    await textBoxPage.submit();

    await expect(textBoxPage.outputSection).toBeVisible();
    await expect(textBoxPage.outputName).toContainText(data.fullName);
    await expect(textBoxPage.outputEmail).toContainText(data.email);
    await expect(textBoxPage.outputCurrentAddress).toContainText(data.currentAddress);
    await expect(textBoxPage.outputPermanentAddress).toContainText(data.permanentAddress);
  });
});
