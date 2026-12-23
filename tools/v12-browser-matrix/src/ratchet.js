/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The ratchet: a run passes when its findings are exactly the baseline in
// known.json, fails when a finding is new, and fails when a baseline entry no
// longer reproduces (so a fix is written down and the baseline only shrinks).
//
// An entry names a failure by project, story, probe and selector, and lists the
// contexts (theme, viewport, direction, ground) it reproduces in. A finding is
// known when its (project, story, probe, selector) and its context are listed.

/**
 * @typedef {object} KnownEntry
 * @property {string} project The Playwright project.
 * @property {string} story The story id, or `*` for a motion-level leak (named by selector).
 * @property {string} probe The probe.
 * @property {string} selector What was measured.
 * @property {string[]} contexts Where it reproduces.
 * @property {string} measured The value measured when it was written down.
 * @property {string} reason One line: why this is a finding and not a probe error.
 */

/**
 * The motion-level probe names a leak by the selector that carries it, in
 * whatever story it shows up, so its baseline entry has no story ('*') and
 * lists story and variant in its contexts. Every other probe is per story.
 */
const COMPONENT_LEVEL = /^motion-level\//;

const pairOf = (key, context) => `${key} @ ${context}`;

/** The identity of a failure, without its context. Works for a finding and for an entry. */
export const keyOf = (f) =>
  [
    f.project,
    COMPONENT_LEVEL.test(f.probe) ? '*' : f.story,
    f.probe,
    f.selector,
  ].join(' | ');

/** The context a finding is known by. */
const contextOf = (f) =>
  COMPONENT_LEVEL.test(f.probe) ? `${f.story} ${f.context}` : f.context;

/**
 * Extracts the primary numeric severity from a finding's `measured` string so
 * the ratchet catches a known finding that gets worse (for example 80ms -> 800ms,
 * 5px -> 50px, 399px -> 900px). Returns null when `measured` is non-numeric.
 *
 * @param {string | undefined} measured The measured text.
 * @returns {number | null} The numeric severity, or null.
 */
export function severityOf(measured) {
  if (!measured) return null;
  const patterns = [
    /\boff by ([\d.]+)px\b/,
    /\bscrollWidth ([\d.]+)px\b/,
    /\bis ([\d.]+)px from its trigger\b/,
    /\b([\d.]+)ms\b/,
  ];
  for (const re of patterns) {
    const m = re.exec(measured);
    if (m) {
      const n = Number.parseFloat(m[1]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

/**
 * Groups findings into baseline entries.
 *
 * @param {import('./findings.js').Finding[]} findings The findings.
 * @returns {Omit<KnownEntry, 'reason'>[]} One per project, story, probe and selector.
 */
export function toEntries(findings) {
  const groups = new Map();
  for (const f of findings) {
    const key = keyOf(f);
    if (!groups.has(key)) {
      groups.set(key, {
        project: f.project,
        story: COMPONENT_LEVEL.test(f.probe) ? '*' : f.story,
        probe: f.probe,
        selector: f.selector,
        contexts: new Set(),
        measured: f.measured,
      });
    } else {
      const cur = groups.get(key);
      const prevN = severityOf(cur.measured);
      const nextN = severityOf(f.measured);
      if (prevN !== null && nextN !== null && nextN > prevN) {
        cur.measured = f.measured;
      }
    }
    groups.get(key).contexts.add(contextOf(f));
  }
  return [...groups.values()]
    .map((g) => ({ ...g, contexts: [...g.contexts].sort() }))
    .sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
}

/**
 * Compares a run with the baseline.
 *
 * @param {import('./findings.js').Finding[]} findings What the run found.
 * @param {KnownEntry[]} known The baseline.
 * @param {string[]} projects The projects the run covered; the others' entries are not judged.
 * @returns {{ added: import('./findings.js').Finding[], stale: string[], matched: number, problems: string[] }}
 *   Findings not in the baseline (or worse than the baseline's measured severity),
 *   baseline pairs not reproduced, how many findings were known, and baseline
 *   entries that are malformed.
 */
export function compare(findings, known, projects) {
  const problems = [];
  const knownPairs = new Map();
  for (const entry of known) {
    if (!projects.includes(entry.project)) continue;
    if (!entry.reason || /^todo\b/i.test(entry.reason.trim())) {
      problems.push(`${keyOf(entry)}: no reason`);
    }
    const baseSeverity = severityOf(entry.measured);
    for (const context of entry.contexts) {
      knownPairs.set(pairOf(keyOf(entry), context), baseSeverity);
    }
  }
  const seen = new Set();
  const added = [];
  let matched = 0;
  for (const f of findings) {
    const pair = pairOf(keyOf(f), contextOf(f));
    if (knownPairs.has(pair)) {
      seen.add(pair);
      const baseSeverity = knownPairs.get(pair);
      const foundSeverity = severityOf(f.measured);
      if (
        baseSeverity !== null &&
        foundSeverity !== null &&
        foundSeverity > baseSeverity + 1e-6
      ) {
        added.push(f);
      } else {
        matched += 1;
      }
    } else {
      added.push(f);
    }
  }
  const stale = [...knownPairs.keys()].filter((p) => !seen.has(p)).sort();
  return { added, stale, matched, problems };
}
