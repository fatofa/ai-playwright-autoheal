# Auto-Healing Playwright Framework

An AI-driven autonomous Playwright test automation framework with auto-healing capabilities powered by Claude.

The framework takes a natural language prompt describing a user flow, generates Playwright tests, executes them, classifies failures, and automatically patches broken locators — all without manual intervention.

---

## How It Works

```
User Prompt
  → Requirement Analysis
  → Test Planning
  → Test Generation (Page Object + spec)
  → Browser Launch + DOM Scan
  → Locator Generation
  → Test Execution
  → Failure Classification
  → Auto-Healing (if safe)
  → Code Patching
  → Rerun
  → Final Report
```

---

## Key Features

| Feature | Description |
|---|---|
| **AI Test Generation** | Generate Playwright tests from natural language prompts |
| **Page Object Model** | All interactions encapsulated in `pages/` — specs stay clean |
| **Centralized Test Data** | All input values in `data/` — never hardcoded in specs |
| **Auto-Healing** | Detects broken locators, finds replacements, patches code automatically |
| **Failure Classification** | Deterministic rules first, Claude fallback for ambiguous cases |
| **Claude Fallback** | Framework continues with deterministic classification when Claude is unavailable |
| **Confidence Scoring** | 7-signal model — only patches above 0.85 confidence threshold |
| **Guardrails** | Max 3 heal attempts per step, max 10 per run, never touches assertions |
| **JSON + HTML Reports** | Full run summary saved to `reports/` |

---

## Prerequisites

- Node.js 20+
- npm 10+
- Anthropic API key (optional — framework works without it using deterministic classification)

---

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Install Playwright browsers
npx playwright install chromium

# 3. Create environment file
cp .env.example .env
```

Edit `.env`:

```env
BASE_URL=https://demoqa.com
ANTHROPIC_API_KEY=sk-ant-...        # optional — for AI classification
HEALING_CONFIDENCE_THRESHOLD=0.85   # default threshold for auto-patch
```

---

## Running Tests

### Direct Playwright (recommended for development)

```bash
# Run all generated tests
npx playwright test tests/generated/

# Run a specific spec
npx playwright test tests/generated/demoqa-form.spec.ts

# Run with visible browser
npx playwright test tests/generated/demoqa-form.spec.ts --headed

# Debug mode (step through)
npx playwright test tests/generated/demoqa-form.spec.ts --debug
```

### Through the Healing Pipeline (CLI)

```bash
# Run spec through full heal pipeline
npx tsx src/cli.ts run --specs tests/generated/demoqa-form.spec.ts

# Run with visible browser
HEADLESS=false npx tsx src/cli.ts run --specs tests/generated/demoqa-form.spec.ts

# Generate tests from a prompt
npx tsx src/cli.ts prompt --prompt "Test the text box form on /text-box" --url https://demoqa.com

# Run heal mode (skip initial pass check)
npx tsx src/cli.ts heal --specs tests/generated/demoqa-form.spec.ts
```

---

## Project Structure

```
auto_healing/
├── pages/                          # Page Object Model classes
│   ├── base.page.ts                #   Base class: goto(), waitForLoad()
│   ├── demoqa-form.page.ts         #   Practice Form POM
│   └── demoqa-text-box.page.ts     #   Text Box POM
│
├── data/                           # Centralized test data
│   └── demoqa/
│       ├── practice-form.data.ts   #   Form test datasets (valid + edge-case)
│       └── text-box.data.ts        #   Text box test datasets
│
├── tests/
│   ├── generated/                  # AI-generated + maintained spec files
│   │   ├── demoqa-form.spec.ts
│   │   └── demoqa-text-box.spec.ts
│   └── framework/                  # Framework unit tests
│
├── src/
│   ├── agents/                     # AI reasoning agents
│   │   ├── failure-analyzer.ts     #   Classifies failures deterministically + Claude
│   │   ├── final-reporter.ts       #   Generates JSON + HTML reports
│   │   ├── test-executor.ts        #   Runs Playwright, parses JSON reporter output
│   │   └── ...
│   ├── tools/                      # Core tools
│   │   ├── healer.ts               #   Auto-healing loop
│   │   ├── patch-manager.ts        #   AST-safe code patching via ts-morph
│   │   ├── dom-scanner.ts          #   Live DOM inspection + locator ranking
│   │   └── confidence-scorer.ts    #   7-signal locator confidence model
│   ├── config/
│   │   └── app-config.ts           #   Centralized config from env vars
│   ├── cli.ts                      #   CLI entry point
│   └── index.ts                    #   Orchestrator
│
├── ai/
│   ├── prompts/                    # Claude system prompt templates
│   └── memory/
│       ├── locator-history.json    #   Stable locator history per URL
│       └── healing-log.json        #   All applied patches with before/after diff
│
├── reports/                        # Run output (report.json, report.html)
├── WORKFLOW.md                     # Full AI agent guidance document
├── docs/
│   ├── DEMOQA_NOTES.md             # DemoQA-specific interaction notes
│   ├── PROMPTS_GUIDE.md            # Prompt examples and demo scenarios
│   └── ...
└── .env                            # Local config (not committed)
```

---

## Locator Strategy

The framework always uses locators in this priority order:

```
1. getByTestId('...')           ← most stable
2. getByRole('...', { name })   ← semantic / accessibility
3. getByLabel('...')            ← form fields with labels
4. getByPlaceholder('...')      ← inputs with placeholder text
5. getByText('...', { exact })  ← buttons, headings
6. locator('css selector')      ← CSS when semantic not available
7. locator('xpath=...')         ← LAST RESORT only
```

---

## Failure Classification

| Category | Healable? | Description |
|---|---|---|
| `locator_not_found` | YES | Element not found on page |
| `locator_ambiguous` | YES | Locator matches multiple elements |
| `timeout_action` | YES | Fill/click/waitFor timed out (locator-related) |
| `assertion_mismatch` | **NO** | Business expectation failed — never auto-healed |
| `timeout_navigation` | NO | Page load timeout — investigate separately |
| `network_error` | NO | HTTP failure |
| `unknown` | NO | Unclassified — human review required |

Classification is deterministic first. Claude is called only for genuinely ambiguous cases. If Claude is unavailable (e.g. no API key), the framework continues with deterministic-only classification at lower confidence.

---

## Writing Tests with AI

### Key files to read before prompting

| File | Purpose |
|---|---|
| `WORKFLOW.md` | Full system flow, locator rules, guardrails, data pattern |
| `docs/DEMOQA_NOTES.md` | Site-specific quirks (hidden radios, overlays, modal structure) |
| `docs/PROMPTS_GUIDE.md` | Copy-paste prompts for pass/fail/heal scenarios |
| `pages/base.page.ts` | Base class all POMs extend |
| `data/demoqa/` | Existing test data structure to follow |

### Pattern for generating a new test

```
1. Describe the user flow in plain English
2. Framework generates: pages/<name>.page.ts + tests/generated/<name>.spec.ts
3. Test data goes in: data/<site>/<page>.data.ts
4. Spec imports data, calls page object methods, asserts result
```

### Example prompt for Claude / Cursor

```
Read WORKFLOW.md and docs/DEMOQA_NOTES.md.

Generate a Playwright test for the DemoQA Buttons page (/buttons).
- Use Page Object Model pattern
- Create pages/demoqa-buttons.page.ts
- Create data/demoqa/buttons.data.ts with test scenarios
- Create tests/generated/demoqa-buttons.spec.ts
- Test: click "Click Me" button and verify the click message appears
- Use BASE_URL from config, no hardcoded URLs
- Follow locator priority from WORKFLOW.md
```

---

## Auto-Healing Guardrails

```
maxHealingAttemptsPerStep : 3
maxHealingAttemptsPerRun  : 10
confidenceThreshold       : 0.85
```

- Every patch is logged in `ai/memory/healing-log.json` with before/after diff
- Assertion failures are never healed — they indicate real product bugs
- Changes are limited to `tests/` and `pages/` directories only

---

## Documentation

| File | Description |
|---|---|
| `WORKFLOW.md` | Full AI agent workflow guide |
| `docs/DEMOQA_NOTES.md` | DemoQA site-specific interaction notes |
| `docs/PROMPTS_GUIDE.md` | Prompt examples, demo scenario, output format |
| `docs/system-architecture.md` | Component diagram and data flow |
| `docs/codebase-summary.md` | File inventory and module responsibilities |

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `BASE_URL` | Yes | — | Target website base URL |
| `ANTHROPIC_API_KEY` | No | — | Claude API key (optional) |
| `HEALING_CONFIDENCE_THRESHOLD` | No | `0.85` | Min confidence to auto-patch |
| `CLAUDE_MODEL` | No | `claude-sonnet-4-6` | Override Claude model |
