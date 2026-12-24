/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which declaration of a property wins on a rollover's `::before` for a control
// in a given state, read from the compiled stylesheet: a small cascade over
// compound selectors (specificity, then order). `:active` and `:hover` cannot be
// forced in a DOM, so the state is named here.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../../../../..');

/** What the control is: its classes, and the pseudo-classes and attributes on. */
export interface ControlState {
  classes: string[];
  on?: string[];
}

/** A component's stylesheet, with the shared rollover read from its source. */
export function sheet(file: string): string {
  return compile(file, {
    importers: [
      {
        findFileUrl: (url: string) =>
          url === '@carbon-labs/v12-styles/scss/rollover'
            ? pathToFileURL(
                path.join(packages, 'v12-styles/src/styles/_rollover.scss')
              )
            : null,
      },
    ],
    loadPaths: [path.resolve(packages, '../node_modules')],
    quietDeps: true,
    silenceDeprecations: ['if-function'],
  }).css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** A selector list split at its top-level commas. */
function list(selectors: string): string[] {
  const out = [''];
  let depth = 0;
  for (const c of selectors) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0;
    if (c === ',' && depth === 0) {
      out.push('');
    } else {
      out[out.length - 1] += c;
    }
  }
  return out.map((s) => s.trim());
}

/** A compound selector's simple selectors, `::before` left out; null if it is not compound. */
function parts(selector: string): string[] | null {
  const out: string[] = [];
  let rest = selector.replace(/::before$/, '');
  while (rest) {
    const m = /^(\.[\w-]+|\[[^\]]*\]|:[\w-]+)/.exec(rest);
    if (!m) {
      return null;
    }
    let end = m[0].length;
    if (rest[end] === '(') {
      for (let depth = 0; end < rest.length; end++) {
        depth += rest[end] === '(' ? 1 : rest[end] === ')' ? -1 : 0;
        if (depth === 0) {
          end++;
          break;
        }
      }
    }
    out.push(rest.slice(0, end));
    rest = rest.slice(end);
  }
  return out;
}

const argument = (part: string) =>
  list(part.slice(part.indexOf('(') + 1, -1)).filter(Boolean);

function matches(selector: string, state: ControlState): boolean {
  const simple = parts(selector);
  return (
    !!simple &&
    simple.every((p) => {
      if (p.startsWith(':not(')) {
        return !argument(p).some((s) => matches(s, state));
      }
      if (p.startsWith(':where(') || p.startsWith(':is(')) {
        return argument(p).some((s) => matches(s, state));
      }
      if (p.startsWith('.')) {
        return state.classes.includes(p.slice(1));
      }
      // `[data-x]`, `[aria-disabled=true]`, `:active`: on by its name.
      return (state.on ?? []).includes(p.replace(/["']/g, ''));
    })
  );
}

function specificity(selector: string): number {
  return (parts(selector) ?? []).reduce((sum, p) => {
    if (p.startsWith(':where(')) {
      return sum;
    }
    if (p.startsWith(':not(') || p.startsWith(':is(')) {
      return sum + Math.max(...argument(p).map(specificity));
    }
    return sum + 1;
  }, 0);
}

/** The winning value of `property` on the control's `::before`, or ''. */
export function painted(
  css: string,
  property: string,
  state: ControlState
): string {
  let value = '';
  let won = -1;
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declared = body
      .split(';')
      .map((d) => d.split(/:(.*)/s))
      .find(([name]) => name.trim() === property);
    if (!declared) {
      continue;
    }
    for (const selector of list(head.trim())) {
      const weight = specificity(selector);
      if (
        selector.endsWith('::before') &&
        weight >= won &&
        matches(selector, state)
      ) {
        won = weight;
        value = declared[1]
          .trim()
          .replace(/\s+/g, ' ')
          .replace(/\( /g, '(')
          .replace(/ \)/g, ')');
      }
    }
  }
  return value;
}

/** A press held under the pointer: 1px in, or back to rest where a growth is opted in. */
export const HELD =
  'calc(-1 * var(--rollover-press-inset, 1px) * (1 - var(--rollover-size-exclusive, 1) * sign(var(--rollover-expand, 0px))))';
