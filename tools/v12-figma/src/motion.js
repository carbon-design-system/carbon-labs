/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The motion snapshot: what a generated motion annotation would say. The
// seam's exports and each token's status, from the motion contract; each
// token's value at 1x, from carbon-motion's registry at the version the lane
// installs; and per row, its motion items (with the registry tokens each
// owns, as the workbench's Motion panel finds them), reduced behavior and
// states from `parameters.v12`, and the seam names it imports.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SOURCES } from './config.js';
import { storiesFacts, storyFilesOf } from './components.js';
import { readManifest, validateFigmaBlocks } from './manifest.js';
import { ModuleReader, workspacePackages } from './stories.js';
import { motionCustomProperties, versionOf } from './tokens.js';

/**
 * What the motion contract states: the carbon-motion version, each token's
 * status, and the seam's exports.
 *
 * @param {string} text The contract's Markdown.
 * @returns {{ version: string | null, statuses: Record<string, string>, exports: { name: string, kind: string, from: string, entry: string | null }[] }} The facts.
 */
export function readContract(text) {
  const flat = text.replace(/\s+/g, ' ');
  const version =
    /`@carbon-labs\/motion-react` \(([^)]+)\)/.exec(flat)?.[1] ?? null;
  const statuses = {};
  for (const m of text.matchAll(
    /^- `(\w+)` \(\d+\):([\s\S]*?)(?=^- `|^\s*$|^#)/gm
  )) {
    for (const name of m[2].matchAll(/`([^`]+)`/g)) {
      statuses[name[1]] = m[1];
    }
  }
  const exports = [];
  const section = text.split(/^## The exports\s*$/m)[1] ?? '';
  for (const line of section.split('\n')) {
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    if (cells.length < 3 || /^-+$/.test(cells[0]) || cells[0] === 'Export') {
      continue;
    }
    const named = /^`([^`]+)`(?: \(`([^`]+)`\))?$/.exec(cells[0]);
    const all = /^\(every export\)(?: \(`([^`]+)`\))?$/.exec(cells[0]);
    exports.push({
      name: named ? named[1] : '*',
      kind: cells[1],
      from: cells[2].replace(/`/g, ''),
      entry: (named ? named[2] : all?.[1]) ?? null,
    });
  }
  return { version, statuses, exports };
}

/**
 * Items that name an interaction state, not a token family. A story names its
 * items in its own words, and a state word can start the name of an unrelated
 * family (`hover` starts `pattern-hover-intent-*`, the tooltip's delays), so
 * these never take tokens by name. They take them from the seam exports the
 * row imports (`STATE_FAMILIES`).
 */
export const STATE_ITEMS = new Set(['hover', 'press']);

/**
 * Items whose name is also a plain word. `snap` is the surface snap in a
 * popover and the value snap in a slider; `selection` is the selection
 * engine's and a tile's checked state. Such an item owns the registry family
 * only when its row's own seam imports an export of that family, matched by
 * the export's name. A row that reaches the family through another component
 * therefore shows no tokens here unless `GATE_VIA_CHILD` lists it.
 */
export const FAMILY_GATES = {
  snap: /^(snap|Snap|SNAP|useSnap)/,
  selection:
    /^(selection|Selection|SELECTION|useSelection|attachSelection|resolveSelection|setSelection)/,
};

/**
 * Rows that run a gated family through a component they render, not an
 * export they import (read from the source): the card's overflow menu and
 * the toggletip's popover both run the surface snap.
 */
export const GATE_VIA_CHILD = {
  card: ['snap'],
  toggletip: ['snap'],
};

/** Rows the gates leave as they were, until their owner's work is in. */
export const GATE_SKIP = new Set(['chat']);

/**
 * Whether a gated item may own its family for this row.
 *
 * @param {string} item The item.
 * @param {string} rowId The row's id.
 * @param {string[]} seam The row's seam exports.
 * @returns {boolean} True when the item is not gated, the row is skipped, or its seam imports an export of the family.
 */
export function gateAllows(item, rowId, seam) {
  const gate = FAMILY_GATES[item];
  return (
    !gate ||
    GATE_SKIP.has(rowId) ||
    (GATE_VIA_CHILD[rowId] ?? []).includes(item) ||
    seam.some((e) => gate.test(e))
  );
}

/**
 * What a seam export drives when an item names one of its states: the
 * registry family it reads and, for the timed items, the legs of the state's
 * change as the shared rollover stylesheet states them.
 */
export const STATE_FAMILIES = [
  {
    via: 'attachRollover',
    states: ['hover', 'press'],
    family: 'pattern-rollover-',
    /** Only `hover` has an in leg and an out leg. */
    timed: ['hover'],
  },
];

const HOVER_LEG =
  /--cds-motion-rollover-hover\s+var\(--cds-motion-duration-([\w-]+)\)\s+var\(--cds-motion-easing-([\w-]+)\)/;

/**
 * The rollover's hover legs as the shared stylesheet states them: the in leg
 * in `_rollover-hover-in`, the out leg in the rule marked "The OUT leg". The
 * stylesheet is the source: the hover's fade is a CSS transition, and no
 * primitive constant drives it (the primitive's `ROLLOVER_TIMING` is the
 * press release's and the selected state's).
 *
 * @param {string} text The stylesheet.
 * @returns {{ in: { duration: string, easing: string }, out: { duration: string, easing: string } }} The step names.
 */
export function readHoverLegs(text) {
  /**
   * Read one leg's duration and easing steps after an anchor.
   * @param {string} after The anchor to read after.
   * @param {string} label What the leg is, for the error message.
   * @returns {{ duration: string, easing: string }} The step names.
   */
  const leg = (after, label) => {
    // Only the first `transition:` statement after the anchor counts, so a
    // reworked rule fails here and never reads the next rule's legs.
    const at = text.indexOf(after);
    const from = at < 0 ? -1 : text.indexOf('transition:', at);
    const end = from < 0 ? -1 : text.indexOf(';', from);
    const m = end < 0 ? null : HOVER_LEG.exec(text.slice(from, end));
    if (!m) {
      throw new Error(
        `${SOURCES.rolloverStyles}: no ${label} leg of the hover found after "${after}"`
      );
    }
    return { duration: m[1], easing: m[2] };
  };
  return {
    in: leg('@mixin _rollover-hover-in', 'in'),
    out: leg('The OUT leg', 'out'),
  };
}

/**
 * The registry tokens a motion item owns by its name: the token of that name,
 * its `pattern-<item>` parameters and its own family. A name matches whole
 * words only (`roll` does not own `pattern-rollover-*`), and a state item
 * owns nothing by name (see `STATE_ITEMS`).
 *
 * @param {string} item The item.
 * @param {string[]} tokenNames The registry's names.
 * @returns {string[]} The names, sorted.
 */
export function tokensOfItem(item, tokenNames) {
  if (STATE_ITEMS.has(item)) {
    return [];
  }
  return tokenNames
    .filter(
      (n) =>
        n === item ||
        n === `pattern-${item}` ||
        n.startsWith(`pattern-${item}-`) ||
        n.startsWith(`${item}-`)
    )
    .sort();
}

/**
 * What a state item owns through the seam: the registry tokens of the family
 * its row's seam exports drive and, for the timed items, the duration and
 * easing of each leg of the state's change (registry tokens, with values).
 *
 * @param {string} item The item.
 * @param {string[]} seam The row's seam exports.
 * @param {string[]} tokenNames The registry's names.
 * @param {Record<string, { value?: unknown }>} registry The registry's tokens by name.
 * @param {ReturnType<typeof readHoverLegs>} legs The stylesheet's hover legs.
 * @returns {{ tokens: string[], timing: object | null }} The tokens and timing.
 */
export function tokensOfStateItem(item, seam, tokenNames, registry, legs) {
  const tokens = new Set();
  let timing = null;
  for (const f of STATE_FAMILIES) {
    if (!f.states.includes(item) || !seam.includes(f.via)) {
      continue;
    }
    for (const n of tokenNames) {
      if (n.startsWith(f.family)) {
        tokens.add(n);
      }
    }
    if (f.timed.includes(item)) {
      /**
       * Resolve one leg's steps to registry tokens and add them to the item.
       * @param {object} step The leg's step names.
       * @param {string} step.duration The duration step.
       * @param {string} step.easing The easing step.
       * @returns {{ token: string, ms: number, easing: { token: string, bezier: number[] } }} The leg's timing.
       */
      const leg = ({ duration, easing }) => {
        const d = `duration-${duration}`;
        const e = `easing-${easing}`;
        const ms = registry[d]?.value;
        const bezier = registry[e]?.value;
        if (typeof ms !== 'number' || !Array.isArray(bezier)) {
          throw new Error(
            `${SOURCES.rolloverStyles} names ${duration} and ${easing}, which the registry does not have as ${d} and ${e}`
          );
        }
        tokens.add(d);
        tokens.add(e);
        return { token: d, ms, easing: { token: e, bezier } };
      };
      timing = { in: leg(legs.in), out: leg(legs.out) };
    }
  }
  return { tokens: [...tokens].sort(), timing };
}

/**
 * The rows whose `glide` item is the selection's travel on the engine's
 * default timing table, read in source: no `timing` override, the body on
 * standard-productive. Other selection rows (Tabs sets its own timing; lists,
 * the side nav and the slider were not read) are added as each is read.
 */
export const GLIDE_ROWS = new Set(['toggle', 'content-switcher']);

/**
 * The glide's timing: its duration is chosen by the travel's distance from
 * `pattern-selection-timing` (each step a registry duration), its body eases
 * on standard-productive (the engine's own constant, `selection.js`) and its
 * leading edge on `pattern-selection-lead-curve`. A prototype reaction holds
 * one duration, so a design reads the step for its own travel.
 *
 * @param {Record<string, { value?: unknown }>} registry The registry's tokens by name.
 * @returns {{ tokens: string[], timing: object }} The tokens and timing.
 */
export function glideOf(registry) {
  const table = registry['pattern-selection-timing']?.value;
  const lead = registry['pattern-selection-lead-curve']?.value;
  const body = registry['easing-standard-productive']?.value;
  if (!Array.isArray(table) || !Array.isArray(lead) || !Array.isArray(body)) {
    throw new Error(
      'the registry lacks pattern-selection-timing, pattern-selection-lead-curve or easing-standard-productive'
    );
  }
  const tokens = new Set([
    'pattern-selection-timing',
    'pattern-selection-lead-curve',
    'easing-standard-productive',
  ]);
  const steps = table.map((row) => {
    const token = `duration-${row.token}`;
    const ms = registry[token]?.value;
    if (typeof ms !== 'number') {
      throw new Error(
        `pattern-selection-timing names ${row.token}, which is not a registry duration`
      );
    }
    tokens.add(token);
    return { under: row.under ?? null, token, ms };
  });
  return {
    tokens: [...tokens].sort(),
    timing: {
      by: 'travel',
      steps,
      easing: { token: 'easing-standard-productive', bezier: body },
      leadCurve: { token: 'pattern-selection-lead-curve', bezier: lead },
    },
  };
}

/**
 * The motion snapshot.
 *
 * @param {string} root The repository's root.
 * @returns {Promise<{ snapshot: object, errors: string[] }>} The snapshot and what disagrees.
 */
export async function buildMotion(root) {
  const contract = readContract(
    fs.readFileSync(path.join(root, SOURCES.contract), 'utf8')
  );
  const { tokens } = await import(
    pathToFileURL(path.join(root, SOURCES.motionTokens)).href
  );
  const version = versionOf(root, SOURCES.motionPackage);
  const errors = [];
  if (contract.version !== version) {
    errors.push(
      `${SOURCES.contract} names carbon-motion ${contract.version}, the lane installs ${version}: run yarn v12:contract`
    );
  }
  const registry = Object.values(tokens)
    .filter((t) => t.visibility !== 'internal')
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  for (const t of registry) {
    if (contract.statuses[t.name] !== t.status) {
      errors.push(
        `${SOURCES.contract} gives ${t.name} the status ${contract.statuses[t.name] ?? 'none'}, the registry ${t.status}: run yarn v12:contract`
      );
    }
  }
  const tokenNames = registry.map((t) => t.name);
  const byName = Object.fromEntries(registry.map((t) => [t.name, t]));
  const legs = readHoverLegs(
    fs.readFileSync(path.join(root, SOURCES.rolloverStyles), 'utf8')
  );
  const declared = motionCustomProperties(root);
  const rows = readManifest(root);
  const { blocks } = validateFigmaBlocks(rows);
  const reader = new ModuleReader(
    root,
    workspacePackages(root, SOURCES.components)
  );
  const items = [];
  for (const row of [...rows].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const block = blocks.get(row.id);
    if (!block || row.kind === 'styles' || !row.path) {
      continue;
    }
    const facts = storiesFacts(reader, storyFilesOf(root, row.path).stories);
    const v12 = facts.v12 ?? {};
    const motion = Array.isArray(v12.motion)
      ? v12.motion.filter((m) => typeof m === 'string')
      : [];
    const reduced =
      v12.reduced && typeof v12.reduced === 'object' ? v12.reduced : {};
    if (!motion.length && !(row.motion ?? []).length) {
      continue;
    }
    items.push({
      key: block.key,
      id: row.id,
      title: facts.titles[0] ?? null,
      declared: Boolean(facts.v12),
      items: motion.map((item) => {
        const seam = row.motion ?? [];
        let own;
        if (STATE_ITEMS.has(item)) {
          own = tokensOfStateItem(item, seam, tokenNames, byName, legs);
        } else if (item === 'glide' && GLIDE_ROWS.has(row.id)) {
          if (!seam.includes('SelectionMoveInfo')) {
            throw new Error(
              `${row.id} is read as the selection engine's glide but its seam no longer imports SelectionMoveInfo`
            );
          }
          own = glideOf(byName);
        } else {
          own = {
            tokens: gateAllows(item, row.id, seam)
              ? tokensOfItem(item, tokenNames)
              : [],
            timing: null,
          };
        }
        return {
          item,
          reduced: typeof reduced[item] === 'string' ? reduced[item] : null,
          tokens: own.tokens,
          ...(own.timing ? { timing: own.timing } : {}),
        };
      }),
      states: Array.isArray(v12.states)
        ? v12.states.filter((s) => typeof s === 'string')
        : [],
      seam: [...(row.motion ?? [])].sort(),
    });
  }
  const snapshot = {
    schema: 'v12-figma/motion@1',
    side: 'code',
    source: { carbonMotion: version, contract: SOURCES.contract },
    levels: ['full', 'reduced', 'none'],
    tokens: registry.map((t) => ({
      name: t.name,
      css: declared.has(`--cds-motion-${t.name}`)
        ? `--cds-motion-${t.name}`
        : null,
      type: t.type,
      status: t.status,
      value: t.value ?? null,
    })),
    seam: contract.exports,
    items,
  };
  return { snapshot, errors };
}
