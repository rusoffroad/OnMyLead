import { describe, expect, it } from 'vitest';
import { carTrails } from '../car-layers';
import { defaultFeatures, MAP_FEATURE_IDS, osmFeatureLayers, type FeatureChoices } from '../map-features';

// CarPlay is frozen: the 5.0 map look (solid amber trails, pale roads) stays on the phone's maps,
// and the car map keeps the look it had before (checked byte for byte against main when built).
const allOn = Object.fromEntries(MAP_FEATURE_IDS.map((id) => [id, true])) as FeatureChoices;
const json = (f: FeatureChoices) => decodeURIComponent(JSON.stringify(carTrails(f)));

describe('the CarPlay map keeps its pre-5.0 look', () => {
  it('draws agency trails as amber dashes and dirt roads white', () => {
    for (const f of [defaultFeatures(), allOn]) {
      const s = json(f);
      expect(s).not.toContain('[255,176,32,255]');
      expect(s).not.toContain('[232,217,188,255]');
      expect(s).toContain('"style":"esriSLSDash","color":[255,196,61,255],"width":2.6');
      expect(s).toContain('[246,248,251,255]');
    }
  });

  it('draws OpenStreetMap roads blue and tracks dashed', () => {
    const car = Object.fromEntries(osmFeatureLayers({ car: true }).map((l) => [l.id, l.paint]));
    expect(car['oml-osm-highway']['line-color']).toBe('#3B8CFF');
    expect(car['oml-osm-road']['line-color']).toBe('#8FC3FF');
    expect(car['oml-osm-open']['line-color']).toBe('#FFC43D');
    expect(car['oml-osm-open']['line-dasharray']).toBeDefined();
    const phone = Object.fromEntries(osmFeatureLayers().map((l) => [l.id, l.paint]));
    expect(phone['oml-osm-open']['line-color']).toBe('#FFB020');
    expect(phone['oml-osm-open']['line-dasharray']).toBeUndefined();
  });
});
