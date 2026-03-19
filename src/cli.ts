#!/usr/bin/env node
/**
 * CLI entry point for the auto-healing Playwright framework.
 *
 * Usage:
 *   node src/cli.js prompt "Test the form flow"
 *   node src/cli.js prompt --url https://example.com "Test the login flow"
 *   node src/cli.js run --specs tests/generated/login.spec.ts
 *   node src/cli.js heal --specs tests/generated/login.spec.ts
 *   node src/cli.js run --dry-run
 */
import 'dotenv/config';
import { Orchestrator } from './index.js';
import { config } from './config/app-config.js';

type Mode = 'prompt' | 'run' | 'heal';

interface CliArgs {
  mode: Mode;
  prompt?: string;
  targetUrl: string;
  specFiles?: string[];
  dryRun: boolean;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const mode = args[0] as Mode;

  if (!['prompt', 'run', 'heal'].includes(mode)) {
    console.error('Usage: cli <prompt|run|heal> [--url <url>] [--path <path>] [--specs <files...>] [--dry-run]');
    console.error('Modes: prompt "description" | run --specs file.spec.ts | heal --specs file.spec.ts');
    process.exit(1);
  }

  const urlIdx = args.indexOf('--url');
  const pathIdx = args.indexOf('--path');
  const specsIdx = args.indexOf('--specs');
  const dryRun = args.includes('--dry-run');

  // Resolve base URL: --url flag overrides config.baseUrl
  const rawUrl = urlIdx >= 0 ? args[urlIdx + 1] : config.baseUrl;
  const rawPath = pathIdx >= 0 ? args[pathIdx + 1] : config.defaultPath;

  if (!rawUrl) {
    console.error('Error: BASE_URL is not set. Either set BASE_URL in .env or pass --url <url>');
    process.exit(1);
  }

  // Validate URL
  let finalUrl: string;
  try {
    const base = new URL(rawUrl);
    if (!['http:', 'https:'].includes(base.protocol)) {
      throw new Error('Only http/https URLs allowed');
    }
    finalUrl = new URL(rawPath || '/', base).toString();
  } catch (e) {
    console.error(`Error: Invalid URL "${rawUrl}" — ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }

  // Collect spec files (everything after --specs that doesn't start with --)
  const specFiles = specsIdx >= 0
    ? args.slice(specsIdx + 1).filter(a => !a.startsWith('--'))
    : undefined;

  // Prompt: last positional arg that isn't a flag value
  const flagValues = new Set<string>();
  ['--url', '--path', '--specs'].forEach(flag => {
    const idx = args.indexOf(flag);
    if (idx >= 0 && args[idx + 1]) flagValues.add(args[idx + 1]);
  });
  const prompt = mode === 'prompt'
    ? args.slice(1).find(a => !a.startsWith('--') && !flagValues.has(a))
    : undefined;

  return { mode, prompt, targetUrl: finalUrl, specFiles, dryRun };
}

async function main(): Promise<void> {
  const args = parseArgs();
  const orchestrator = new Orchestrator();

  console.log(`Mode: ${args.mode} | URL: ${args.targetUrl}${args.dryRun ? ' | dry-run' : ''}`);

  try {
    const report = await orchestrator.run({
      mode: args.mode,
      prompt: args.prompt,
      targetUrl: args.targetUrl,
      specFiles: args.specFiles,
      dryRun: args.dryRun,
    });

    const { passed, failed, healed } = report.summary;
    console.log(`\nResults: ${passed} passed, ${failed} failed, ${healed} healed`);
    console.log('Reports: reports/report.html | reports/report.json');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Error:', err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

main();
