import { Page } from '@playwright/test';
import type { ElementInfo } from '../types/locator.types.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('dom-scanner');

/** Interactive element CSS selector for scanning */
const INTERACTIVE_SELECTOR =
  'button, input, select, textarea, a[href], [role], [data-testid], [aria-label]';

/**
 * Scans the DOM for interactive elements and extracts structured metadata.
 * Uses page.evaluate() with a fully self-contained callback.
 */
export class DomScanner {
  constructor(private page: Page) {}

  /**
   * Scan interactive elements in the page (or within a CSS scope selector).
   * Returns de-duplicated ElementInfo array filtered to elements with useful attributes.
   */
  async scanInteractiveElements(scope?: string): Promise<ElementInfo[]> {
    const selector = INTERACTIVE_SELECTOR;

    const elements = await this.page.evaluate(
      ({ selector, scope }: { selector: string; scope?: string }) => {
        /** Build XPath by walking ancestor chain */
        function getXPath(el: Element): string {
          const parts: string[] = [];
          let node: Element | null = el;
          while (node && node.nodeType === 1) {
            const current: Element = node;
            const tag = current.tagName.toLowerCase();
            const parentEl: Element | null = current.parentElement;
            let part = tag;
            if (parentEl) {
              const same = Array.from(parentEl.children).filter(
                (c: Element) => c.tagName === current.tagName
              );
              if (same.length > 1) {
                part = `${tag}[${same.indexOf(current) + 1}]`;
              }
            }
            parts.unshift(part);
            node = parentEl;
          }
          return '/' + parts.join('/');
        }

        /** Build CSS path up to 4 ancestor levels, prefer #id */
        function getCssPath(el: Element): string {
          const parts: string[] = [];
          let node: Element | null = el;
          let depth = 0;
          while (node && node.nodeType === 1 && depth < 4) {
            const current: Element = node;
            const tag = current.tagName.toLowerCase();
            if (current.id) {
              parts.unshift(`#${current.id}`);
              break;
            }
            const parentEl: Element | null = current.parentElement;
            if (parentEl) {
              const same = Array.from(parentEl.children).filter(
                (c: Element) => c.tagName === current.tagName
              );
              const idx = same.indexOf(current) + 1;
              parts.unshift(same.length > 1 ? `${tag}:nth-child(${idx})` : tag);
            } else {
              parts.unshift(tag);
            }
            node = parentEl;
            depth++;
          }
          return parts.join(' > ');
        }

        const root: Element = scope
          ? (document.querySelector(scope) ?? document.body)
          : document.body;

        const nodeList = root.querySelectorAll(selector);
        const seen = new Set<Element>();
        const results: ElementInfo[] = [];

        nodeList.forEach((el) => {
          if (seen.has(el)) return;
          seen.add(el);

          const rect = el.getBoundingClientRect();
          const isVisible = rect.width > 0 && rect.height > 0;
          const isEnabled = !(el as HTMLInputElement).disabled;

          const tagName = el.tagName.toLowerCase();
          const id = el.id || undefined;
          const testId = el.getAttribute('data-testid') || undefined;
          const role = el.getAttribute('role') || undefined;
          const ariaLabel = el.getAttribute('aria-label') || undefined;
          const placeholder = (el as HTMLInputElement).placeholder || undefined;
          let textContent = (el.textContent || '').trim().slice(0, 100) || undefined;
          // Sanitize: blank out password-like patterns
          if (textContent && /password|secret|token/i.test(textContent)) {
            textContent = '[REDACTED]';
          }
          const className = el.className || undefined;
          const name = (el as HTMLInputElement).name || undefined;
          const type = (el as HTMLInputElement).type || undefined;
          const href = (el as HTMLAnchorElement).href || undefined;

          // Skip elements with no useful identifying attributes
          if (!testId && !role && !ariaLabel && !textContent && !id && !placeholder) return;

          const attrs: Record<string, string> = {};
          Array.from(el.attributes).forEach((a) => {
            attrs[a.name] = a.value;
          });

          const parent = el.parentElement;
          const parentInfo = parent
            ? {
                tagName: parent.tagName.toLowerCase(),
                id: parent.id || undefined,
                role: parent.getAttribute('role') || undefined,
              }
            : undefined;

          const siblings = parent ? parent.children.length : 0;
          const childIndex = parent
            ? Array.from(parent.children).indexOf(el as Element)
            : 0;

          results.push({
            tagName,
            id,
            testId,
            role,
            ariaLabel,
            placeholder,
            textContent,
            className,
            name,
            type,
            href,
            isVisible,
            isEnabled,
            boundingBox: isVisible
              ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
              : undefined,
            attributes: attrs,
            xpath: getXPath(el),
            cssPath: getCssPath(el),
            parentInfo,
            childIndex,
            siblings,
          });
        });

        return results;
      },
      { selector, scope }
    );

    logger.debug(`Scanned ${elements.length} interactive elements`);
    return elements as ElementInfo[];
  }

  /**
   * Return the number of elements matched by a Playwright locator expression string.
   * Returns 0 on any error.
   */
  async getElementCount(locatorExpression: string): Promise<number> {
    try {
      return await this.page.locator(locatorExpression).count();
    } catch {
      return 0;
    }
  }
}
