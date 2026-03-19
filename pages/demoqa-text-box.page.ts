import { Page, Locator } from '@playwright/test';
import { BasePage } from './base.page.js';

/**
 * Page Object for DemoQA Text Box.
 * URL: {baseURL}/text-box
 */
export class DemoQATextBoxPage extends BasePage {
  // Form fields
  readonly fullNameInput: Locator;
  readonly emailInput: Locator;
  readonly currentAddressTextarea: Locator;
  readonly permanentAddressTextarea: Locator;
  readonly submitButton: Locator;

  // Output section (values are inside #output)
  readonly outputSection: Locator;
  readonly outputName: Locator;
  readonly outputEmail: Locator;
  readonly outputCurrentAddress: Locator;
  readonly outputPermanentAddress: Locator;

  constructor(page: Page) {
    super(page);

    // Full Name input has stable id `userName` on DemoQA
    this.fullNameInput = page.locator('#userName');
    this.emailInput = page.locator('#userEmail');
    this.currentAddressTextarea = page.locator('#currentAddress');
    // Permanent Address input has stable id `permanentAddress`
    this.permanentAddressTextarea = page.locator('#permanentAddress');
    this.submitButton = page.getByRole('button', { name: 'Submit' });

    // Inputs reuse ids like #currentAddress; scope output locators to #output to avoid collisions.
    this.outputSection = page.locator('#output');
    this.outputName = this.outputSection.locator('#name');
    this.outputEmail = this.outputSection.locator('#email');
    this.outputCurrentAddress = this.outputSection.locator('#currentAddress');
    this.outputPermanentAddress = this.outputSection.locator('#permanentAddress');
  }

  get url(): string {
    return '/text-box';
  }

  async navigateToTextBox(): Promise<void> {
    await this.goto();
    await this.page.waitForLoadState('domcontentloaded');

    // Dismiss known DemoQA ad/consent overlays that can cover inputs.
    await this.page.evaluate(() => {
      document.querySelectorAll('#fixedban, .fc-consent-root').forEach(el => el.remove());
    });
  }

  async fillFullName(fullName: string): Promise<void> {
    await this.fullNameInput.fill(fullName);
  }

  async fillEmail(email: string): Promise<void> {
    await this.emailInput.fill(email);
  }

  async fillCurrentAddress(address: string): Promise<void> {
    await this.currentAddressTextarea.fill(address);
  }

  async fillPermanentAddress(address: string): Promise<void> {
    await this.permanentAddressTextarea.fill(address);
  }

  async submit(): Promise<void> {
    await this.submitButton.scrollIntoViewIfNeeded();
    await this.submitButton.click();
    await this.outputSection.waitFor({ state: 'visible' });
  }
}

