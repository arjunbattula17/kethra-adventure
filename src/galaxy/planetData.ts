import { NAV } from '../content/tuning';

export interface PlanetDefinition {
  id: string;
  name: string;
  tagline: string;
  color: number;
  radius: number;
  orbitRadius: number;
  orbitAngle: number;
  hasRing: boolean;
  mapX: number;
  mapY: number;
}

export const PLANETS: PlanetDefinition[] = [
  {
    id: 'kethra',
    name: 'Kethra',
    tagline: 'A Kindling grove asleep beneath a bioluminescent canopy.',
    color: 0x4f8f6a,
    radius: 5.2,
    orbitRadius: 60,
    orbitAngle: 0.6,
    hasRing: false,
    mapX: 30,
    mapY: 55,
  },
  {
    id: 'vessek',
    name: 'Vessek Anchorage',
    tagline: 'A shattered ring-station civilization clinging to the void.',
    color: 0x8a7bb0,
    radius: 4.2,
    orbitRadius: 95,
    orbitAngle: 2.1,
    hasRing: true,
    mapX: 55,
    mapY: 30,
  },
  {
    id: 'orrun',
    name: "Orrun's Reach",
    tagline: 'A storm-wracked desert world of buried machinery.',
    color: 0xb0703f,
    radius: 6.0,
    orbitRadius: 130,
    orbitAngle: 4.0,
    hasRing: false,
    mapX: 72,
    mapY: 60,
  },
  {
    id: 'isilthe',
    name: 'Isilthe',
    tagline: 'An ocean moon where an ancient signal still sings.',
    color: 0x3f7fb0,
    radius: 4.8,
    orbitRadius: 165,
    orbitAngle: 5.3,
    hasRing: true,
    mapX: 48,
    mapY: 78,
  },
];

/**
 * A trip flown at the solar chart's own figures: whole days at cruise speed from the Wren's orbit
 * (arriving on the last of them), and the cells that many days and the margin need.
 */
export function chartTrip(planetId: string): { days: number; cells: number } {
  const orbit = PLANETS.find((p) => p.id === planetId)?.orbitRadius ?? NAV.SHIP_ORBIT_MKM;
  const days = Math.ceil(Math.abs(orbit - NAV.SHIP_ORBIT_MKM) / NAV.CRUISE_MKM_PER_DAY);
  return { days, cells: Math.ceil((days + NAV.MARGIN_DAYS) / NAV.DAYS_PER_CELL) };
}
