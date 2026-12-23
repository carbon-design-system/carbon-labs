/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One failing probe, as data: the story, ground, theme, selector, the measured
// value and the threshold. A finding prints as one line and is written, with
// the rest, to the run's JSON report. The run never fails a Playwright
// assertion for a finding: bin/matrix.js compares the set of findings with
// known.json (src/ratchet.js) and sets the exit code.

import fs from 'node:fs';
import path from 'node:path';

/**
 * @typedef {object} Finding
 * @property {string} project The Playwright project.
 * @property {string} story The story id.
 * @property {string} probe The probe, as `family/check`.
 * @property {string} selector What was measured, a short CSS-like path.
 * @property {string} measured The measured value, as text.
 * @property {string} threshold The limit, as text.
 * @property {string} context Theme, viewport, direction and ground the story was in.
 */

/**
 * Builds a finding.
 *
 * @param {Omit<Finding, 'context'> & { theme?: string, variant?: string, ground?: string }} input
 *   The parts; `theme`, `variant` (viewport and direction) and `ground` make up the context.
 * @returns {Finding} The finding.
 */
export function finding({ theme, variant, ground, ...rest }) {
  const context = [theme, variant, ground && `ground=${ground}`]
    .filter(Boolean)
    .join(' ');
  return { ...rest, context };
}

/**
 * The line a finding prints as.
 *
 * @param {Finding} f The finding.
 * @returns {string} One line.
 */
export function formatLine(f) {
  return [
    f.project,
    f.story,
    f.probe,
    f.context,
    f.selector,
    `measured ${f.measured}`,
    `threshold ${f.threshold}`,
  ].join(' | ');
}

/** Where the findings of a run are written (one file per test). */
export function findingsDir(out = process.env.MATRIX_OUT) {
  return path.join(out, 'findings');
}

/**
 * Writes a test's findings and notes to the run's folder.
 *
 * @param {import('@playwright/test').TestInfo} testInfo The test.
 * @param {Finding[]} findings The failing probes (one per story, probe, selector and context).
 * @param {string[]} [notes] Informational lines (never failures).
 */
export function record(testInfo, findings, notes = []) {
  const seen = new Set();
  findings = findings.filter((f) => {
    const key = [f.story, f.probe, f.selector, f.context].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const dir = path.join(findingsDir(), testInfo.project.name);
  fs.mkdirSync(dir, { recursive: true });
  const slug = testInfo.titlePath
    .slice(1)
    .join('--')
    .replace(/[^a-zA-Z0-9._-]+/g, '_');
  fs.writeFileSync(
    path.join(dir, `${slug}.json`),
    JSON.stringify({ title: testInfo.title, findings, notes }, null, 2)
  );
}

/**
 * Reads every finding a run wrote.
 *
 * @param {string} out The run's output folder.
 * @returns {{ findings: Finding[], notes: string[] }} All of them, in a stable order.
 */
export function readFindings(out) {
  const root = findingsDir(out);
  const findings = [];
  const notes = [];
  if (!fs.existsSync(root)) return { findings, notes };
  for (const project of fs.readdirSync(root).sort()) {
    for (const file of fs.readdirSync(path.join(root, project)).sort()) {
      const data = JSON.parse(
        fs.readFileSync(path.join(root, project, file), 'utf8')
      );
      findings.push(...data.findings);
      notes.push(...data.notes);
    }
  }
  findings.sort((a, b) => formatLine(a).localeCompare(formatLine(b)));
  return { findings, notes: notes.sort() };
}
