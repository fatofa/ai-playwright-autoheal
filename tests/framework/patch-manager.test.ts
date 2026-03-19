/**
 * Patch Manager Tests
 * Tests PatchManager with temporary spec files to verify AST-based patching
 * and security boundary enforcement.
 * Each test uses its own file to avoid parallel-run conflicts.
 */
import { test, expect } from '@playwright/test';
import { PatchManager } from '../../src/tools/patch-manager.js';
import { writeFile, unlink, mkdir, readFile } from 'fs/promises';
import { join, resolve } from 'path';

// Absolute paths so tests work regardless of Playwright's CWD
const PROJECT_ROOT = resolve(new URL('../../', import.meta.url).pathname);
const TMP_DIR = join(PROJECT_ROOT, 'tests/framework/tmp');
const TMP_PATCH_FILE = join(TMP_DIR, 'patch-test.spec.ts');
const TMP_WAIT_FILE = join(TMP_DIR, 'wait-test.spec.ts');
const TMP_NOTFOUND_FILE = join(TMP_DIR, 'notfound-test.spec.ts');
const TMP_NOTFOUND_WAIT_FILE = join(TMP_DIR, 'notfound-wait-test.spec.ts');

const SAMPLE_SPEC = `
import { test, expect } from '@playwright/test';
test('sample', async ({ page }) => {
  await page.goto('https://example.com');
  await page.getByRole('button', { name: 'Old Button' }).click();
  await expect(page.getByText('Success')).toBeVisible();
});
`;

test.beforeAll(async () => {
  await mkdir(TMP_DIR, { recursive: true });
  await Promise.all([
    writeFile(TMP_PATCH_FILE, SAMPLE_SPEC),
    writeFile(TMP_WAIT_FILE, SAMPLE_SPEC),
    writeFile(TMP_NOTFOUND_FILE, SAMPLE_SPEC),
    writeFile(TMP_NOTFOUND_WAIT_FILE, SAMPLE_SPEC),
  ]);
});

test.afterAll(async () => {
  await Promise.all([
    unlink(TMP_PATCH_FILE).catch(() => {}),
    unlink(TMP_WAIT_FILE).catch(() => {}),
    unlink(TMP_NOTFOUND_FILE).catch(() => {}),
    unlink(TMP_NOTFOUND_WAIT_FILE).catch(() => {}),
  ]);
});

test('patchLocator replaces expression and returns diff', async () => {
  const pm = new PatchManager(PROJECT_ROOT);
  const diff = await pm.patchLocator(
    TMP_PATCH_FILE,
    "getByRole('button', { name: 'Old Button' })",
    "page.getByRole('button', { name: 'New Button' })"
  );

  expect(diff).toContain('Old Button');
  expect(diff).toContain('New Button');

  const content = await readFile(TMP_PATCH_FILE, 'utf-8');
  expect(content).toContain('New Button');
});

test('patchLocator throws when expression not found', async () => {
  const pm = new PatchManager(PROJECT_ROOT);
  await expect(
    pm.patchLocator(TMP_NOTFOUND_FILE, "getByRole('button', { name: 'NonExistent' })", "page.getByRole('button')")
  ).rejects.toThrow('not found');
});

test('patchLocator throws for files outside allowed dirs', async () => {
  const pm = new PatchManager(PROJECT_ROOT);
  await expect(pm.patchLocator('/etc/passwd', 'foo', 'bar')).rejects.toThrow('Security');
});

test('patchLocator throws for src/ files outside allowed dirs', async () => {
  const pm = new PatchManager(PROJECT_ROOT);
  await expect(
    pm.patchLocator(join(PROJECT_ROOT, 'src/tools/some-tool.ts'), 'foo', 'bar')
  ).rejects.toThrow('Security');
});

test('insertWaitBefore adds wait statement before target line', async () => {
  const pm = new PatchManager(PROJECT_ROOT);

  const diff = await pm.insertWaitBefore(
    TMP_WAIT_FILE,
    "getByRole('button', { name: 'Old Button' })",
    "await page.waitForLoadState('networkidle');"
  );

  expect(diff).toContain('waitForLoadState');

  const content = await readFile(TMP_WAIT_FILE, 'utf-8');
  const lines = content.split('\n');
  const waitIdx = lines.findIndex((l) => l.includes('waitForLoadState'));
  const clickIdx = lines.findIndex((l) => l.includes("getByRole('button'"));
  // Wait line must appear before the click line
  expect(waitIdx).toBeGreaterThanOrEqual(0);
  expect(waitIdx).toBeLessThan(clickIdx);
});

test('insertWaitBefore throws when locator not found', async () => {
  const pm = new PatchManager(PROJECT_ROOT);
  await expect(
    pm.insertWaitBefore(TMP_NOTFOUND_WAIT_FILE, 'getByRole("nonexistent")', 'await page.waitForTimeout(1000);')
  ).rejects.toThrow('not found');
});
