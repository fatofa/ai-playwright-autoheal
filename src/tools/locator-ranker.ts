import { Page } from '@playwright/test';
import type { ElementInfo, ScoredLocator, LocatorStrategy } from '../types/locator.types.js';
import { LOCATOR_PRIORITY } from '../types/locator.types.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('locator-ranker');

/** Weights for composite score calculation */
const WEIGHTS = {
  uniqueness: 0.30,
  visibility: 0.15,
  actionability: 0.15,
  semanticStability: 0.25,
  maintainability: 0.15,
};

/** Maintainability score per strategy */
const MAINTAINABILITY: Record<LocatorStrategy, number> = {
  getByTestId: 0.9,
  getByRole: 0.9,
  getByLabel: 0.9,
  getByPlaceholder: 0.8,
  getByText: 0.7,
  css: 0.5,
  xpath: 0.2,
};

type Candidate = { strategy: LocatorStrategy; value: string; expression: string };

/**
 * Ranks locator candidates for a given ElementInfo using deterministic scoring.
 * No AI involved — pure heuristic weights.
 */
export class LocatorRanker {
  constructor(private page: Page) {}

  /** Generate, verify, score and sort locator candidates for one element */
  async rankElement(element: ElementInfo): Promise<ScoredLocator[]> {
    const candidates = this.generateCandidates(element);
    if (candidates.length === 0) return [];

    const scored: ScoredLocator[] = [];

    for (const { strategy, value, expression } of candidates) {
      let matchCount = 0;
      try {
        matchCount = await this.page.locator(expression.replace(/^page\./, '')).count();
      } catch {
        // locator syntax error — skip
        continue;
      }

      const uniqueness = matchCount === 1 ? 1.0 : matchCount === 0 ? 0.0 : 0.5 / matchCount;
      const visibility = element.isVisible ? 1.0 : 0.3;
      const actionability = element.isEnabled && element.isVisible ? 1.0 : 0.3;
      const semanticStability = LOCATOR_PRIORITY[strategy] / 7;
      const maintainability = MAINTAINABILITY[strategy];

      const totalScore =
        uniqueness * WEIGHTS.uniqueness +
        visibility * WEIGHTS.visibility +
        actionability * WEIGHTS.actionability +
        semanticStability * WEIGHTS.semanticStability +
        maintainability * WEIGHTS.maintainability;

      if (totalScore <= 0.1) continue;

      scored.push({
        strategy,
        value,
        playwrightExpression: expression,
        scores: { uniqueness, visibility, actionability, semanticStability, maintainability },
        totalScore,
        isUnique: matchCount === 1,
        matchCount,
      });
    }

    scored.sort((a, b) => b.totalScore - a.totalScore);
    logger.debug(`Ranked ${scored.length} locators for <${element.tagName}>`);
    return scored;
  }

  /** Generate raw candidate locators for each applicable strategy */
  private generateCandidates(element: ElementInfo): Candidate[] {
    const candidates: Candidate[] = [];
    const { testId, role, ariaLabel, placeholder, textContent, cssPath, xpath } = element;

    if (testId) {
      candidates.push({
        strategy: 'getByTestId',
        value: testId,
        expression: `[data-testid="${testId}"]`,
      });
    }

    if (role) {
      const nameOpt = ariaLabel ? `, { name: '${ariaLabel.replace(/'/g, "\\'")}' }` : '';
      candidates.push({
        strategy: 'getByRole',
        value: role,
        expression: `getByRole('${role}'${nameOpt})`,
      });
    }

    if (ariaLabel) {
      candidates.push({
        strategy: 'getByLabel',
        value: ariaLabel,
        expression: `getByLabel('${ariaLabel.replace(/'/g, "\\'")}')`,
      });
    }

    if (placeholder) {
      candidates.push({
        strategy: 'getByPlaceholder',
        value: placeholder,
        expression: `getByPlaceholder('${placeholder.replace(/'/g, "\\'")}')`,
      });
    }

    const trimmedText = (textContent || '').trim();
    if (trimmedText.length >= 2 && trimmedText.length <= 50) {
      candidates.push({
        strategy: 'getByText',
        value: trimmedText,
        expression: `getByText('${trimmedText.replace(/'/g, "\\'")}', { exact: true })`,
      });
    }

    if (cssPath) {
      candidates.push({ strategy: 'css', value: cssPath, expression: cssPath });
    }

    // Only add xpath if no other strategy is available or as fallback
    const hasHigherStrategy = candidates.some((c) => c.strategy !== 'css');
    if (!hasHigherStrategy && xpath) {
      candidates.push({ strategy: 'xpath', value: xpath, expression: xpath });
    }

    return candidates;
  }
}
