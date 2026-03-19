# System Architecture: Auto-Healing Playwright Framework

## System Overview

End-to-end autonomous test automation pipeline combining Playwright test execution with AI-driven failure analysis and automatic locator healing.

```
┌─────────────────────────────────────────────────────────────────┐
│  USER: Natural Language Test Requirement (NL Prompt)            │
└────────────────────────┬────────────────────────────────────────┘
                         │
        ┌────────────────▼────────────────┐
        │   Prompt Interpreter (Agent 1)  │  Parse & validate input
        │   ↓ extract user intent         │
        ├────────────────────────────────┤
        │ Requirement Analyzer (Agent 2)  │  Define scope & pass criteria
        │ ↓ extract test requirements     │
        ├────────────────────────────────┤
        │    Test Planner (Agent 3)       │  Break down into steps
        │ ↓ create test blueprint         │
        ├────────────────────────────────┤
        │   Test Generator (Agent 4)      │  Generate Playwright spec
        │ ↓ write test code               │
        └────────────────────┬────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │    DOM Scanner & Locator Resolver   │
        │  (Agents 5-6) [MEMORY LAYER]        │
        │  • Scan page elements               │
        │  • Resolve locators by priority     │
        │  • Apply healing history            │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │    Test Executor (Agent 7)          │
        │  • Run Playwright test              │
        │  • Capture pass/fail & error logs   │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │  Failure Analyzer (Agent 8)         │
        │  • Classify failure type:           │
        │    - Stale element (XPath broken)   │
        │    - Flaky (intermittent)           │
        │    - Test logic issue               │
        │  • Extract error context            │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │  Guardrails (Agent 9)               │
        │  • Min confidence threshold: 0.85   │
        │  • Max patch attempts: 3            │
        │  • Scope validation: no env changes │
        └────────────────────┬────────────────┘
                        Yes  │  No (pass-through)
        ┌────────────────────▼────────────────┐
        │ Auto-Healing Engine (Agent 10)      │
        │ • Suggest new locators              │
        │ • Generate AST patches              │
        │ • Apply confidence scoring          │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │    Patch Manager (Agent 11)         │
        │  • Write AST patches to disk        │
        │  • Update locator history           │
        │  • Log healing attempt              │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │  Re-run Test (Executor)             │
        │  ↓ verify healing worked            │
        └────────────────────┬────────────────┘
                             │
        ┌────────────────────▼────────────────┐
        │    Final Reporter (Agent 12)        │
        │  • HTML report with timeline        │
        │  • JSON export for CI/CD            │
        │  • Healing success metrics          │
        └────────────────────┬────────────────┘
                             │
                    ┌────────▼────────┐
                    │  OUTPUT REPORT  │
                    └─────────────────┘
```

## Module Responsibilities

### 1-4: Front-End Analysis (NL → Code)
- **PromptInterpreter:** Tokenize user requirement, validate completeness
- **RequirementAnalyzer:** Extract test scope, pass/fail logic, target app
- **TestPlanner:** Decompose into ordered test steps with assertions
- **TestGenerator:** Emit Playwright spec code (TypeScript)

### 5-6: Element Locator Resolution
- **DOMScanner:** Crawl page, extract element trees, suggest selectors
- **LocatorResolver:** Rank locators via priority system + confidence scoring

**Locator Priority (fallback order):**
```
1. getByTestId()          [highest - explicit, stable]
2. getByRole()            [semantic, accessible]
3. getByLabel()           [form labels]
4. getByAltText()         [images]
5. getByTitle()           [tooltips]
6. getByPlaceholder()     [inputs]
7. locator("css-selector") [CSS fallback]
8. locator("//xpath")      [lowest - brittle]
```

### 7-8: Execution & Analysis
- **TestExecutor:** Spawn Playwright, capture stdout/stderr, parse results
- **FailureAnalyzer:** Classify failures (stale → 0.95 confidence, flaky → 0.50, logic → 0)

### 9-10: Healing Decision & Generation
- **Guardrails:** Safety gates (min confidence 0.85, max 3 attempts, scope checks)
- **AutoHealingEngine:** Suggest new locators, generate AST patches with confidence

**Confidence Scoring (7 components):**
```
confidence =
  0.15 × locator_priority_score
  + 0.20 × element_stability_score (from history)
  + 0.15 × page_layout_consistency
  + 0.20 × test_context_similarity
  + 0.15 × llm_suggestion_ranking
  + 0.10 × patch_reversibility_score
  + 0.05 × previous_healing_success_rate
```

### 11-12: Persistence & Output
- **PatchManager:** Write AST-based patches, update memory (locator-history.json, healing-log.json)
- **FinalReporter:** Generate HTML timeline + JSON metrics for CI/CD integration

## Memory Layer (Persistence)

**locator-history.json:**
```json
{
  "page_url": {
    "test_id": {
      "locators": [
        { "selector": "...", "last_seen": "2026-03-19T10:30:00Z", "success_rate": 0.95 }
      ],
      "drift_detected": false
    }
  }
}
```

**healing-log.json:**
```json
{
  "sessions": [
    {
      "timestamp": "2026-03-19T10:30:00Z",
      "test_name": "...",
      "failure_type": "stale",
      "suggested_locator": "...",
      "confidence": 0.87,
      "patch_applied": true,
      "rerun_passed": true
    }
  ]
}
```

## Guardrails

1. **Confidence Threshold:** Only heal if score ≥ 0.85
2. **Attempt Limit:** Max 3 healing attempts per test failure
3. **Scope Check:** No environment/config modifications
4. **Reversibility:** Ensure patches can be rolled back
5. **Audit Trail:** Log all decisions + reasoning

## Data Flow

```
Test Data (from /data/) → Test Execution → Failure Analysis → Healing Decision
  → AST Patch Generation → Write to Disk → Re-run Test
  → Report → Memory Update
```

**Test Data Pattern:** All input values live in `/data/<site>/<page>.data.ts` as typed datasets.
Specs import and reference data objects (e.g., `validSubmissions.john.firstName`) instead of hardcoded strings.

## Integration Points

- **Playwright API:** Native page object model, auto-wait mechanisms
- **Claude API:** All 12 agents backed by Claude for reasoning
- **ts-morph:** AST parsing & code modification (zero regex)
- **Node.js:** File I/O, process spawning for test execution
