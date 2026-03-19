/**
 * Healer Helpers
 * Utility functions for the Healer class: locator extraction,
 * best-match finding, and element hint building from expression strings.
 */
import type { RankedLocatorSet, ElementInfo } from '../types/locator.types.js';

/**
 * Extract the broken locator expression from a failure's error context.
 * Checks error.locator field first, then parses from error message stack.
 */
export function extractBrokenLocator(error: { message: string; stack: string; locator?: string } | undefined): string | null {
  if (!error) return null;
  if (error.locator) return error.locator;

  // Try to find locator expression patterns in the stack trace
  const patterns = [
    /page\.(getByTestId|getByRole|getByText|getByLabel|getByPlaceholder)\([^)]+\)/,
    /locator\(['"`]([^'"`]+)['"`]\)/,
  ];
  for (const pattern of patterns) {
    const match = error.stack.match(pattern) ?? error.message.match(pattern);
    if (match) return match[0];
  }
  return null;
}

/**
 * Find best matching RankedLocatorSet for a broken locator expression.
 * Priority: testId match → role+name match → text match → highest score fallback.
 */
export function findBestMatch(
  brokenLocator: string,
  candidates: RankedLocatorSet[]
): RankedLocatorSet | null {
  if (candidates.length === 0) return null;

  // getByTestId('some-id') — extract testId value
  const testIdMatch = brokenLocator.match(/getByTestId\(['"`]([^'"`]+)['"`]\)/);
  if (testIdMatch) {
    const testId = testIdMatch[1];
    const found = candidates.find((c) => c.element.testId === testId);
    if (found) return found;
  }

  // getByRole('role', { name: 'label' }) — extract role and name
  const roleMatch = brokenLocator.match(/getByRole\(['"`]([^'"`]+)['"`](?:,\s*\{\s*name:\s*['"`]([^'"`]*)['"`])?/);
  if (roleMatch) {
    const role = roleMatch[1];
    const name = roleMatch[2];
    const found = candidates.find((c) => {
      if (c.element.role !== role) return false;
      if (name && c.element.ariaLabel !== name && c.element.textContent !== name) return false;
      return true;
    });
    if (found) return found;
  }

  // getByText('some text') — extract text content
  const textMatch = brokenLocator.match(/getByText\(['"`]([^'"`]+)['"`]\)/);
  if (textMatch) {
    const text = textMatch[1];
    const found = candidates.find(
      (c) => c.element.textContent?.includes(text)
    );
    if (found) return found;
  }

  // Fallback: highest totalScore from recommended locator
  return candidates.reduce((best, c) =>
    c.recommended.totalScore > best.recommended.totalScore ? c : best
  );
}

/**
 * Build a partial ElementInfo hint from a locator expression string.
 * Used when the original element is gone — we reconstruct hints from the expression.
 */
export function buildOriginalElementHint(locatorExpression: string): Partial<ElementInfo> {
  // getByTestId('some-id')
  const testIdMatch = locatorExpression.match(/getByTestId\(['"`]([^'"`]+)['"`]\)/);
  if (testIdMatch) {
    return { testId: testIdMatch[1], tagName: 'button' };
  }

  // getByRole('role', { name: 'label' })
  const roleMatch = locatorExpression.match(
    /getByRole\(['"`]([^'"`]+)['"`](?:,\s*\{\s*name:\s*['"`]([^'"`]*)['"`])?/
  );
  if (roleMatch) {
    return { role: roleMatch[1], ariaLabel: roleMatch[2], tagName: roleMatch[1] === 'button' ? 'button' : 'input' };
  }

  // getByLabel('label text')
  const labelMatch = locatorExpression.match(/getByLabel\(['"`]([^'"`]+)['"`]\)/);
  if (labelMatch) {
    return { ariaLabel: labelMatch[1], tagName: 'input' };
  }

  // getByText('text')
  const textMatch = locatorExpression.match(/getByText\(['"`]([^'"`]+)['"`]\)/);
  if (textMatch) {
    return { textContent: textMatch[1], tagName: 'span' };
  }

  // getByPlaceholder('placeholder')
  const placeholderMatch = locatorExpression.match(/getByPlaceholder\(['"`]([^'"`]+)['"`]\)/);
  if (placeholderMatch) {
    return { placeholder: placeholderMatch[1], tagName: 'input' };
  }

  return { tagName: 'div' };
}
