/**
 * Integration Tests — Orchestrator wiring validation.
 * Does NOT call Claude API or require real sites.
 * Tests only input-validation / config-shape behaviour.
 */
import { test, expect } from '@playwright/test';
import { Orchestrator } from '../../src/index.js';
import type { OrchestratorConfig } from '../../src/index.js';

test('run mode: throws when specFiles is empty', async () => {
  const orch = new Orchestrator();
  await expect(
    orch.run({ mode: 'run', specFiles: [] })
  ).rejects.toThrow('specFiles required');
});

test('prompt mode: throws without prompt string', async () => {
  const orch = new Orchestrator();
  await expect(
    orch.run({ mode: 'prompt' })
  ).rejects.toThrow('prompt is required');
});

test('heal mode: throws without specFiles', async () => {
  const orch = new Orchestrator();
  await expect(
    orch.run({ mode: 'heal' })
  ).rejects.toThrow('specFiles required');
});

test('OrchestratorConfig: dryRun flag and mode are accepted', () => {
  const config: OrchestratorConfig = {
    mode: 'run',
    specFiles: ['tests/manual/sample.spec.ts'],
    dryRun: true,
  };
  expect(config.dryRun).toBe(true);
  expect(config.mode).toBe('run');
});

test('OrchestratorConfig: heal mode shape is valid', () => {
  const config: OrchestratorConfig = {
    mode: 'heal',
    specFiles: ['tests/generated/login.spec.ts'],
    targetUrl: 'https://example.com',
    dryRun: false,
    guardrails: { maxHealingsPerRun: 5 },
  };
  expect(config.mode).toBe('heal');
  expect(config.guardrails?.maxHealingsPerRun).toBe(5);
});
