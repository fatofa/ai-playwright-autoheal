# Codebase Summary: Auto-Healing Playwright Framework

## Project
**auto-healing-playwright** — Autonomous test automation with AI-driven failure analysis and locator healing.

## Tech Stack
- **Runtime:** Node.js 20+, TypeScript 5.x
- **Testing:** Playwright 1.50+
- **AI:** Anthropic Claude API
- **Build:** tsup, tsx
- **Code Patching:** ts-morph (AST-based)

## Architecture Overview

12-module orchestrated system performing full-loop test automation:

```
NL Prompt → Requirement Analysis → Test Planning → Test Generation
  → DOM Scanning & Locator Resolution → Playwright Execution
  → Failure Classification → Auto-Healing → Patching → Report
```

**12 Core Modules:**
1. **PromptInterpreter** — Parse user test requirements
2. **RequirementAnalyzer** — Extract test scope & pass/fail criteria
3. **TestPlanner** — Break down into executable test steps
4. **TestGenerator** — Convert plan to Playwright spec code
5. **DOMScanner** — Crawl page, extract elements, suggest locators
6. **LocatorResolver** — Rank locators by confidence/stability
7. **TestExecutor** — Run Playwright tests, capture results
8. **FailureAnalyzer** — Classify failures (flaky, broken, stale)
9. **Guardrails** — Safety gates (confidence thresholds, scope checks)
10. **AutoHealingEngine** — Suggest & apply locator fixes via AST patching
11. **PatchManager** — Write patches to test files
12. **FinalReporter** — HTML + JSON reports with healing history

## Key File Locations

**Source Code:** `/src/`
- Agents: `/src/agents/` (12 agent files)
- Tools: `/src/tools/` (DOM, locator, execution utilities)
- Utils: `/src/utils/` (helpers, config, types)
- Entry Points:
  - `/src/index.ts` — Main orchestrator
  - `/src/cli.ts` — CLI interface

**Test Suite:** `/tests/`
- `/tests/framework/` — Unit tests for agents & tools
- `/tests/generated/` — AI-generated test examples
- `/tests/manual/` — Hand-crafted edge case tests

**Test Data:** `/data/`
- `/data/demoqa/` — Typed test datasets (practice-form.data.ts, text-box.data.ts)
- Exports: `validXxx`, `edgeCaseXxx` datasets for data-driven tests
- Imported by spec files to eliminate hardcoded values

**Memory Layer:** `/ai/memory/`
- `locator-history.json` — Locator drift tracking
- `healing-log.json` — Healing success/failure log

**Config:** `/`
- `playwright.config.ts` — Playwright test configuration
- `tsconfig.json` — TypeScript strict mode
- `.env` — API keys (Anthropic)

## Entry Points

1. **Programmatic:** `import { Orchestrator } from "@/index.ts"`
2. **CLI:** `npm run auto-heal -- --prompt "test description"`

## Test Organization

- **Framework Tests:** 30+ unit tests covering individual agents
- **Generated Tests:** AI-created specs validating full workflow
- **Manual Tests:** 5+ hand-crafted edge cases (stale elements, dynamic content)
- **Test Data:** Typed datasets in `/data/` imported by specs (no hardcoded values)

All tests runnable via `npm test` or `npx playwright test`.

## Memory & Persistence

- **Locator History:** Tracks element accessibility changes, detects drift patterns
- **Healing Log:** Records success rate, confidence scores, patch outcomes
- Both stored as JSON for audit & analysis
