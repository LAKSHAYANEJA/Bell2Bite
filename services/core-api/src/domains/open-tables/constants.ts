import type { CampusZone } from '@bell2bite/contracts';

export const AREA_LABELS: Record<CampusZone, string> = {
  north_quad: 'North Quad',
  south_gate: 'South Gate',
  central_canteen: 'Central Canteen',
  engineering_block: 'Engineering Block',
  hostel_zone: 'Hostel Zone',
  library_plaza: 'Library Plaza',
};

export const AREA_COORDS: Record<CampusZone, { lat: number; lng: number }> = {
  central_canteen: { lat: 28.545, lng: 77.1926 },
  north_quad: { lat: 28.5473, lng: 77.1918 },
  south_gate: { lat: 28.5426, lng: 77.1932 },
  engineering_block: { lat: 28.5462, lng: 77.1955 },
  hostel_zone: { lat: 28.5435, lng: 77.1889 },
  library_plaza: { lat: 28.5457, lng: 77.1904 },
};
