import { test, expect } from '@playwright/test';
import { DomScanner } from '../../src/tools/dom-scanner.js';
import { LocatorRanker } from '../../src/tools/locator-ranker.js';
import { LocatorResolver } from '../../src/tools/locator-resolver.js';

const TEST_URL = 'https://playwright.dev';

test.describe('DomScanner', () => {
  test('returns array of ElementInfo from playwright.dev', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const elements = await scanner.scanInteractiveElements();
    expect(Array.isArray(elements)).toBe(true);
    expect(elements.length).toBeGreaterThan(0);
  });

  test('all elements have required fields: tagName, isVisible, xpath, cssPath', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const elements = await scanner.scanInteractiveElements();
    for (const el of elements) {
      expect(typeof el.tagName).toBe('string');
      expect(el.tagName.length).toBeGreaterThan(0);
      expect(typeof el.isVisible).toBe('boolean');
      expect(typeof el.xpath).toBe('string');
      expect(el.xpath.startsWith('/')).toBe(true);
      expect(typeof el.cssPath).toBe('string');
      expect(el.cssPath.length).toBeGreaterThan(0);
    }
  });

  test('getElementCount returns a number >= 0', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const count = await scanner.getElementCount('a');
    expect(typeof count).toBe('number');
    expect(count).toBeGreaterThanOrEqual(0);
  });
});

test.describe('LocatorRanker', () => {
  test('returns ScoredLocator[] sorted descending by totalScore', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const elements = await scanner.scanInteractiveElements();
    expect(elements.length).toBeGreaterThan(0);

    const ranker = new LocatorRanker(page);
    const locators = await ranker.rankElement(elements[0]);
    expect(Array.isArray(locators)).toBe(true);

    for (let i = 1; i < locators.length; i++) {
      expect(locators[i - 1].totalScore).toBeGreaterThanOrEqual(locators[i].totalScore);
    }
  });

  test('top scored locator has totalScore > 0.5 for a visible element', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const elements = await scanner.scanInteractiveElements();
    const visibleEl = elements.find((el) => el.isVisible && el.isEnabled);
    expect(visibleEl).toBeDefined();

    const ranker = new LocatorRanker(page);
    const locators = await ranker.rankElement(visibleEl!);
    expect(locators.length).toBeGreaterThan(0);
    expect(locators[0].totalScore).toBeGreaterThan(0.5);
  });

  test('getByTestId strategy scores higher than xpath when testId available', async ({ page }) => {
    await page.goto(TEST_URL);
    const scanner = new DomScanner(page);
    const elements = await scanner.scanInteractiveElements();
    const withTestId = elements.find((el) => el.testId);

    if (!withTestId) {
      test.skip(); // no testId elements on this page — skip gracefully
      return;
    }

    const ranker = new LocatorRanker(page);
    const locators = await ranker.rankElement(withTestId);
    const testIdLoc = locators.find((l) => l.strategy === 'getByTestId');
    const xpathLoc = locators.find((l) => l.strategy === 'xpath');

    if (testIdLoc && xpathLoc) {
      expect(testIdLoc.totalScore).toBeGreaterThan(xpathLoc.totalScore);
    } else {
      expect(testIdLoc).toBeDefined();
    }
  });
});

test.describe('LocatorResolver', () => {
  test('resolveAll() returns RankedLocatorSet[] with recommended locator', async ({ page }) => {
    await page.goto(TEST_URL);
    const resolver = new LocatorResolver(page);
    const results = await resolver.resolveAll();
    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);

    for (const set of results) {
      expect(set.recommended).toBeDefined();
      expect(set.recommended.totalScore).toBeGreaterThan(0);
      expect(set.timestamp).toBeTruthy();
      expect(set.url).toContain('playwright.dev');
    }
  });
});
