/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The budget tier's judgment, pure: what was measured, turned into checks,
// each compared with the budgets file. A count over its limit fails the run;
// a time over its warning warns, and fails only over its `fail` limit.
// A `minimums` entry is a floor: a check that must reach it (an overlay's open
// must show the overlay). An allowance raises one target's limit for one
// count, to what it measured when it was added.

/**
 * Whether a story is page-level (its title starts with one of the file's
 * `pageLevel` titles).
 *
 * @param {string} title The story's title.
 * @param {string[]} pageLevel Title prefixes.
 * @returns {boolean} Whether it is.
 */
export const isPageLevel = (title, pageLevel = []) =>
  pageLevel.some((p) => title === p || title.startsWith(`${p}/`));

/**
 * The lowest of each live count over the baseline stories.
 *
 * @param {object[]} rows The baseline stories' counts at rest.
 * @returns {Record<string, number>} The baseline.
 */
export function baselineOf(rows) {
  const keys = [
    'resizeObservers',
    'mutationObservers',
    'windowListeners',
    'documentListeners',
  ];
  const out = Object.fromEntries(
    keys.map((k) => [k, Math.min(...rows.map((r) => r[k]))])
  );
  const types = new Set(rows.flatMap((r) => Object.keys(r.windowTypes ?? {})));
  out.windowTypes = Object.fromEntries(
    [...types].map((t) => [
      t,
      Math.min(...rows.map((r) => r.windowTypes?.[t] ?? 0)),
    ])
  );
  return out;
}

/**
 * The event types a page holds more window listeners for than the baseline,
 * as `type +n` words.
 *
 * @param {Record<string, number>} [types] The page's counts by type.
 * @param {Record<string, number>} [base] The baseline's.
 * @returns {string | undefined} The words, or nothing when none.
 */
export function extraTypes(types = {}, base = {}) {
  const words = Object.entries(types)
    .filter(([t, n]) => n > (base[t] ?? 0))
    .map(([t, n]) => `${t} +${n - (base[t] ?? 0)}`);
  return words.length ? words.join(', ') : undefined;
}

/**
 * How much the live counts grew between two moments: the sum of each count's
 * increase (a count that fell adds nothing).
 *
 * @param {Record<string, number>} before The counts before.
 * @param {Record<string, number>} after The counts after.
 * @returns {number} The growth.
 */
export function growthOf(before, after) {
  let n = 0;
  for (const k of Object.keys(after)) {
    n += Math.max(0, after[k] - (before[k] ?? 0));
  }
  return n;
}

/**
 * The checks the measurements make.
 *
 * @param {{ baseline: Record<string, number>,
 *   stories?: object[], probes?: object[] }} measured What was measured:
 *   the baseline, each story at rest, each interaction.
 * @param {{ pageLevel?: string[], restObservers?: string }} budgets The
 *   budgets file.
 * @returns {{ target: string, metric: string, value: number | null,
 *   attempts?: number[], level?: string, error?: string }[]} The checks.
 */
export function checksOf(measured, budgets) {
  const checks = [];
  const { baseline } = measured;
  for (const s of measured.stories ?? []) {
    if (s.error) {
      checks.push({
        target: s.id,
        metric: 'measured',
        value: null,
        error: s.error,
      });
      continue;
    }
    const level = isPageLevel(s.title, budgets.pageLevel)
      ? 'page'
      : 'component';
    if (s.observed) {
      checks.push(
        {
          target: s.id,
          metric: 'rest.resizeObservers',
          level,
          value: Math.max(0, s.resizeObservers - baseline.resizeObservers),
        },
        {
          target: s.id,
          metric: 'rest.mutationObservers',
          level,
          value: Math.max(0, s.mutationObservers - baseline.mutationObservers),
        }
      );
    }
    checks.push(
      {
        target: s.id,
        metric: 'rest.framesPerSecond',
        value: s.framesPerSecond,
      },
      {
        target: s.id,
        metric: 'rest.layoutsPerSecond',
        value: s.layoutsPerSecond,
      }
    );
  }
  for (const p of measured.probes ?? []) {
    const target = p.id;
    if (p.error) {
      checks.push({ target, metric: 'measured', value: null, error: p.error });
      continue;
    }
    if (p.kind === 'hover') {
      checks.push({
        target,
        metric: 'hover.readsPerMove',
        value: round(p.reads.component / Math.max(1, p.moves)),
      });
      if (p.textOnly) {
        checks.push({ target, metric: 'hover.renders', value: p.renders });
      }
    } else if (p.kind === 'typing') {
      checks.push({
        target,
        metric: 'typing.forcedLayoutsPerKey',
        value: round(p.forced.component / Math.max(1, p.keys)),
      });
    } else if (p.kind === 'overlay') {
      const opens = [p.open1, p.open2].filter(Boolean);
      const most = (f) => Math.max(...opens.map(f));
      checks.push(
        {
          target,
          metric: 'overlay.closedWindowListeners',
          value: Math.max(
            0,
            p.closed.windowListeners - baseline.windowListeners
          ),
          detail: extraTypes(p.closedWindowTypes, baseline.windowTypes),
        },
        {
          target,
          metric: 'overlay.openForcedLayouts',
          value: most((o) => o.forced.component),
        },
        {
          target,
          metric: 'overlay.openReads',
          value: most((o) => o.reads.component),
        },
        {
          target,
          metric: 'overlay.openCommits',
          value: most((o) => o.commits),
        },
        {
          target,
          metric: 'overlay.growth',
          value: growthOf(p.close1.live, p.close2.live),
        },
        {
          target,
          metric: 'overlay.opened',
          value: opens.every((o) => o.opened) ? 1 : 0,
          detail: opens.every((o) => o.opened)
            ? undefined
            : `no ${p.opened ?? 'overlay'} showed after ${[
                p.open1 && !p.open1.opened && 'the first open',
                p.open2 && !p.open2.opened && 'the second',
              ]
                .filter(Boolean)
                .join(' or ')}`,
        }
      );
      const { error: timeError, ...times } = p.times ?? {};
      if (timeError) {
        checks.push({ target, metric: 'times', value: null, error: timeError });
      }
      for (const [metric, attempts] of Object.entries(times)) {
        const values = attempts.filter((v) => v != null);
        checks.push({
          target,
          metric,
          value: values.length ? Math.min(...values) : null,
          attempts,
        });
      }
    }
  }
  return checks;
}

/**
 * Compares each check with its budget.
 *
 * @param {object[]} checks The checks (`checksOf`).
 * @param {{ counts: Record<string, number | Record<string, number>>,
 *   minimums?: Record<string, number>,
 *   times: Record<string, { warn: number, fail?: number }>,
 *   allowances?: { target: string, metric: string, max: number,
 *     reason: string, intermittent?: boolean }[] }} budgets The budgets file.
 * @returns {object[]} Each check with its `limit`, its `allowance` when one
 *   applied, and its `status`: pass, warn or fail. An allowance that is no
 *   longer needed is marked `stale`, unless it is `intermittent`.
 */
export function judge(checks, budgets) {
  const allowances = new Map(
    (budgets.allowances ?? []).map((a) => [`${a.target}\u0000${a.metric}`, a])
  );
  return checks.map((c) => {
    if (c.metric === 'measured') {
      return { ...c, status: 'fail' };
    }
    if (c.metric === 'times') {
      return { ...c, status: 'warn' };
    }
    const time = budgets.times?.[c.metric];
    if (time) {
      let status = 'pass';
      if (c.value == null) {
        status = 'pass';
      } else if (time.fail != null && c.value > time.fail) {
        status = 'fail';
      } else if (c.value > time.warn) {
        status = 'warn';
      }
      return { ...c, warn: time.warn, fail: time.fail, status };
    }
    const least = budgets.minimums?.[c.metric];
    if (least != null) {
      return {
        ...c,
        min: least,
        status: c.value != null && c.value >= least ? 'pass' : 'fail',
      };
    }
    const budget = budgets.counts?.[c.metric];
    if (budget == null) {
      return { ...c, status: 'fail', error: `no budget for ${c.metric}` };
    }
    const base = typeof budget === 'number' ? budget : budget[c.level];
    const allowance = allowances.get(`${c.target}\u0000${c.metric}`);
    const limit = allowance ? Math.max(base, allowance.max) : base;
    const out = {
      ...c,
      limit,
      status: c.value == null || c.value <= limit ? 'pass' : 'fail',
    };
    if (allowance) {
      out.allowance = allowance.reason;
      if (c.value != null && c.value <= base && !allowance.intermittent) {
        out.stale = true;
      }
    }
    return out;
  });
}

/**
 * Allowances that matched no check: their target or metric was not measured.
 *
 * @param {object[]} checks The checks.
 * @param {object[]} [allowances] The file's allowances.
 * @returns {object[]} The unmatched allowances.
 */
export function unusedAllowances(checks, allowances = []) {
  const seen = new Set(checks.map((c) => `${c.target}\u0000${c.metric}`));
  return allowances.filter((a) => !seen.has(`${a.target}\u0000${a.metric}`));
}

/**
 * Counts results by status.
 *
 * @param {object[]} results Judged checks.
 * @returns {{ pass: number, warn: number, fail: number }} The counts.
 */
export function tally(results) {
  const out = { pass: 0, warn: 0, fail: 0 };
  for (const r of results) {
    out[r.status]++;
  }
  return out;
}

/**
 * Rounds to two decimals.
 *
 * @param {number} n The number.
 * @returns {number} It, rounded.
 */
const round = (n) => Math.round(n * 100) / 100;
