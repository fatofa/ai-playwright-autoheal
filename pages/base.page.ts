import { Page, Locator } from '@playwright/test';

/** Abstract base class for all Page Objects */
export abstract class BasePage {
  constructor(protected readonly page: Page) {}

  /** The URL path for this page */
  abstract get url(): string;

  /** Navigate to this page */
  async goto(): Promise<void> {
    await this.page.goto(this.url, { waitUntil: 'domcontentloaded' });
  }

  /** Wait for network idle */
  async waitForLoad(): Promise<void> {
    await this.page.waitForLoadState('networkidle');
  }

  // Locator helpers following priority order

  protected getByTestId(id: string): Locator {
    return this.page.getByTestId(id);
  }

  protected getByRole(
    role: Parameters<Page['getByRole']>[0],
    options?: Parameters<Page['getByRole']>[1]
  ): Locator {
    return this.page.getByRole(role, options);
  }

  protected getByLabel(text: string): Locator {
    return this.page.getByLabel(text);
  }

  protected getByPlaceholder(text: string): Locator {
    return this.page.getByPlaceholder(text);
  }

  protected getByText(text: string): Locator {
    return this.page.getByText(text);
  }
}
