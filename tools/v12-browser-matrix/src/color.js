/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Computed colors read in a browser, as OKLCH, in plain Node. The probes read
// the browser's own computed value (never a canvas readback, which rounds to
// 8 bits and would lose the chroma of a near-gray) and convert it here.
//
// The formula, from the CSS Color 4 reference code and Björn Ottosson's OKLab:
//
//   linear sRGB -> LMS = M1 * rgb;  l' = cbrt(L)  (per channel)
//   OKLab (L, a, b) = M2 * (l', m', s')
//   OKLCH: C = hypot(a, b),  h = atan2(b, a) in degrees, 0 to 360
//
// Display P3 and linear sRGB are brought to linear sRGB first. An `oklch()`
// or `oklab()` value is used as it is. A channel written `none` is a missing
// hue, which the probe reports as such: it is what Chrome 158 serializes for a
// relative color that lost its hue.

const SRGB_FUNCTIONS = new Set(['srgb', 'srgb-linear', 'display-p3']);

/** sRGB transfer function, decoded: 0 to 1 gamma encoded to linear light. */
const decode = (v) =>
  Math.abs(v) <= 0.04045
    ? v / 12.92
    : Math.sign(v) * ((Math.abs(v) + 0.055) / 1.055) ** 2.4;

/** Linear Display P3 to linear sRGB. */
const P3_TO_SRGB = [
  [1.2249401, -0.2249404, 0],
  [-0.0420569, 1.0420571, 0],
  [-0.0196376, -0.0786361, 1.0982735],
];

const mul = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);

/**
 * Linear sRGB to OKLab.
 *
 * @param {number[]} rgb Linear sRGB, 0 to 1 (out of range values allowed).
 * @returns {{ L: number, a: number, b: number }} OKLab.
 */
export function linearSrgbToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** Splits a function's arguments (space or comma separated, `/ alpha` last). */
function args(body) {
  const [main, alpha] = body.split('/');
  const parts = main.replace(/,/g, ' ').trim().split(/\s+/).filter(Boolean);
  // The comma form, rgba(r, g, b, a), carries its alpha as a fourth value.
  const commaAlpha =
    alpha === undefined && main.includes(',') && parts.length === 4;
  const given = commaAlpha ? parts[3] : alpha?.trim();
  return {
    parts,
    alpha: given === undefined ? 1 : (channel(given, 1) ?? 1),
  };
}

/** A channel: a number, a percentage (of `full`), or `none` (null). */
function channel(token, full) {
  if (token === 'none') return null;
  if (token.endsWith('%')) return (parseFloat(token) / 100) * full;
  return parseFloat(token);
}

/**
 * Parses a computed color: `rgb()`/`rgba()`, `color(srgb | srgb-linear |
 * display-p3 ...)`, `oklab()`, `oklch()`, or `transparent`.
 *
 * @param {string} text The computed value.
 * @returns {{ L: number, a: number, b: number, C: number, h: number | null, alpha: number } | null}
 *   OKLab and OKLCH of the color (`h` is null where the hue is missing or the
 *   color has no chroma), or null for a form this does not read.
 */
export function parseColor(text) {
  const value = String(text).trim().toLowerCase();
  if (value === 'transparent') {
    return { L: 0, a: 0, b: 0, C: 0, h: null, alpha: 0 };
  }
  const match = /^([a-z0-9-]+)\((.*)\)$/.exec(value);
  if (!match) return null;
  const [, fn, body] = match;
  const { parts, alpha } = args(body);
  let lab;
  let hueMissing = false;
  if (fn === 'rgb' || fn === 'rgba') {
    const rgb = parts.slice(0, 3).map((p) => channel(p, 255) / 255);
    lab = linearSrgbToOklab(rgb.map(decode));
  } else if (fn === 'color') {
    const space = parts[0];
    if (!SRGB_FUNCTIONS.has(space)) return null;
    const rgb = parts.slice(1, 4).map((p) => channel(p, 1) ?? 0);
    const linear = space === 'srgb-linear' ? rgb : rgb.map(decode);
    lab = linearSrgbToOklab(
      space === 'display-p3' ? mul(P3_TO_SRGB, linear) : linear
    );
  } else if (fn === 'oklab') {
    const [L, a, b] = [
      channel(parts[0], 1),
      channel(parts[1], 0.4),
      channel(parts[2], 0.4),
    ];
    lab = { L: L ?? 0, a: a ?? 0, b: b ?? 0 };
  } else if (fn === 'oklch') {
    const L = channel(parts[0], 1) ?? 0;
    const C = channel(parts[1], 0.4) ?? 0;
    const hue = channel(parts[2], 360);
    hueMissing = hue === null;
    const rad = ((hue ?? 0) * Math.PI) / 180;
    lab = { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
  } else {
    return null;
  }
  const C = Math.hypot(lab.a, lab.b);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return {
    ...lab,
    C,
    h: hueMissing || C < 1e-6 ? null : h,
    hueMissing,
    isRgb: fn === 'rgb' || fn === 'rgba',
    alpha,
  };
}

/** Where a color's hue may be, by family. The cool family is the v12 neutral's, 262 degrees. */
export const COOL_HUE = { min: 255, max: 275 };

/**
 * Near-gray: a visible tint, not a neutral (below the floor) and not an accent (above the ceiling).
 * 8-bit `rgb()`/`rgba()` values suffer quantization noise below ~0.0025 chroma (for example
 * `rgb(200, 201, 201)` reads hue 197 at chroma 0.0011), so `rgbFloor` skips 8-bit neutrals
 * below 0.003 while higher-precision `oklch()`/`oklab()`/`color()` keep the 0.0008 floor.
 */
export const NEAR_GRAY = { floor: 0.0008, rgbFloor: 0.003, ceiling: 0.03 };

/**
 * Judges one computed color on a cool-family surface.
 *
 * A near-gray (chroma from 0.0008 — or 0.003 for 8-bit rgb/rgba — to under 0.03)
 * with alpha must keep the cool hue: 255 to 275 degrees. A hue of about 0
 * (missing, or within 20 degrees of it) is the Chrome 158 relative-color cast,
 * a pink; any other hue is off the family.
 *
 * @param {string} text The computed color.
 * @returns {{ ok: boolean, skipped?: string, measured?: string, kind?: 'pink' | 'off-family', C?: number, h?: number | null }}
 *   The verdict; `skipped` says why a color was not judged.
 */
export function judgeHue(text) {
  const color = parseColor(text);
  if (!color) return { ok: true, skipped: 'unparsed' };
  if (color.alpha < 0.05) return { ok: true, skipped: 'transparent' };
  const floor = color.isRgb ? NEAR_GRAY.rgbFloor : NEAR_GRAY.floor;
  if (color.C < floor) return { ok: true, skipped: 'neutral' };
  if (color.C >= NEAR_GRAY.ceiling) return { ok: true, skipped: 'accent' };
  const hue = color.h ?? 0;
  const shown = `hue ${color.hueMissing ? 'none' : `${hue.toFixed(1)} deg`} chroma ${color.C.toFixed(4)} L ${color.L.toFixed(3)}`;
  if (hue >= COOL_HUE.min && hue <= COOL_HUE.max) {
    return { ok: true, measured: shown, C: color.C, h: hue };
  }
  const distanceFromZero = Math.min(hue, 360 - hue);
  const kind =
    color.hueMissing || distanceFromZero <= 20 ? 'pink' : 'off-family';
  return { ok: false, kind, measured: shown, C: color.C, h: hue };
}
