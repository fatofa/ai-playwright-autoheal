import { Page, Locator } from '@playwright/test';
import { BasePage } from './base.page.js';

/**
 * Page Object for DemoQA Automation Practice Form.
 * URL: {baseURL}/automation-practice-form
 * All locators follow the framework priority: role > label > placeholder > text > css.
 */
export class DemoQAFormPage extends BasePage {
  // Form fields
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly mobileInput: Locator;
  readonly submitButton: Locator;

  // Confirmation modal
  readonly confirmationModal: Locator;
  readonly confirmationTitle: Locator;
  readonly confirmationTable: Locator;

  constructor(page: Page) {
    super(page);
    this.firstNameInput = page.getByPlaceholder('First Name');
    this.lastNameInput = page.getByPlaceholder('Last Name');
    // Mobile field: use placeholder-based locator per DemoQA notes
    this.mobileInput = page.getByPlaceholder('Mobile Number');
    this.submitButton = page.getByRole('button', { name: 'Submit' });
    // Scope the modal locator to the specific confirmation dialog text,
    // to avoid accidental matching of other dialog instances.
    this.confirmationModal = page.getByRole('dialog').filter({
      hasText: 'Thanks for submitting the form',
    });
    this.confirmationTitle = this.confirmationModal.getByText('Thanks for submitting the form', {
      exact: true,
    });
    this.confirmationTable = page.locator('.table-responsive');
  }

  get url(): string {
    return '/automation-practice-form';
  }

  /** Navigate to the Practice Form page */
  async navigateToForm(): Promise<void> {
    await this.goto();
    await this.page.waitForLoadState('domcontentloaded');
    // Dismiss any ads/overlays that may block interaction
    await this.page.evaluate(() => {
      document.querySelectorAll('#fixedban, .fc-consent-root').forEach(el => el.remove());
    });
  }

  /** Fill first and last name */
  async fillName(firstName: string, lastName: string): Promise<void> {
    await this.firstNameInput.fill(firstName);
    await this.lastNameInput.fill(lastName);
  }

  /** Select gender radio button by label (Male | Female | Other) */
  async selectGender(gender: 'Male' | 'Female' | 'Other'): Promise<void> {
    // Gender radios are hidden inputs — click the label instead
    await this.page.getByText(gender, { exact: true }).click();
  }

  /** Fill mobile number */
  async fillMobile(mobile: string): Promise<void> {
    await this.mobileInput.fill(mobile);
  }

  /** Submit the form and wait for confirmation modal */
  async submitForm(): Promise<void> {
    await this.submitButton.scrollIntoViewIfNeeded();
    await this.submitButton.click();
    await this.confirmationModal.waitFor({ state: 'visible' });
  }

  /** Get cell value from the confirmation modal table by row label */
  async getConfirmationValue(label: string): Promise<string> {
    const row = this.page.locator('.table-responsive tr', { hasText: label });
    const cell = row.locator('td').last();
    return cell.innerText();
  }

  /** Close the confirmation modal */
  async closeModal(): Promise<void> {
    // DemoQA notes: modal close button has stable id `closeLargeModal`
    // Some overlays/banners may re-appear after form submission, so re-check before clicking.
    await this.page.evaluate(() => {
      document.querySelectorAll('#fixedban, .fc-consent-root').forEach(el => el.remove());
    });
    const closeButton = this.confirmationModal.locator('#closeLargeModal');
    await closeButton.scrollIntoViewIfNeeded();
    // Force-click to bypass any transient coverage during modal transitions/ads.
    await closeButton.click({ force: true });
    await this.confirmationModal.waitFor({ state: 'hidden' });
  }
}
