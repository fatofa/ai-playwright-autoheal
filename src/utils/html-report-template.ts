import type { FinalReport } from '../types/report.types.js';

/**
 * Renders a self-contained HTML report for a test run.
 * Includes: summary dashboard, test results table,
 * healing actions log with diffs, unhealed failures.
 */
export function renderHtmlReport(report: FinalReport): string {
  const { summary, testResults, healingSessions, unhealedFailures, metadata } = report;

  const allResults = testResults.flatMap(r => r.results.map(c => ({ ...c, specFile: r.specFile })));

  const healedPatches = healingSessions.flatMap(s =>
    s.attempts
      .filter(a => a.action === 'patched')
      .map(a => ({ ...a, specFile: s.specFile }))
  );

  const statusBadge = (status: string) => {
    const color = status === 'passed' ? 'var(--pass)' : status === 'failed' ? 'var(--fail)' : '#94a3b8';
    return `<span style="background:${color};color:#fff;padding:2px 8px;border-radius:4px;font-size:12px">${status}</span>`;
  };

  const rows = allResults.map(r => {
    const errMsg = r.error?.message?.slice(0, 100) ?? '';
    const healed = healedPatches.some(h => h.testName === r.testName) ? 'Yes' : 'No';
    return `<tr>
      <td>${r.testName}</td>
      <td>${statusBadge(r.status)}</td>
      <td>${r.duration}ms</td>
      <td style="font-size:12px;color:#94a3b8">${errMsg}</td>
      <td>${healed}</td>
    </tr>`;
  }).join('');

  const patchBlocks = healedPatches.map(h => `
    <div style="margin-bottom:16px;padding:12px;background:var(--surface);border-radius:6px;border-left:3px solid var(--heal)">
      <div style="font-weight:600;margin-bottom:4px">${h.testName}</div>
      <div style="font-size:12px;color:#94a3b8;margin-bottom:8px">Confidence: ${(h.confidence.composite * 100).toFixed(0)}%</div>
      <pre style="background:#0a0f1a;padding:10px;border-radius:4px;font-size:12px;overflow-x:auto;white-space:pre-wrap">${h.diff ?? 'No diff available'}</pre>
    </div>`).join('');

  const unhealedRows = unhealedFailures.map(f => `<tr>
    <td>${f.testCase.testName}</td>
    <td>${f.category}</td>
    <td style="font-size:12px">${f.suggestedAction}</td>
  </tr>`).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Auto-Healing Test Report</title>
<style>
  :root{--pass:#22c55e;--fail:#ef4444;--heal:#f97316;--bg:#0f172a;--surface:#1e293b;--text:#f1f5f9}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,sans-serif;background:var(--bg);color:var(--text);padding:24px}
  h1{font-size:24px;margin-bottom:4px}
  h2{font-size:18px;margin:24px 0 12px;border-bottom:1px solid #334155;padding-bottom:6px}
  .subtitle{color:#94a3b8;font-size:14px;margin-bottom:24px}
  .cards{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:24px}
  .card{background:var(--surface);border-radius:8px;padding:16px 24px;min-width:120px;text-align:center}
  .card .val{font-size:32px;font-weight:700}
  .card .lbl{font-size:12px;color:#94a3b8;margin-top:4px}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th{text-align:left;padding:8px 12px;background:var(--surface);color:#94a3b8;font-weight:500}
  td{padding:8px 12px;border-bottom:1px solid #1e293b}
  tr:hover td{background:#1a2540}
  .meta{display:flex;flex-wrap:wrap;gap:16px;font-size:13px;color:#94a3b8}
  .meta span b{color:var(--text)}
</style>
</head>
<body>
<h1>Auto-Healing Test Report</h1>
<p class="subtitle">${summary.timestamp} &mdash; ${metadata.baseUrl}</p>

<div class="cards">
  <div class="card"><div class="val">${summary.totalTests}</div><div class="lbl">Total</div></div>
  <div class="card"><div class="val" style="color:var(--pass)">${summary.passed}</div><div class="lbl">Passed</div></div>
  <div class="card"><div class="val" style="color:var(--fail)">${summary.failed}</div><div class="lbl">Failed</div></div>
  <div class="card"><div class="val" style="color:var(--heal)">${summary.healed}</div><div class="lbl">Healed</div></div>
</div>

<h2>Test Results</h2>
<table>
  <thead><tr><th>Test</th><th>Status</th><th>Duration</th><th>Error</th><th>Healed</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="5" style="color:#94a3b8">No results</td></tr>'}</tbody>
</table>

<h2>Healing Actions</h2>
${patchBlocks || '<p style="color:#94a3b8">No patches applied.</p>'}

<h2>Unhealed Failures</h2>
<table>
  <thead><tr><th>Test</th><th>Category</th><th>Suggested Action</th></tr></thead>
  <tbody>${unhealedRows || '<tr><td colspan="3" style="color:#94a3b8">None</td></tr>'}</tbody>
</table>

<h2>Metadata</h2>
<div class="meta">
  <span><b>Environment:</b> ${metadata.environment}</span>
  <span><b>Browser:</b> ${metadata.browser}</span>
  <span><b>Branch:</b> ${metadata.branch ?? 'N/A'}</span>
  <span><b>Commit:</b> ${metadata.commitSha?.slice(0, 7) ?? 'N/A'}</span>
  <span><b>Run ID:</b> ${metadata.runId ?? 'N/A'}</span>
  <span><b>Duration:</b> ${(summary.duration / 1000).toFixed(1)}s</span>
  <span><b>Healing Rate:</b> ${summary.healingRate}</span>
</div>
</body>
</html>`;
}
