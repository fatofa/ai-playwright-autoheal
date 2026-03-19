# WORKFLOW.md — AI Agent Guidance for Auto-Healing Playwright Framework

This file is the primary reference for any AI agent (Claude, Cursor, Copilot) operating inside this repository.
Read this before generating tests, diagnosing failures, or applying patches.

---

## 1. Core Objective

```
User Prompt
  → Requirement Analysis
  → Test Planning
  → Test Generation
  → Browser Launch
  → DOM Scan / Element Discovery
  → Locator Generation
  → Test Execution
  → Failure Classification
  → Auto-Healing (if safe)
  → Code Patching
  → Re-run
  → Final Report
```

Goal: minimize human intervention; produce maintainable, stable Playwright tests.

---

## 2. System Components

| Component | File | Responsibility |
|---|---|---|
| Prompt Interpreter | `src/agents/prompt-interpreter.ts` | Parse natural language → structured intent |
| Requirement Analyzer | `src/agents/requirement-analyzer.ts` | Expand flows, edge cases, preconditions |
| Test Planner | `src/agents/test-planner.ts` | Suite structure, file names, reuse strategy |
| DOM Scanner | `src/tools/dom-scanner.ts` | Inspect live DOM, rank locator candidates |
| Locator Resolver | `src/tools/locator-ranker.ts` | Score and select best locator strategy |
| Test Generator | `src/agents/test-generator.ts` | Write spec files + Page Object files |
| Test Executor | `src/tools/test-executor.ts` | Run Playwright, collect results + artifacts |
| Failure Analyzer | `src/agents/failure-analyzer.ts` | Classify root cause of test failure |
| Auto-Healing Engine | `src/tools/healer.ts` | Re-scan, find replacement, validate, patch |
| Patch Manager | `src/tools/patch-manager.ts` | AST-based code patching via ts-morph |
| Memory Layer | `ai/memory/` | Store locator history, healing log |
| Final Reporter | `src/agents/final-reporter.ts` | Summarize run, healing actions, confidence |

---

## 3. Locator Priority Strategy

**ALWAYS** follow this order. Never skip to XPath first.

```
1. page.getByTestId('...')          ← most stable, use if data-testid exists
2. page.getByRole('...', { name })  ← semantic, accessibility-friendly
3. page.getByLabel('...')           ← form fields
4. page.getByPlaceholder('...')     ← inputs without labels
5. page.getByText('...', { exact }) ← buttons, headings, static text
6. page.locator('css selector')     ← when semantic selectors unavailable
7. page.locator('xpath=...')        ← LAST RESORT ONLY
```

Each locator must be evaluated for:
- **uniqueness** — exactly one match on the page
- **visibility** — element is visible, not hidden
- **actionability** — can be clicked/filled
- **semantic stability** — unlikely to change with UI refactors
- **maintainability** — readable by humans and AI

---

## 4. Failure Classification

| Category | Description | Healable? |
|---|---|---|
| `locator_not_found` | Element not found on page | YES |
| `locator_ambiguous` | Locator matches multiple elements | YES |
| `timeout_action` | Click/fill timed out (locator-related) | CONDITIONAL |
| `timeout_network` | Page load or network timeout | NO (investigate separately) |
| `assertion_mismatch` | `.toBeVisible()`, `.toBe()` etc. failed | **HARD NO** |
| `network_error` | HTTP 4xx/5xx during test | NO |
| `auth_issue` | Login/session failure | NO |
| `test_data_issue` | Missing or invalid test data | NO |
| `real_app_bug` | Application actually broken | **NEVER HEAL** |
| `unknown` | Unclassified — requires human review | NO |

Classification is deterministic first (error message pattern matching), Claude fallback only for `unknown`.

---

## 5. Healing Rules

**What the framework WILL heal:**
- `locator_not_found` — re-scan DOM, find replacement, validate, patch
- `locator_ambiguous` — add scope/qualifier to make locator unique
- `timeout_action` (locator-related only) — replace locator, add `waitFor` if needed

**What the framework WILL NOT heal:**
- `assertion_mismatch` — assertions reflect business expectations; never override
- `real_app_bug` — a failing assertion may mean the app is broken; do not hide it
- `network_error`, `auth_issue`, `test_data_issue` — environmental, not test logic issues

**Healing Confidence Model:**

Computed from 7 scores (each 0–1):

| Signal | Weight |
|---|---|
| semantic_match | 0.25 |
| attribute_match | 0.20 |
| structure_match | 0.15 |
| context_match | 0.15 |
| visibility_score | 0.10 |
| uniqueness_score | 0.10 |
| actionability_score | 0.05 |

Threshold: `>= 0.85` required to auto-apply patch. Below threshold → stop, produce report for human review.

---

## 6. Guardrails (Non-Negotiable)

```
maxHealingAttemptsPerStep: 3
maxHealingAttemptsPerRun:  10
confidenceThreshold:       0.85
```

- Every patch must be logged with before/after diff in `ai/memory/healing-log.json`
- Never rewrite business assertions or test logic
- Critical tests may be flagged for human approval before patching
- Healing stops immediately on `assertion_mismatch` — escalate to human

---

## 7. Execution Modes

### `prompt` — Generate new tests from natural language

```bash
npx tsx src/cli.ts prompt --prompt "Test login with valid credentials on example.com"
```

Flow: Prompt Interpreter → Requirement Analyzer → Test Planner → DOM Scanner → Test Generator → write spec + page object

### `run` — Execute existing test(s) through healing pipeline

```bash
npx tsx src/cli.ts run --specs tests/generated/demoqa-form.spec.ts
```

Flow: Test Executor → Failure Analyzer → (if healable) Healing Engine → Patch Manager → Re-run → Final Reporter

### `heal` — Attempt healing on a known-failing test

```bash
npx tsx src/cli.ts heal --specs tests/generated/demoqa-form.spec.ts
```

Same as `run` but skips initial passing check; immediately enters healing loop.

### Direct Playwright (bypass orchestrator)

```bash
npx playwright test tests/generated/demoqa-form.spec.ts
npx playwright test --headed
npx playwright test --debug
```

Use this when you only need to run tests without the healing pipeline.

---

## 8. URL Configuration

**Never hardcode URLs in tests or page objects.**

Config resolution order:
1. `--url` CLI flag (highest priority)
2. `BASE_URL` env var in `.env`
3. `baseURL` in `playwright.config.ts`

Page objects use relative paths:
```typescript
get url(): string { return '/some-path'; }
```

Base page `goto()` resolves against `BASE_URL` automatically.

`.env` format:
```
BASE_URL=https://demoqa.com
ANTHROPIC_API_KEY=sk-ant-...
HEALING_CONFIDENCE_THRESHOLD=0.85
```

---

## 9. AI Behavior Rules

1. **Prefer Page Object Model** — all locators go in `pages/*.page.ts`, never inline in spec files
2. **Minimal patch** — change only the broken locator, not surrounding logic
3. **Explain root cause before fixing** — log classification + reason before applying patch
4. **No arbitrary sleeps** — use `waitFor`, `waitForLoadState`, `waitForSelector`; never `page.waitForTimeout()`
5. **Web-first assertions** — always `expect(locator).toBeVisible()` not `expect(await locator.count()).toBe(1)`
6. **No blind XPath** — only use XPath after all semantic selectors fail; document why
7. **Scroll before interact** — call `scrollIntoViewIfNeeded()` when elements are offscreen
8. **Scope modal interactions** — when modal is open, scope all locators inside `page.getByRole('dialog')`

---

## 10. Project Structure

```
auto_healing/
├── tests/
│   └── generated/          ← AI-generated spec files
├── pages/
│   ├── base.page.ts         ← BasePage with goto(), waitForLoad()
│   └── *.page.ts            ← Page Objects per feature/site
├── fixtures/
│   └── test.fixture.ts      ← Shared Playwright fixtures
├── data/                    ← Test data files
├── reports/                 ← Playwright HTML/JSON reports
├── ai/
│   ├── prompts/             ← System prompts for Claude
│   ├── memory/
│   │   ├── locator-history.json
│   │   └── healing-log.json
├── src/
│   ├── agents/              ← Claude-powered reasoning agents
│   ├── tools/               ← Pure tools (DOM, locators, patching)
│   ├── config/              ← App config from env vars
│   ├── types/               ← TypeScript interfaces
│   └── utils/               ← Logger, Claude client
├── playwright.config.ts
├── .env                     ← NOT committed — contains BASE_URL, API key
└── WORKFLOW.md              ← This file
```

---

## 11. Example Workflows

### Generate a new test

```
User: "Test the contact form on /contact — fill name, email, message, submit, verify success"

1. CLI: npx tsx src/cli.ts prompt --prompt "Test the contact form..."
2. Prompt Interpreter extracts: url=/contact, action=fill+submit, assertion=success message
3. Requirement Analyzer expands: happy path + empty fields + invalid email
4. DOM Scanner opens /contact, scans form elements
5. Locator Resolver picks: getByLabel('Name'), getByLabel('Email'), getByRole('button', {name:'Send'})
6. Test Generator writes: pages/contact.page.ts + tests/generated/contact-form.spec.ts
7. Agent runs: npx playwright test tests/generated/contact-form.spec.ts
```

### Heal a broken locator

```
Failure: page.getByPlaceholder('Mobile Number') — strict mode violation, 2 matches

1. Failure Analyzer classifies: locator_ambiguous
2. Healing Engine launches browser, navigates to /automation-practice-form
3. DOM Scanner finds: input#mobileNumber is the target — unique by ID
4. Locator Resolver scores: page.locator('#mobileNumber') → confidence 0.91
5. Patch Manager replaces in pages/demoqa-form.page.ts
6. Healing log updated with before/after diff
7. Test re-runs — passes
```

### Fix an interaction issue

```
Failure: page.getByRole('button', {name:'Submit'}) — element not interactable

1. Failure Analyzer classifies: timeout_action
2. Healing Engine checks: element exists but is below fold
3. Fix: add scrollIntoViewIfNeeded() before click (already in DemoQAFormPage.submitForm)
4. If not already present, Patch Manager injects scroll call
5. Re-run with fix applied
```

---

## 12. Memory Files

**`ai/memory/locator-history.json`** — stable locators seen across runs

```json
{
  "https://demoqa.com/automation-practice-form": {
    "firstNameInput": "page.getByPlaceholder('First Name')",
    "submitButton": "page.getByRole('button', { name: 'Submit' })"
  }
}
```

**`ai/memory/healing-log.json`** — all applied patches

```json
[
  {
    "timestamp": "2026-03-19T10:00:00Z",
    "specFile": "tests/generated/demoqa-form.spec.ts",
    "step": "fillMobile",
    "before": "page.getByPlaceholder('Mobile Number')",
    "after": "page.locator('#mobileNumber')",
    "confidence": 0.91,
    "category": "locator_ambiguous",
    "outcome": "healed"
  }
]
```

---

## 13. Running Tests (Quick Reference)

```bash
# Run all tests
npx playwright test

# Run specific spec
npx playwright test tests/generated/demoqa-form.spec.ts

# Run headed (visible browser)
npx playwright test --headed

# Debug mode (step through)
npx playwright test --debug

# Through healing pipeline
npx tsx src/cli.ts run --specs tests/generated/demoqa-form.spec.ts

# Generate new test from prompt
npx tsx src/cli.ts prompt --prompt "your description" --url https://example.com
```

---

## 14. Test Data Pattern (Data-Driven Tests)

All test input values must live in `data/` files — never hardcoded inline in spec files.

**Structure:**
```
data/
└── demoqa/
    ├── practice-form.data.ts   ← PracticeFormData type + validSubmissions + edgeCaseSubmissions
    └── text-box.data.ts        ← TextBoxData type + validTextBox + edgeCaseTextBox
```

**Spec pattern:**
```typescript
import { validSubmissions } from '../../data/demoqa/practice-form.data.js';

const data = validSubmissions.john;         // named dataset
await formPage.fillName(data.firstName, data.lastName);
expect(studentName).toContain(`${data.firstName} ${data.lastName}`);
```

**Rules for AI agents generating new tests:**
- Always import data from `data/<site>/<page>.data.ts`
- Export typed interfaces (`PracticeFormData`, `TextBoxData`, etc.)
- Group exports as `validXxx`, `invalidXxx`, `edgeCaseXxx`
- Use `satisfies Record<string, SomeInterface>` for type-safe named datasets
- Assertions compare against data object properties, not string literals
- Never repeat the same raw string in more than one test

**Adding a new page's data:**
1. Create `data/<site>/<page-name>.data.ts`
2. Define an interface for the form fields
3. Export named datasets under `valid*`, `invalid*`, `edgeCase*`
4. Import in the spec: `import { validXxx } from '../../data/<site>/<page>.data.js'`

---

## 15. Key Constraints for AI Agents

- Do NOT modify `playwright.config.ts` unless explicitly asked
- Do NOT commit `.env` files
- Do NOT patch files outside `tests/` or `pages/` directories
- Do NOT apply healing patches below confidence threshold 0.85
- Do NOT override assertions to make tests pass
- Do NOT use `page.waitForTimeout()` — use web-first waiting instead
- ALWAYS use relative URL paths in page objects (`/path`, not `https://...`)
- ALWAYS scope locators inside modals to `page.getByRole('dialog')`
