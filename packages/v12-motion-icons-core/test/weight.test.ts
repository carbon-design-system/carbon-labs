/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Line weight (engine/weight.ts): the names, and a spec drawing at a weight.
 * At the icon weight every icon is the same object, so its drawing is
 * unchanged; at another, its geometry is thinned (engine/thin).
 */
import { describe, expect, it } from 'vitest';
import {
  ICON_WEIGHT,
  PICTOGRAM_WEIGHT,
  weighted,
  weightUnits,
} from '../src/engine/weight';
import { thinShapes } from '../src/engine/thin';
import { FolderSpec } from '../src/icons/toggle/deviceToggles';
import { CloudUploadSpec } from '../src/icons/operations/transfer';
import { SettingsSpec } from '../src/icons/controls/Settings';
import { RocketSpec } from '../src/icons/assorted/objectsA';
import { AnalyticsSpec } from '../src/icons/data/lines';
import { FolderSpec as FolderStatusSpec } from '../src/icons/statusIcons';

const SPECS = {
  Folder: FolderSpec,
  CloudUpload: CloudUploadSpec,
  Settings: SettingsSpec,
  Rocket: RocketSpec,
  Analytics: AnalyticsSpec,
};

describe('weightUnits', () => {
  it('names the icon and pictogram weights', () => {
    expect(weightUnits('icon')).toBe(2);
    expect(weightUnits('pictogram')).toBe(0.72);
    expect(weightUnits(undefined)).toBe(ICON_WEIGHT);
  });
  it('takes a positive number in grid units, and nothing else', () => {
    expect(weightUnits(1)).toBe(1);
    expect(weightUnits(0)).toBe(ICON_WEIGHT);
    expect(weightUnits(-1)).toBe(ICON_WEIGHT);
    expect(weightUnits(Number.NaN)).toBe(ICON_WEIGHT);
  });
});

describe('weighted', () => {
  it('is the spec itself at the icon weight', () => {
    for (const spec of Object.values(SPECS)) {
      expect(weighted(spec, ICON_WEIGHT)).toBe(spec);
    }
  });
  it('is one object per spec and weight', () => {
    const a = weighted(FolderSpec, PICTOGRAM_WEIGHT);
    expect(weighted(FolderSpec, PICTOGRAM_WEIGHT)).toBe(a);
    expect(weighted(FolderSpec, 1)).not.toBe(a);
    expect(a).not.toBe(FolderSpec);
  });
  it('drops the Carbon art, so the still drawing is the rest geometry', () => {
    const a = weighted(AnalyticsSpec, PICTOGRAM_WEIGHT);
    expect(AnalyticsSpec.static).toBeDefined();
    expect(a.static).toBeUndefined();
  });
  it('draws its geometry with every line thinned to the weight', () => {
    for (const spec of Object.values(SPECS)) {
      const a = weighted(spec, PICTOGRAM_WEIGHT);
      expect(a.geo({ h: 0.5 })).toEqual(
        thinShapes(spec.geo({ h: 0.5 }), (ICON_WEIGHT - PICTOGRAM_WEIGHT) / 2)
      );
    }
  });
  it("carries a status icon's plain icon with it", () => {
    const a = weighted(FolderStatusSpec, PICTOGRAM_WEIGHT) as unknown as {
      base: object;
    };
    const base = (FolderStatusSpec as unknown as { base: object }).base;
    expect(a.base).toBe(weighted(base, PICTOGRAM_WEIGHT));
  });
});

describe('the icon weight is unchanged', () => {
  it.each(Object.entries(SPECS))(
    '%s draws the same at weight 2 as by default',
    (_, spec) => {
      for (const h of [0, 0.3, 0.6, 1]) {
        expect(weighted(spec, ICON_WEIGHT).geo({ h })).toEqual(spec.geo({ h }));
      }
    }
  );
});
