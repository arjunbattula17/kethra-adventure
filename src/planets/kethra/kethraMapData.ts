import type { PlanetMapConfig } from '../PlanetMapData';

/**
 * Kethra on the Wren's chart: the five clearings and the roads between them, squared off, and what
 * stands in each. The chart draws rectangles, so the valley's curves are drawn as their nearest
 * straight stretches; the places and their positions are land.ts's and kindling.ts's. Update them
 * together.
 */
export const KETHRA_MAP: PlanetMapConfig = {
  planetId: 'kethra',
  name: 'Kethra',
  tagline: 'A grove kept by machines, under a canopy that makes its own light',
  accentColor: '#5cd1b0',
  bounds: { minX: -62, maxX: 60, minZ: -70, maxZ: 58 },
  pois: [
    { id: 'landing_pad', label: 'Landing Site', kind: 'landing', x: 3.4, z: 47 },
    { id: 'pip', label: 'Pip', kind: 'npc', x: -2.3, z: 38.4 },
    { id: 'moss', label: 'Moss', kind: 'npc', x: -42.8, z: -8.4 },
    { id: 'tally', label: 'Tally', kind: 'npc', x: 39.2, z: -3.8 },
    { id: 'vesper', label: 'Vesper', kind: 'npc', x: -4.3, z: -45.2 },
    { id: 'roots', label: 'Light Roots', kind: 'objective', x: -47.6, z: -2.6 },
    { id: 'sluice', label: 'Sluice Gates', kind: 'objective', x: 43.4, z: 2.9 },
    { id: 'cistern_heart', label: 'The Cistern Heart', kind: 'objective', x: 0, z: -55.5 },
    { id: 'stone_water', label: 'Standing Stone — the Water', kind: 'lore', x: 4.6, z: 29.4, discoveredFlag: 'kethra_fragment_1_read' },
    { id: 'stone_light', label: 'Standing Stone — the Light', kind: 'lore', x: -42.2, z: 4.6, discoveredFlag: 'kethra_fragment_2_read' },
    { id: 'stone_breath', label: 'Standing Stone — the Breath', kind: 'lore', x: 5.4, z: -7.2, discoveredFlag: 'kethra_fragment_3_read' },
    { id: 'kindling_carving', label: 'Last Kindling Carving', kind: 'lore', x: 7.6, z: -50.6, discoveredFlag: 'kethra_kindling_record' },
    { id: 'cache', label: 'The Traders’ Box', kind: 'lore', x: 24, z: 33.5, discoveredFlag: 'kethra_found_cache' },
    { id: 'sleeper', label: 'The Fifth Tender', kind: 'lore', x: -26.6, z: 25.4, discoveredFlag: 'kethra_found_sleeper' },
  ],
  terrain: [
    { x: 0, z: 46, w: 16, d: 16, elevation: 0.4, kind: 'terrace', labelKey: 'map.kethra.region.landing' },
    { x: 0, z: 6, w: 19, d: 19, elevation: 0.5, kind: 'terrace', labelKey: 'map.kethra.region.crossing' },
    { x: -44, z: -4, w: 22, d: 22, elevation: 0, kind: 'terrace', labelKey: 'map.kethra.region.hollow' },
    { x: 43, z: -2, w: 19, d: 19, elevation: 1.4, kind: 'terrace', labelKey: 'map.kethra.region.sluice' },
    { x: 0, z: -52, w: 26, d: 26, elevation: 7.2, kind: 'terrace', labelKey: 'map.kethra.region.heart' },
    // The roads: south to the landing, west and east to the work, and the stair north to the Heart.
    { x: 0, z: 26.5, w: 4.2, d: 23, elevation: 0.4, kind: 'ramp' },
    { x: -21.5, z: 3.5, w: 24, d: 4.2, elevation: 0.2, kind: 'ramp' },
    { x: 21.5, z: 4, w: 24, d: 4.2, elevation: 0.9, kind: 'ramp' },
    { x: 0, z: -21, w: 5.2, d: 36, elevation: 3.8, kind: 'ramp' },
    // The trails to the two finds off the roads.
    { x: 13.5, z: 36.5, w: 19, d: 1.9, elevation: 0.8, kind: 'ramp' },
    { x: -24, z: 16, w: 1.9, d: 15, elevation: 0, kind: 'ramp' },
  ],
};
