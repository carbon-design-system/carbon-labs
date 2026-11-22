/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Whose call a call site is: the component's (its source, its story, the
// libraries it uses) or the Storybook preview's (the preview runtime, the
// addons, the a11y checker, the workbench). The built Storybook's scripts
// are minified chunks that mix both, so each frame is looked up in its
// chunk's source map.

import fs from 'node:fs';
import { SourceMap } from 'node:module';
import path from 'node:path';

/** Sources that belong to the Storybook preview, not to a component. */
export const PREVIEW_SOURCES = [
  /node_modules\/@storybook\//,
  /node_modules\/storybook\//,
  /node_modules\/axe-core\//,
  /node_modules\/storybook-addon-accessibility-checker\//,
  /v12-workbench\//,
  /\.storybook\//,
];

/** Scripts the preview serves outside the bundle's chunks. */
export const PREVIEW_SCRIPTS = /^\/(sb-preview|sb-addons|sb-common-assets)\//;

/** How many of a site's first frames are looked at. */
export const OWNER_FRAMES = 4;

/**
 * Splits a frame, `url:line:column` (both counted from 1), into its parts.
 *
 * @param {string} frame The frame.
 * @returns {{ file: string, line: number, column: number } | null} The
 *   script's path on the server and the position, or null.
 */
export function parseFrame(frame) {
  const m = /^(https?:\/\/[^/]+)?(\/[^:?#]*)[^:]*:(\d+):(\d+)$/.exec(frame);
  return m ? { file: m[2], line: Number(m[3]), column: Number(m[4]) } : null;
}

/**
 * Whose a site is, given a way to name each frame's source.
 *
 * @param {string} key The site: frames joined by `\n`; empty for the runner.
 * @param {(frame: string) => string | null} sourceOf A frame's source path,
 *   or the script's own path when it has no map.
 * @returns {'component' | 'preview' | 'runner'} The owner.
 */
export function ownerOf(key, sourceOf) {
  const frames = key.split('\n').filter(Boolean).slice(0, OWNER_FRAMES);
  if (!frames.length) {
    return 'runner';
  }
  for (const frame of frames) {
    const parsed = parseFrame(frame);
    if (parsed && PREVIEW_SCRIPTS.test(parsed.file)) {
      return 'preview';
    }
    const source = sourceOf(frame);
    if (source && PREVIEW_SOURCES.some((re) => re.test(source))) {
      return 'preview';
    }
  }
  return 'component';
}

/**
 * Counts sites by owner.
 *
 * @param {Record<string, number>} sites Counts by site.
 * @param {(key: string) => string} owner A site's owner.
 * @returns {{ component: number, preview: number, runner: number }} The
 *   counts.
 */
export function splitByOwner(sites, owner) {
  const out = { component: 0, preview: 0, runner: 0 };
  for (const [key, n] of Object.entries(sites ?? {})) {
    out[owner(key)] += n;
  }
  return out;
}

/**
 * How many mappings a source map's `mappings` string holds.
 *
 * @param {string} mappings The encoded mappings.
 * @returns {number} The count.
 */
export const mappingCount = (mappings = '') =>
  mappings.split(/[;,]/).filter(Boolean).length;

/**
 * Names frames' sources from the built Storybook's source maps, loading each
 * map once.
 *
 * @param {string} storybook The built Storybook's folder.
 * @returns {{ sourceOf: (frame: string) => string | null,
 *   owner: (key: string) => 'component' | 'preview' | 'runner' }} The
 *   lookups.
 */
export function sourceMaps(storybook) {
  const maps = new Map();
  const owners = new Map();
  const mapOf = (file) => {
    if (!maps.has(file)) {
      let map = null;
      const at = path.join(storybook, `${file}.map`);
      if (at.startsWith(storybook) && fs.existsSync(at)) {
        try {
          const payload = JSON.parse(fs.readFileSync(at, 'utf8'));
          // A map with fewer mappings than sources does not cover its
          // chunk (the minifier dropped them): its frames go unnamed.
          if (mappingCount(payload.mappings) >= payload.sources.length) {
            map = new SourceMap(payload);
          }
        } catch {
          map = null;
        }
      }
      maps.set(file, map);
    }
    return maps.get(file);
  };
  const sourceOf = (frame) => {
    const parsed = parseFrame(frame);
    if (!parsed) {
      return null;
    }
    const map = mapOf(parsed.file);
    if (!map) {
      return parsed.file;
    }
    const entry = map.findEntry(parsed.line - 1, parsed.column - 1);
    return entry?.originalSource && entry.generatedLine === parsed.line - 1
      ? entry.originalSource
      : parsed.file;
  };
  const owner = (key) => {
    if (!owners.has(key)) {
      owners.set(key, ownerOf(key, sourceOf));
    }
    return owners.get(key);
  };
  return { sourceOf, owner };
}
