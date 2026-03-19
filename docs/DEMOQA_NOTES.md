# DemoQA Site-Specific Notes for AI Agents

Target: `https://demoqa.com`
Relevant page: `/automation-practice-form` (Forms > Practice Form)

These notes document known quirks, workarounds, and best practices for automating DemoQA.
Read this before generating or patching tests for any DemoQA page.

---

## 1. No data-testid Attributes

DemoQA has **zero** `data-testid` or `data-test` attributes.
`getByTestId()` will never work here — skip to the next priority level.

Locator strategy for DemoQA:
```
getByRole → getByLabel → getByPlaceholder → getByText → CSS (by ID or class)
```

---

## 2. Radio Buttons Are Hidden Inputs

**Problem:** Gender radio buttons (`Male`, `Female`, `Other`) are `<input type="radio">` elements
with `opacity: 0` and `position: absolute`. Playwright's default click targets the input,
which is not interactable.

**Fix:** Click the `<label>` text instead.

```typescript
// WRONG — will throw "element not visible" or "not interactable"
await page.getByLabel('Male').click();
await page.locator('input[value="Male"]').click();

// CORRECT — clicks the visible label
await page.getByText('Male', { exact: true }).click();
```

This applies to all radio groups on DemoQA. Checkboxes may have the same pattern.

---

## 3. Ad Overlays Block Interactions

DemoQA injects ad banners and consent popups that overlap form elements.

Known overlay selectors:
- `#fixedban` — sticky banner at bottom
- `.fc-consent-root` — GDPR consent popup (appears in some regions)

**Fix:** Remove them via `page.evaluate()` before interacting with the form.

```typescript
await page.evaluate(() => {
  document.querySelectorAll('#fixedban, .fc-consent-root').forEach(el => el.remove());
});
```

Call this in `navigateToForm()` after `waitForLoadState('domcontentloaded')`.
Must be called before any form interaction — ads appear on page load.

---

## 4. Submit Button Requires Scroll

The Submit button is below the fold on standard viewport sizes.
Clicking without scrolling may hit the ad banner instead.

**Fix:** Always call `scrollIntoViewIfNeeded()` before clicking Submit.

```typescript
await this.submitButton.scrollIntoViewIfNeeded();
await this.submitButton.click();
```

---

## 5. Confirmation Modal Structure

After successful form submission, a Bootstrap modal appears with a table of submitted values.

```html
<div role="dialog" class="modal fade show">
  <div class="modal-content">
    <div class="modal-header">
      <h5 id="example-modal-sizes-title-lg">Thanks for submitting the form</h5>
    </div>
    <div class="modal-body">
      <table class="table table-dark table-striped">
        <tbody class="table-responsive">
          <tr>
            <td>Student Name</td>
            <td>John Doe</td>
          </tr>
          <!-- more rows -->
        </tbody>
      </table>
    </div>
    <div class="modal-footer">
      <button type="button" id="closeLargeModal">Close</button>
    </div>
  </div>
</div>
```

**Locators:**

```typescript
// Wait for modal to appear
const modal = page.getByRole('dialog');
await modal.waitFor({ state: 'visible' });

// Verify submission title
await expect(page.getByText('Thanks for submitting the form')).toBeVisible();

// Read a value from confirmation table
const row = page.locator('.table-responsive tr', { hasText: 'Student Name' });
const value = await row.locator('td').last().innerText();

// Close the modal
await page.getByRole('button', { name: 'Close' }).click();
await modal.waitFor({ state: 'hidden' });
```

**Important:** The Close button ID is `closeLargeModal`. If `getByRole('button', { name: 'Close' })` matches
multiple elements (page has other Close buttons), scope it inside the modal:
```typescript
await modal.getByRole('button', { name: 'Close' }).click();
```

---

## 6. Form Fields — Stable Locators

| Field | Best Locator | Notes |
|---|---|---|
| First Name | `getByPlaceholder('First Name')` | Unique on page |
| Last Name | `getByPlaceholder('Last Name')` | Unique on page |
| Email | `getByPlaceholder('name@example.com')` | Unique on page |
| Mobile | `getByPlaceholder('Mobile Number')` | If ambiguous, use `#mobileNumber` |
| Date of Birth | `#dateOfBirthInput` | Datepicker — needs special handling |
| Subjects | `#subjectsInput` | Autocomplete input |
| Submit | `getByRole('button', { name: 'Submit' })` | Must scroll into view first |

Gender radio labels: `'Male'`, `'Female'`, `'Other'` — use `getByText(gender, { exact: true })`

---

## 7. Force Click Fallback

Some elements on DemoQA may require `force: true` when covered by dynamic content
(ads that flash briefly, dropdowns still animating).

**Use force sparingly — only when the element is confirmed present and interactable
but transiently obscured:**

```typescript
await element.click({ force: true });
```

**Do NOT use force as a default.** Always remove known overlays first (see section 3).
Force-clicking a covered element can mask real bugs or flaky ad timing.

---

## 8. Datepicker and Autocomplete (Advanced)

The Date of Birth field uses a React datepicker:
```typescript
// Click input to open calendar
await page.locator('#dateOfBirthInput').click();
// Type date directly (faster than calendar navigation)
await page.locator('#dateOfBirthInput').fill('01 Jan 2000');
await page.keyboard.press('Enter');
```

The Subjects field is an autocomplete:
```typescript
await page.locator('#subjectsInput').type('Math');
await page.getByText('Maths').click(); // select from dropdown
```

---

## 9. Avoiding Flakiness

| Issue | Cause | Fix |
|---|---|---|
| Element not interactable | Ad banner overlapping | Remove overlays in `navigateToForm()` |
| Strict mode violation on Mobile field | Duplicate placeholder text at some viewport sizes | Use `#mobileNumber` CSS selector |
| Modal not visible after submit | Page scroll position blocks it | Wait for `dialog` role state `visible` |
| Radio click ignored | Clicking hidden `<input>` | Click label text with `getByText` |
| Submit click misses | Button below fold | `scrollIntoViewIfNeeded()` first |

General rules:
- Always `waitForLoadState('domcontentloaded')` before removing overlays
- Always wait for modal before reading confirmation values
- Never use `page.waitForTimeout()` — use `waitFor({ state })` instead

---

## 10. Test Data Files

All DemoQA test input values live in `data/demoqa/`:

| File | Exports | Used by |
|---|---|---|
| `practice-form.data.ts` | `validSubmissions`, `edgeCaseSubmissions` | `demoqa-form.spec.ts` |
| `text-box.data.ts` | `validTextBox`, `edgeCaseTextBox` | `demoqa-text-box.spec.ts` |

**Never hardcode strings like `'John'`, `'9876543210'` in spec files.**
Always import from the data file and reference via `data.fieldName`.

```typescript
// WRONG
await formPage.fillMobile('9876543210');
expect(mobile).toBe('9876543210');

// CORRECT
const data = validSubmissions.john;
await formPage.fillMobile(data.mobile);
expect(mobile).toBe(data.mobile);
```

---

## 11. Page Object Location

```
pages/demoqa-form.page.ts   ← DemoQAFormPage class
pages/base.page.ts          ← BasePage (goto, waitForLoad)
tests/generated/demoqa-form.spec.ts  ← 5 test cases
```

The page object handles all DemoQA quirks internally.
Spec files should never contain ad-removal logic, scroll calls, or force clicks directly.
Keep those encapsulated in the page object methods.
