import { Page } from '@playwright/test';
import type { ElementInfo, RankedLocatorSet } from '../types/locator.types.js';
import { DomScanner } from './dom-scanner.js';
import { LocatorRanker } from './locator-ranker.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('locator-resolver');

/**
 * Orchestrates DomScanner + LocatorRanker to produce ranked locator sets
 * for all interactive elements on a page or for a specific element by hint.
 */
export class LocatorResolver {
  constructor(private page: Page) {}

  /** Scan all interactive elements and return ranked locator sets */
  async resolveAll(scope?: string): Promise<RankedLocatorSet[]> {
    const scanner = new DomScanner(this.page);
    const ranker = new LocatorRanker(this.page);

    const elements = await scanner.scanInteractiveElements(scope);
    const url = this.page.url();
    const timestamp = new Date().toISOString();

    const results: RankedLocatorSet[] = [];

    for (const element of elements) {
      const locators = await ranker.rankElement(element);
      if (locators.length === 0) continue;

      results.push({
        element,
        locators,
        recommended: locators[0],
        timestamp,
        url,
      });
    }

    logger.info(`Resolved locators for ${results.length} / ${elements.length} elements`);
    return results;
  }

  /**
   * Find the best-matching element by hint fields and return its ranked locator set.
   * Matches on testId, ariaLabel, textContent, or role (in that priority order).
   */
  async resolveForElement(
    page: Page,
    hint: Partial<ElementInfo>
  ): Promise<RankedLocatorSet | null> {
    const scanner = new DomScanner(page);
    const ranker = new LocatorRanker(page);
    const elements = await scanner.scanInteractiveElements();

    const match = elements.find((el) => {
      if (hint.testId && el.testId === hint.testId) return true;
      if (hint.ariaLabel && el.ariaLabel === hint.ariaLabel) return true;
      if (hint.textContent && el.textContent === hint.textContent) return true;
      if (hint.role && el.role === hint.role) return true;
      return false;
    });

    if (!match) {
      logger.debug('resolveForElement: no match found for hint', hint);
      return null;
    }

    const locators = await ranker.rankElement(match);
    if (locators.length === 0) return null;

    return {
      element: match,
      locators,
      recommended: locators[0],
      timestamp: new Date().toISOString(),
      url: page.url(),
    };
  }
}
