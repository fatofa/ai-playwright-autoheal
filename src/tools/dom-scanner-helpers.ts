/**
 * Helpers that run INSIDE page.evaluate() — must be serialized as strings
 * and injected. Exported as plain string functions for use in DomScanner.
 * NOTE: These are NOT called inside evaluate(); they serve as reference
 * implementations. The actual evaluate() in dom-scanner.ts inlines equivalent logic.
 */

/**
 * Build an XPath string for a DOM element by walking parent chain.
 * Returns a path like /html/body/div[2]/span[1]
 */
export function buildXPath(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.nodeType === Node.ELEMENT_NODE) {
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

/**
 * Build a CSS path up to 4 ancestor levels.
 * Prefers #id when available, else tag:nth-child(n).
 */
export function buildCssPath(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  let depth = 0;
  while (node && node.nodeType === Node.ELEMENT_NODE && depth < 4) {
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
