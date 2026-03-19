# PROMPTS_GUIDE.md — AI-Driven Testing Workflow Guide

Practical prompts and command examples for using this framework with Claude Code, Cursor, or any AI assistant.

---

## Section 1 — Overview

This project is an AI-driven Playwright test automation framework. It supports the following workflow:

```
Prompt → Analyze → Generate → Run → Fail → Classify → Heal → Rerun → Report
```

You can use AI prompts to:

| Goal | What to ask |
|---|---|
| Generate tests | Describe the user flow in plain English |
| Run existing tests | Ask Claude to run a specific spec file |
| Simulate a failure | Ask Claude to intentionally break a locator |
| Classify failures | Ask Claude to analyze the error output |
| Fix issues | Ask Claude to apply a minimal targeted fix |
| Rerun tests | Ask Claude to rerun and confirm the fix |

All test data lives in `data/`, all interactions live in `pages/`, and specs contain only flow + assertions.

---

## Section 2 — Run Test (Pass Scenario)

### Prompt

```
Run the DemoQA Text Box test using the existing Page Object and centralized test data.
Use headed mode so I can observe the browser.

Command:
HEADLESS=false npx tsx src/cli.ts run --specs tests/generated/demoqa-text-box.spec.ts

Expected result:
- 1 test passes
- Output section is visible
- All submitted values appear in the output
```

### Direct Playwright command (headed mode)

```bash
HEADLESS=false npx playwright test tests/generated/demoqa-text-box.spec.ts --headed
```

### What to expect

```
✓  should submit text box form and verify output values  (4.6s)
1 passed
```

The browser will open, fill the form, submit, and verify the output section contains the submitted name, email, and addresses.

---

## Section 3 — Demo Scenario (Fail → Fix → Pass)

This section demonstrates the full failure and recovery loop.

### Step 1 — Break a locator intentionally

Use this prompt with Claude or Cursor:

```
In pages/demoqa-text-box.page.ts, change the permanentAddressTextarea locator from:
  page.locator('#permanentAddress')
to:
  page.locator('#permanentAddres2')

This simulates a locator drift — the element ID changed and the test no longer finds it.
Do not change anything else. Do not modify the spec or test data.
```

### Step 2 — Run the test in headed mode

```
Run the DemoQA Text Box test in headed mode to observe the failure:

  HEADLESS=false npx playwright test tests/generated/demoqa-text-box.spec.ts --headed --reporter=list

Show me the full error output.
```

### Step 3 — Classify the failure

```
Analyze the failure from the previous test run.

The test failed with a timeout on the permanentAddress field.
Classify the failure:
- What type of failure is this?
- Is it healable?
- What is the last known locator and action?
- What should the fix be?
```

Expected classification:
- **Category:** `timeout_action` or `locator_not_found`
- **Healable:** Yes
- **Last locator:** `#permanentAddres2`
- **Last action:** `fill`
- **Suggested fix:** restore the correct locator `#permanentAddress`

### Step 4 — Apply a minimal fix

```
Fix the broken locator in pages/demoqa-text-box.page.ts.

Change:
  page.locator('#permanentAddres2')
back to:
  page.locator('#permanentAddress')

Do not modify the spec file.
Do not modify the test data.
Do not change any assertions.
Keep the fix to one line only.
```

### Step 5 — Rerun and verify

```
Rerun the DemoQA Text Box test in headed mode:

  HEADLESS=false npx playwright test tests/generated/demoqa-text-box.spec.ts --headed --reporter=list

Confirm that:
- 1 test passes
- No locator errors
- Output section is visible with correct values
```

---

## Section 4 — Prompt Guidelines

Follow these rules when prompting Claude or any AI assistant in this project:

### Always

- **Target page objects** for locator changes, not spec files
- **Reference data files** when changing test input values (`data/demoqa/`)
- **Specify the file path** in your prompt to avoid ambiguity
- **Ask for minimal changes** — one locator fix, not a full rewrite
- **Request English-only output** for all responses and explanations

### Never

- **Do not ask Claude to modify business assertions** — assertions reflect expected behavior
- **Do not embed raw form values in specs** — use `data/demoqa/` data files
- **Do not ask Claude to skip or disable failing tests** — diagnose and fix the root cause
- **Do not use force-click or arbitrary sleeps** as permanent fixes
- **Do not hardcode URLs** — always use `BASE_URL` from `.env`

### Preferred prompt structure

```
Context: [what page / feature / file]
Problem: [what failed or what you want to do]
Constraint: [what must not change]
Action: [what to do]
Verify: [how to confirm it worked]
```

---

## Section 5 — Example Output Format

When Claude correctly handles the fail → fix → pass loop, the output should look like this:

### Failure detected

```
✗  should submit text box form and verify output values  (30.1s)

Error: locator.fill: Timeout 30000ms exceeded.
  locator: #permanentAddres2
  lastAction: fill
  failingStep: fillPermanentAddress
  category: timeout_action
  healable: true
  confidence: 0.88
```

### Classification

```
Category: timeout_action
Confidence: 0.88
Locator: #permanentAddres2
Action: fill
Suggestion: Re-scan DOM and find replacement locator
```

### Fix applied

```
File: pages/demoqa-text-box.page.ts
Line 30:
  Before: page.locator('#permanentAddres2')
  After:  page.locator('#permanentAddress')

Reason: locator ID had a typo — #permanentAddres2 does not exist on the page.
        Restored to the correct stable ID: #permanentAddress.
```

### Rerun result

```
✓  should submit text box form and verify output values  (4.6s)

1 passed

Output section visible: ✓
Name displayed: ✓
Email displayed: ✓
Current address displayed: ✓
Permanent address displayed: ✓
```

### Final status

```
Status: HEALED
Tests: 1 passed, 0 failed
Healing attempts: 1
Confidence: 0.88
Patch: pages/demoqa-text-box.page.ts line 30
```

---

## Quick Reference

```bash
# Run all generated tests
npx playwright test tests/generated/

# Run specific spec (headless)
npx playwright test tests/generated/demoqa-text-box.spec.ts

# Run specific spec (headed — observe browser)
npx playwright test tests/generated/demoqa-text-box.spec.ts --headed

# Run through healing pipeline
npx tsx src/cli.ts run --specs tests/generated/demoqa-text-box.spec.ts

# Run in headed mode via CLI
HEADLESS=false npx tsx src/cli.ts run --specs tests/generated/demoqa-text-box.spec.ts

# TypeScript compile check
npx tsc --noEmit
```
