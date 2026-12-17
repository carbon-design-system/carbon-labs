/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which browser build each engine runs. Playwright asks for the build its own
// version pins (`chromium-1223`, say); when that folder is absent and a newer or
// older build of the same engine sits in the same cache, that one runs instead,
// so a machine with one set of browsers installed needs no second download.
// Nothing here installs anything.

import fs from 'node:fs';
import path from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';

const ENGINES = { chromium, firefox, webkit };

/**
 * The executable to launch for an engine, or null when the machine has none.
 *
 * @param {'chromium' | 'firefox' | 'webkit'} name The engine.
 * @returns {{ executablePath?: string } | null} Launch options: empty when
 *   Playwright's own pinned build is there, an `executablePath` for the
 *   closest build in the cache, or null when there is no build of the engine.
 */
export function launchOptionsFor(name) {
  let expected;
  try {
    expected = ENGINES[name].executablePath();
  } catch {
    return null;
  }
  if (expected && fs.existsSync(expected)) return {};
  // .../ms-playwright/chromium-1223/chrome-mac-arm64/... -> try the other revisions.
  const match = /^(.*[\\/])((?:chromium|firefox|webkit)-)(\d+)([\\/].*)$/.exec(
    expected ?? ''
  );
  if (!match) return null;
  const [, root, prefix, , rest] = match;
  if (!fs.existsSync(root)) return null;
  const revisions = fs
    .readdirSync(root)
    .filter((d) => d.startsWith(prefix) && /^\d+$/.test(d.slice(prefix.length)))
    .map((d) => Number(d.slice(prefix.length)))
    .sort((a, b) => b - a);
  for (const revision of revisions) {
    const candidate = path.join(root, `${prefix}${revision}`) + rest;
    if (fs.existsSync(candidate)) return { executablePath: candidate };
  }
  return null;
}
