/**
 * Memory Manager
 * Persists locator history and healing log to JSON files.
 * Provides lookup of historically stable locators for use during healing.
 */
import { join } from 'path';
import { createLogger } from '../utils/logger.js';
import { readJsonFile, writeJsonFile, ensureDir } from '../utils/file-utils.js';
import type { ScoredLocator, LocatorHistory, LocatorHistoryEntry } from '../types/locator.types.js';
import type { HealingAttempt, HealingLog } from '../types/healing.types.js';

const log = createLogger('memory-manager');

const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_ENTRIES_PER_URL = 100;

/** Default empty locator history */
function emptyLocatorHistory(): LocatorHistory {
  return { version: '1.0', entries: [] };
}

/** Default empty healing log */
function emptyHealingLog(): HealingLog {
  return { version: '1.0', maxAttemptsPerStep: 3, confidenceThreshold: 0.7, entries: [] };
}

/** Safe read — returns default value if file does not exist */
async function safeReadJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    return await readJsonFile<T>(filePath);
  } catch {
    return fallback;
  }
}

export class MemoryManager {
  private locatorHistoryPath: string;
  private healingLogPath: string;

  constructor(
    locatorHistoryPath = 'ai/memory/locator-history.json',
    healingLogPath = 'ai/memory/healing-log.json'
  ) {
    this.locatorHistoryPath = join(process.cwd(), locatorHistoryPath);
    this.healingLogPath = join(process.cwd(), healingLogPath);
  }

  /** Find an entry by url + elementId, returns null if not found */
  private findEntry(history: LocatorHistory, url: string, elementId: string): LocatorHistoryEntry | undefined {
    return history.entries.find((e) => e.url === url && e.elementId === elementId);
  }

  /**
   * Return the historically most reliable locator for an element.
   * Ranks by (successCount - failCount); returns null if no history.
   */
  async getStableLocator(url: string, elementId: string): Promise<ScoredLocator | null> {
    const history = await safeReadJson<LocatorHistory>(this.locatorHistoryPath, emptyLocatorHistory());
    const entry = this.findEntry(history, url, elementId);
    if (!entry || entry.locators.length === 0) return null;

    const best = entry.locators.reduce((a, b) =>
      a.successCount - a.failCount >= b.successCount - b.failCount ? a : b
    );

    return {
      strategy: best.strategy,
      value: best.value,
      playwrightExpression: `page.${best.strategy}(${JSON.stringify(best.value)})`,
      scores: { uniqueness: best.confidence, visibility: 1, actionability: 1, semanticStability: best.confidence, maintainability: best.confidence },
      totalScore: best.confidence,
      isUnique: true,
      matchCount: 1,
    };
  }

  /** Upsert a locator record, incrementing successCount */
  async recordLocatorSuccess(url: string, elementId: string, locator: ScoredLocator): Promise<void> {
    const history = await safeReadJson<LocatorHistory>(this.locatorHistoryPath, emptyLocatorHistory());
    let entry = this.findEntry(history, url, elementId);

    if (!entry) {
      entry = { url, elementId, description: elementId, locators: [], lastUpdated: new Date().toISOString() };
      history.entries.push(entry);
    }

    const record = entry.locators.find((r) => r.strategy === locator.strategy && r.value === locator.value);
    if (record) {
      record.successCount += 1;
      record.lastUsed = new Date().toISOString();
    } else {
      entry.locators.push({
        strategy: locator.strategy,
        value: locator.value,
        confidence: locator.totalScore,
        lastUsed: new Date().toISOString(),
        successCount: 1,
        failCount: 0,
      });
    }

    entry.lastUpdated = new Date().toISOString();
    await ensureDir(join(this.locatorHistoryPath, '..'));
    await writeJsonFile(this.locatorHistoryPath, history);
    log.debug(`Recorded locator success: ${elementId} @ ${url}`);
  }

  /** Upsert a locator record, incrementing failCount */
  async recordLocatorFailure(url: string, elementId: string, locatorValue: string): Promise<void> {
    const history = await safeReadJson<LocatorHistory>(this.locatorHistoryPath, emptyLocatorHistory());
    const entry = this.findEntry(history, url, elementId);
    if (!entry) return;

    const record = entry.locators.find((r) => r.value === locatorValue);
    if (record) {
      record.failCount += 1;
      entry.lastUpdated = new Date().toISOString();
      await writeJsonFile(this.locatorHistoryPath, history);
      log.debug(`Recorded locator failure: ${locatorValue} @ ${elementId}`);
    }
  }

  /** Append a healing attempt to the healing log */
  async recordHealing(attempt: HealingAttempt): Promise<void> {
    const healingLog = await safeReadJson<HealingLog>(this.healingLogPath, emptyHealingLog());
    healingLog.entries.push(attempt);
    await ensureDir(join(this.healingLogPath, '..'));
    await writeJsonFile(this.healingLogPath, healingLog);
    log.debug(`Recorded healing attempt for ${attempt.testFile}`);
  }

  /** Return all healing attempts for a given spec file */
  async getHealingHistory(specFile: string): Promise<HealingAttempt[]> {
    const healingLog = await safeReadJson<HealingLog>(this.healingLogPath, emptyHealingLog());
    return healingLog.entries.filter((e) => e.testFile === specFile);
  }

  /**
   * Prune stale data: remove entries older than 30 days,
   * cap locator entries at MAX_ENTRIES_PER_URL per URL.
   */
  async prune(): Promise<void> {
    const cutoff = Date.now() - TTL_MS;

    // Prune locator history
    const history = await safeReadJson<LocatorHistory>(this.locatorHistoryPath, emptyLocatorHistory());
    history.entries = history.entries.filter(
      (e) => new Date(e.lastUpdated).getTime() > cutoff
    );

    // Cap by URL
    const byUrl = new Map<string, LocatorHistoryEntry[]>();
    for (const entry of history.entries) {
      const list = byUrl.get(entry.url) ?? [];
      list.push(entry);
      byUrl.set(entry.url, list);
    }
    history.entries = [];
    for (const [, list] of byUrl) {
      list.sort((a, b) => new Date(b.lastUpdated).getTime() - new Date(a.lastUpdated).getTime());
      history.entries.push(...list.slice(0, MAX_ENTRIES_PER_URL));
    }
    await writeJsonFile(this.locatorHistoryPath, history);

    // Prune healing log
    const healingLog = await safeReadJson<HealingLog>(this.healingLogPath, emptyHealingLog());
    healingLog.entries = healingLog.entries.filter(
      (e) => new Date(e.timestamp).getTime() > cutoff
    );
    await writeJsonFile(this.healingLogPath, healingLog);

    log.info('Memory pruning complete');
  }
}
