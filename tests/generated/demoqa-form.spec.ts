import { test, expect } from '@playwright/test';
import { DemoQAFormPage } from '../../pages/demoqa-form.page.js';
import { validSubmissions } from '../../data/demoqa/practice-form.data.js';

/**
 * DemoQA Practice Form E2E Tests
 * Target: {baseURL}/automation-practice-form (baseURL set via BASE_URL env or playwright.config.ts)
 *
 * Tests the full form submission flow and modal confirmation.
 * Compatible with the auto-healing framework locator system.
 */

test.describe('DemoQA Practice Form', () => {
  let formPage: DemoQAFormPage;

  test.beforeEach(async ({ page }) => {
    formPage = new DemoQAFormPage(page);
    await formPage.navigateToForm();
  });

  test('should submit required fields and show correct values in confirmation modal', async () => {
    const data = validSubmissions.john;

    await formPage.fillName(data.firstName, data.lastName);
    await formPage.selectGender(data.gender);
    await formPage.fillMobile(data.mobile);
    await formPage.submitForm();

    await expect(formPage.confirmationModal).toBeVisible();
    await expect(formPage.confirmationTitle).toBeVisible();

    const studentName = await formPage.getConfirmationValue('Student Name');
    const submittedGender = await formPage.getConfirmationValue('Gender');
    const submittedMobile = await formPage.getConfirmationValue('Mobile');

    expect(studentName).toContain(`${data.firstName} ${data.lastName}`);
    expect(submittedGender).toBe(data.gender);
    expect(submittedMobile).toBe(data.mobile);
  });

  test('should fill required fields and submit form successfully', async () => {
    const data = validSubmissions.john;

    await formPage.fillName(data.firstName, data.lastName);
    await formPage.selectGender(data.gender);
    await formPage.fillMobile(data.mobile);
    await formPage.submitForm();

    await expect(formPage.confirmationModal).toBeVisible();
    await expect(formPage.confirmationTitle).toBeVisible();
  });

  test('should display submitted name in confirmation modal', async () => {
    const data = validSubmissions.jane;

    await formPage.fillName(data.firstName, data.lastName);
    await formPage.selectGender(data.gender);
    await formPage.fillMobile(data.mobile);
    await formPage.submitForm();

    const studentName = await formPage.getConfirmationValue('Student Name');
    expect(studentName).toContain(`${data.firstName} ${data.lastName}`);
  });

  test('should display submitted mobile in confirmation modal', async () => {
    const data = validSubmissions.alex;

    await formPage.fillName(data.firstName, data.lastName);
    await formPage.selectGender(data.gender);
    await formPage.fillMobile(data.mobile);
    await formPage.submitForm();

    const mobile = await formPage.getConfirmationValue('Mobile');
    expect(mobile).toBe(data.mobile);
  });

  test('should display correct gender in confirmation modal', async () => {
    const data = validSubmissions.sam;

    await formPage.fillName(data.firstName, data.lastName);
    await formPage.selectGender(data.gender);
    await formPage.fillMobile(data.mobile);
    await formPage.submitForm();

    const gender = await formPage.getConfirmationValue('Gender');
    expect(gender).toBe(data.gender);
  });
});
