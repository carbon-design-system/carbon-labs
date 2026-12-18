/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Line weight: icons at the pictogram weight. Each frame of the hover is
 * rasterized at both weights: the thin line has about the pictogram's share
 * of the icon line's ink, and lies inside the icon line at every frame, so
 * the motion is the same at both weights.
 */
import { describe, expect, it } from 'vitest';
import {
  ICON_WEIGHT,
  PICTOGRAM_WEIGHT,
  weighted,
} from '@carbon-labs/motion-icons-core/engine';
import { FolderSpec } from '@carbon-labs/motion-icons-core/icons/toggle/deviceToggles';
import { CloudUploadSpec } from '@carbon-labs/motion-icons-core/icons/operations/transfer';
import { SettingsSpec } from '@carbon-labs/motion-icons-core/icons/controls/Settings';
import { RocketSpec } from '@carbon-labs/motion-icons-core/icons/assorted/objectsA';
import { AnalyticsSpec } from '@carbon-labs/motion-icons-core/icons/data/lines';
import type { Shapes } from '../../utils/frameIcon';
import { raster, setWindow } from './statusMetrics';

const SPECS = {
  Folder: FolderSpec,
  CloudUpload: CloudUploadSpec,
  Settings: SettingsSpec,
  Rocket: RocketSpec,
  Analytics: AnalyticsSpec,
};
const FRAMES = [0, 0.2, 0.4, 0.6, 0.8, 1];

const count = (ink: Uint8Array) => ink.reduce((n, v) => n + (v ? 1 : 0), 0);
/** The share of `thin`'s ink that `thick` covers. */
function covered(thin: Uint8Array, thick: Uint8Array): number {
  let inside = 0;
  let all = 0;
  thin.forEach((v, i) => {
    if (v) {
      all++;
      inside += thick[i] ? 1 : 0;
    }
  });
  return all ? inside / all : 1;
}

describe.each(Object.entries(SPECS))(
  '%s at the pictogram weight',
  (_, spec) => {
    setWindow(-3, -3, 38);
    const at = (w: number, h: number) =>
      raster(weighted(spec, w).geo({ h }) as Shapes);

    it.each(FRAMES)('draws a thinner line, frame %s', (h) => {
      const ratio = count(at(PICTOGRAM_WEIGHT, h)) / count(at(ICON_WEIGHT, h));
      // The pictogram line is 0.36 of the icon line; ends, joins and filled
      // detail move the share a little either way.
      expect(ratio).toBeGreaterThan(0.25);
      expect(ratio).toBeLessThan(0.55);
    });

    it.each(FRAMES)('moves as the icon does, frame %s', (h) => {
      expect(
        covered(at(PICTOGRAM_WEIGHT, h), at(ICON_WEIGHT, h))
      ).toBeGreaterThan(0.97);
    });
  }
);
