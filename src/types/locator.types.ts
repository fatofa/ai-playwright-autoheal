/** Locator strategy priority (lower = higher priority) */
export type LocatorStrategy =
  | 'getByTestId'
  | 'getByRole'
  | 'getByLabel'
  | 'getByPlaceholder'
  | 'getByText'
  | 'css'
  | 'xpath';

/** A single locator candidate with scoring metadata */
export interface LocatorCandidate {
  strategy: LocatorStrategy;
  value: string;
  /** 0-1 score for each dimension */
  scores: LocatorScores;
  /** Weighted composite score */
  confidence: number;
  isUnique: boolean;
  isVisible: boolean;
  isActionable: boolean;
}

/** 7-component scoring model */
export interface LocatorScores {
  semantic_match: number;
  attribute_match: number;
  structure_match: number;
  context_match: number;
  visibility_score: number;
  uniqueness_score: number;
  actionability_score: number;
}

/** Historical record of a locator for a specific element */
export interface LocatorHistoryEntry {
  url: string;
  elementId: string;
  description: string;
  locators: LocatorHistoryRecord[];
  lastUpdated: string;
}

export interface LocatorHistoryRecord {
  strategy: LocatorStrategy;
  value: string;
  confidence: number;
  lastUsed: string;
  successCount: number;
  failCount: number;
}

/** Full locator history file schema */
export interface LocatorHistory {
  version: string;
  entries: LocatorHistoryEntry[];
}

/** Priority map: higher = better */
export const LOCATOR_PRIORITY: Record<LocatorStrategy, number> = {
  getByTestId: 7,
  getByRole: 6,
  getByLabel: 5,
  getByPlaceholder: 4,
  getByText: 3,
  css: 2,
  xpath: 1,
};

/** Raw DOM element data extracted via page.evaluate() */
export interface ElementInfo {
  tagName: string;
  id?: string;
  testId?: string;
  role?: string;
  ariaLabel?: string;
  placeholder?: string;
  textContent?: string;
  className?: string;
  name?: string;
  type?: string;
  href?: string;
  isVisible: boolean;
  isEnabled: boolean;
  boundingBox?: { x: number; y: number; width: number; height: number };
  attributes: Record<string, string>;
  xpath: string;
  cssPath: string;
  parentInfo?: { tagName: string; id?: string; role?: string };
  childIndex: number;
  siblings: number;
}

/** Scored locator candidate with Playwright expression */
export interface ScoredLocator {
  strategy: LocatorStrategy;
  value: string;
  playwrightExpression: string;
  scores: {
    uniqueness: number;
    visibility: number;
    actionability: number;
    semanticStability: number;
    maintainability: number;
  };
  totalScore: number;
  isUnique: boolean;
  matchCount: number;
}

/** Full ranked locator set for one element */
export interface RankedLocatorSet {
  element: ElementInfo;
  locators: ScoredLocator[];
  recommended: ScoredLocator;
  timestamp: string;
  url: string;
}
