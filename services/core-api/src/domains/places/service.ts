import {
  CreateCampusSpotRequestSchema,
  ResolveCollegeRequestSchema,
  type CampusSpot,
  type CollegeSummary,
  type PlaceSearchCandidate,
} from '@bell2bite/contracts';
import { haversineDistanceKm } from '@bell2bite/domain';
import type { AppConfig } from '../../config.js';
import type { DbHandle } from '../../db.js';
import { forbiddenError, notFoundError, validationError } from '../../errors.js';
import { liveSyncBus } from '../notifications/bus.js';
import { notifyCollegeUsers } from '../notifications/service.js';

interface CollegeRow {
  id: string;
  name: string;
  short_name: string | null;
  place_label: string;
  osm_place_id: string | null;
  city_or_village: string | null;
  district: string | null;
  state: string | null;
  pincode: string | null;
  country: string;
  lat: number;
  lng: number;
  admin_user_id: string | null;
  admin_verified: boolean;
  spots_count?: number;
  venues_count?: number;
}

interface SpotRow {
  id: string;
  college_id: string;
  name: string;
  category: CampusSpot['category'];
  map_lat: number;
  map_lng: number;
  description: string | null;
  is_official: boolean;
  created_at: Date;
}

function mapSpot(r: SpotRow): CampusSpot {
  return {
    id: r.id,
    college_id: r.college_id,
    name: r.name,
    category: r.category,
    map_lat: r.map_lat,
    map_lng: r.map_lng,
    description: r.description,
    is_official: r.is_official,
    created_at: r.created_at.toISOString(),
  };
}

function mapCollege(r: CollegeRow, spots?: CampusSpot[]): CollegeSummary {
  return {
    id: r.id,
    name: r.name,
    short_name: r.short_name,
    place_label: r.place_label,
    osm_place_id: r.osm_place_id,
    city_or_village: r.city_or_village,
    district: r.district,
    state: r.state,
    pincode: r.pincode,
    country: r.country,
    lat: r.lat,
    lng: r.lng,
    admin_user_id: r.admin_user_id,
    admin_verified: r.admin_verified,
    spots_count: r.spots_count,
    venues_count: r.venues_count,
    ...(spots ? { spots } : {}),
  };
}

async function queryElasticsearchPlaces(
  config: AppConfig,
  q: string
): Promise<PlaceSearchCandidate[]> {
  const baseUrl = config.ELASTICSEARCH_URL.trim().replace(/\/+$/, '');
  if (!baseUrl) return [];
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.ELASTICSEARCH_API_KEY.trim()) {
      headers.Authorization = `ApiKey ${config.ELASTICSEARCH_API_KEY.trim()}`;
    }
    const res = await fetch(`${baseUrl}/${encodeURIComponent(config.ELASTICSEARCH_INDEX)}/_search`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        size: 6,
        query: {
          multi_match: {
            query: q,
            fields: ['name^3', 'city_or_village^2', 'district', 'state', 'place_label'],
            fuzziness: 'AUTO',
          },
        },
      }),
      signal: AbortSignal.timeout(1800),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { hits?: { hits?: Array<{ _source?: Record<string, unknown> }> } };
    const hits = data.hits?.hits ?? [];
    const out: PlaceSearchCandidate[] = [];
    for (const h of hits) {
      const s = h._source;
      if (!s || typeof s.name !== 'string' || typeof s.lat !== 'number' || typeof s.lng !== 'number') {
        continue;
      }
      out.push({
        source: 'elasticsearch',
        college_id: typeof s.college_id === 'string' ? s.college_id : null,
        osm_place_id: typeof s.osm_place_id === 'string' ? s.osm_place_id : null,
        name: s.name,
        place_label: typeof s.place_label === 'string' ? s.place_label : s.name,
        city_or_village: typeof s.city_or_village === 'string' ? s.city_or_village : null,
        district: typeof s.district === 'string' ? s.district : null,
        state: typeof s.state === 'string' ? s.state : null,
        pincode: typeof s.pincode === 'string' ? s.pincode : null,
        country: typeof s.country === 'string' ? s.country : 'India',
        lat: s.lat,
        lng: s.lng,
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function indexCollegeToElasticsearch(
  config: AppConfig,
  college: CollegeSummary
): Promise<void> {
  const baseUrl = config.ELASTICSEARCH_URL.trim().replace(/\/+$/, '');
  if (!baseUrl) return;
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.ELASTICSEARCH_API_KEY.trim()) {
      headers.Authorization = `ApiKey ${config.ELASTICSEARCH_API_KEY.trim()}`;
    }
    await fetch(
      `${baseUrl}/${encodeURIComponent(config.ELASTICSEARCH_INDEX)}/_doc/${encodeURIComponent(college.id)}`,
      {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          college_id: college.id,
          osm_place_id: college.osm_place_id,
          name: college.name,
          place_label: college.place_label,
          city_or_village: college.city_or_village,
          district: college.district,
          state: college.state,
          pincode: college.pincode,
          country: college.country,
          lat: college.lat,
          lng: college.lng,
        }),
        signal: AbortSignal.timeout(1500),
      }
    );
  } catch {
    // non-fatal ES sync
  }
}

async function queryPhotonPlaces(
  config: AppConfig,
  q: string,
  lat?: number,
  lng?: number
): Promise<PlaceSearchCandidate[]> {
  const base = config.PHOTON_BASE_URL.trim().replace(/\/+$/, '');
  if (!base) return [];
  try {
    const url = new URL(`${base}/api`);
    url.searchParams.set('q', q);
    url.searchParams.set('limit', '8');
    url.searchParams.set('lang', 'en');
    if (typeof lat === 'number' && typeof lng === 'number') {
      url.searchParams.set('lat', String(lat));
      url.searchParams.set('lon', String(lng));
    }
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'Bell2Bite/1.0 (campus-dining)' },
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    const features = json.features ?? [];
    const out: PlaceSearchCandidate[] = [];
    for (const f of features) {
      const coords = f.geometry?.coordinates;
      const p = f.properties ?? {};
      if (!coords || coords.length < 2) continue;
      const [lonVal, latVal] = coords;
      const osmId = p.osm_id ? `${String(p.osm_type ?? 'N')}:${String(p.osm_id)}` : null;
      const village =
        (typeof p.village === 'string' && p.village) ||
        (typeof p.locality === 'string' && p.locality) ||
        (typeof p.city === 'string' && p.city) ||
        (typeof p.town === 'string' && p.town) ||
        null;
      const district = typeof p.county === 'string' ? p.county : typeof p.district === 'string' ? p.district : null;
      const state = typeof p.state === 'string' ? p.state : null;
      const country = typeof p.country === 'string' ? p.country : 'India';
      const primaryName =
        (typeof p.name === 'string' && p.name.trim()) ||
        village ||
        district ||
        q;
      const parts = [primaryName, village && village !== primaryName ? village : null, district, state]
        .filter(Boolean)
        .join(', ');
      out.push({
        source: 'photon_osm',
        college_id: null,
        osm_place_id: osmId,
        name: primaryName,
        place_label: parts || primaryName,
        city_or_village: village,
        district,
        state,
        pincode: typeof p.postcode === 'string' ? p.postcode : null,
        country,
        lat: Number(latVal.toFixed(6)),
        lng: Number(lonVal.toFixed(6)),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function queryNominatimSearch(
  config: AppConfig,
  q: string
): Promise<PlaceSearchCandidate[]> {
  const base = config.NOMINATIM_BASE_URL.trim().replace(/\/+$/, '');
  if (!base) return [];
  try {
    const url = new URL(`${base}/search`);
    url.searchParams.set('q', q);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '6');
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'Bell2Bite/1.0 (campus-dining)' },
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      osm_id?: number;
      osm_type?: string;
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      address?: Record<string, string>;
    }>;
    return rows
      .filter((r) => r.lat && r.lon)
      .map((r) => {
        const addr = r.address ?? {};
        const village = addr.village || addr.hamlet || addr.town || addr.city || addr.suburb || null;
        const district = addr.state_district || addr.county || null;
        const state = addr.state || null;
        const name = (r.name || village || r.display_name || q).slice(0, 160);
        return {
          source: 'nominatim_osm' as const,
          college_id: null,
          osm_place_id: r.osm_id ? `${r.osm_type ?? 'node'}:${r.osm_id}` : null,
          name,
          place_label: (r.display_name || name).slice(0, 240),
          city_or_village: village,
          district,
          state,
          pincode: addr.postcode ?? null,
          country: addr.country ?? 'India',
          lat: Number(Number(r.lat).toFixed(6)),
          lng: Number(Number(r.lon).toFixed(6)),
        };
      });
  } catch {
    return [];
  }
}

export async function searchPlaces(
  db: DbHandle,
  config: AppConfig,
  params: { q: string; lat?: number; lng?: number }
): Promise<PlaceSearchCandidate[]> {
  const q = params.q.trim();
  if (q.length < 2) {
    const recent = await db.query<CollegeRow>(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM campus_spots cs WHERE cs.college_id = c.id) AS spots_count,
              (SELECT COUNT(*)::int FROM vendor_venues vv WHERE vv.college_id = c.id AND vv.shop_status <> 'permanently_closed') AS venues_count
       FROM colleges c
       ORDER BY venues_count DESC, c.updated_at DESC
       LIMIT 10`
    );
    return recent.rows.map((r) => ({
      source: 'bell2bite_college',
      college_id: r.id,
      osm_place_id: r.osm_place_id,
      name: r.name,
      place_label: r.place_label,
      city_or_village: r.city_or_village,
      district: r.district,
      state: r.state,
      pincode: r.pincode,
      country: r.country,
      lat: r.lat,
      lng: r.lng,
      spots_count: r.spots_count ?? 0,
      venues_count: r.venues_count ?? 0,
    }));
  }

  const [dbRes, esRes, photonRes] = await Promise.all([
    db.query<CollegeRow>(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM campus_spots cs WHERE cs.college_id = c.id) AS spots_count,
              (SELECT COUNT(*)::int FROM vendor_venues vv WHERE vv.college_id = c.id AND vv.shop_status <> 'permanently_closed') AS venues_count
       FROM colleges c
       WHERE c.search_tsv @@ plainto_tsquery('simple', $1)
          OR c.name ILIKE '%' || $1 || '%'
          OR coalesce(c.city_or_village, '') ILIKE '%' || $1 || '%'
          OR coalesce(c.place_label, '') ILIKE '%' || $1 || '%'
       ORDER BY venues_count DESC, c.updated_at DESC
       LIMIT 6`,
      [q]
    ),
    queryElasticsearchPlaces(config, q),
    queryPhotonPlaces(config, q, params.lat, params.lng),
  ]);

  let osmResults = photonRes;
  if (osmResults.length === 0) {
    osmResults = await queryNominatimSearch(config, q);
  }

  const merged: PlaceSearchCandidate[] = [];
  const seen = new Set<string>();

  for (const r of dbRes.rows) {
    const key = `${r.name.toLowerCase()}@${r.lat.toFixed(2)},${r.lng.toFixed(2)}`;
    seen.add(key);
    merged.push({
      source: 'bell2bite_college',
      college_id: r.id,
      osm_place_id: r.osm_place_id,
      name: r.name,
      place_label: r.place_label,
      city_or_village: r.city_or_village,
      district: r.district,
      state: r.state,
      pincode: r.pincode,
      country: r.country,
      lat: r.lat,
      lng: r.lng,
      spots_count: r.spots_count ?? 0,
      venues_count: r.venues_count ?? 0,
    });
  }

  for (const item of [...esRes, ...osmResults]) {
    const key = `${item.name.toLowerCase()}@${item.lat.toFixed(2)},${item.lng.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  return merged.slice(0, 12);
}

export async function reversePlace(
  db: DbHandle,
  config: AppConfig,
  params: { lat: number; lng: number }
): Promise<PlaceSearchCandidate | null> {
  const colleges = await db.query<CollegeRow>(
    `SELECT c.*,
            (SELECT COUNT(*)::int FROM campus_spots cs WHERE cs.college_id = c.id) AS spots_count,
            (SELECT COUNT(*)::int FROM vendor_venues vv WHERE vv.college_id = c.id AND vv.shop_status <> 'permanently_closed') AS venues_count
     FROM colleges c
     WHERE ABS(c.lat - $1) < 0.03 AND ABS(c.lng - $2) < 0.03
     LIMIT 8`,
    [params.lat, params.lng]
  );

  let closest: CollegeRow | null = null;
  let closestDist = 999;
  for (const c of colleges.rows) {
    const d = haversineDistanceKm(params.lat, params.lng, c.lat, c.lng);
    if (d < closestDist && d <= 2.5) {
      closest = c;
      closestDist = d;
    }
  }
  if (closest) {
    return {
      source: 'bell2bite_college',
      college_id: closest.id,
      osm_place_id: closest.osm_place_id,
      name: closest.name,
      place_label: closest.place_label,
      city_or_village: closest.city_or_village,
      district: closest.district,
      state: closest.state,
      pincode: closest.pincode,
      country: closest.country,
      lat: closest.lat,
      lng: closest.lng,
      spots_count: closest.spots_count ?? 0,
      venues_count: closest.venues_count ?? 0,
    };
  }

  const base = config.NOMINATIM_BASE_URL.trim().replace(/\/+$/, '');
  try {
    const url = new URL(`${base}/reverse`);
    url.searchParams.set('lat', String(params.lat));
    url.searchParams.set('lon', String(params.lng));
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': 'Bell2Bite/1.0 (campus-dining)' },
      signal: AbortSignal.timeout(2400),
    });
    if (res.ok) {
      const r = (await res.json()) as {
        osm_id?: number;
        osm_type?: string;
        name?: string;
        display_name?: string;
        address?: Record<string, string>;
      };
      const addr = r.address ?? {};
      const village =
        addr.amenity ||
        addr.university ||
        addr.college ||
        addr.village ||
        addr.hamlet ||
        addr.town ||
        addr.suburb ||
        addr.city ||
        null;
      const district = addr.state_district || addr.county || null;
      const state = addr.state || null;
      const name = (r.name || village || district || 'Pinned Campus Area').slice(0, 160);
      return {
        source: 'nominatim_osm',
        college_id: null,
        osm_place_id: r.osm_id ? `${r.osm_type ?? 'node'}:${r.osm_id}` : null,
        name,
        place_label: (r.display_name || `${name}, ${state ?? 'India'}`).slice(0, 240),
        city_or_village: village,
        district,
        state,
        pincode: addr.postcode ?? null,
        country: addr.country ?? 'India',
        lat: Number(params.lat.toFixed(6)),
        lng: Number(params.lng.toFixed(6)),
      };
    }
  } catch {
    // fallback below
  }

  return {
    source: 'nominatim_osm',
    college_id: null,
    osm_place_id: null,
    name: `Pinned Location (${params.lat.toFixed(4)}, ${params.lng.toFixed(4)})`,
    place_label: `${params.lat.toFixed(5)}, ${params.lng.toFixed(5)}`,
    city_or_village: null,
    district: null,
    state: null,
    pincode: null,
    country: 'India',
    lat: Number(params.lat.toFixed(6)),
    lng: Number(params.lng.toFixed(6)),
  };
}

export async function resolveCollege(
  db: DbHandle,
  config: AppConfig,
  userId: string,
  rawInput: unknown
): Promise<CollegeSummary> {
  const input = ResolveCollegeRequestSchema.parse(rawInput);

  const saved = await db.withTransaction(async (client) => {
    let existing: CollegeRow | undefined;

    if (input.osm_place_id) {
      const byOsm = await client.query<CollegeRow>(
        `SELECT * FROM colleges WHERE osm_place_id = $1 LIMIT 1`,
        [input.osm_place_id]
      );
      existing = byOsm.rows[0];
    }

    if (!existing) {
      const nearby = await client.query<CollegeRow>(
        `SELECT * FROM colleges
         WHERE lower(name) = lower($1)
           AND ABS(lat - $2) < 0.04 AND ABS(lng - $3) < 0.04
         LIMIT 1`,
        [input.name, input.lat, input.lng]
      );
      existing = nearby.rows[0];
    }

    if (!existing) {
      const ins = await client.query<CollegeRow>(
        `INSERT INTO colleges (
           name, short_name, place_label, osm_place_id,
           city_or_village, district, state, pincode, country, lat, lng,
           admin_user_id, admin_verified
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          input.name,
          input.short_name ?? null,
          input.place_label,
          input.osm_place_id ?? null,
          input.city_or_village ?? null,
          input.district ?? null,
          input.state ?? null,
          input.pincode ?? null,
          input.country,
          input.lat,
          input.lng,
          input.claim_as_admin ? userId : null,
          input.claim_as_admin,
        ]
      );
      existing = ins.rows[0];
    } else if (input.claim_as_admin) {
      if (existing.admin_user_id && existing.admin_user_id !== userId) {
        throw forbiddenError('Another main admin already manages this college/university.');
      }
      const upd = await client.query<CollegeRow>(
        `UPDATE colleges
         SET admin_user_id = $2, admin_verified = true, updated_at = now()
         WHERE id = $1
         RETURNING *`,
        [existing.id, userId]
      );
      existing = upd.rows[0];
    }

    if (input.claim_as_admin) {
      await client.query(
        `UPDATE users
         SET managed_college_id = $2,
             primary_college_id = COALESCE(primary_college_id, $2),
             campus_name = COALESCE(campus_name, $3),
             onboarding_completed = true,
             updated_at = now()
         WHERE id = $1`,
        [userId, existing.id, existing.name]
      );
    }

    return existing;
  });

  const spots = await listCollegeSpots(db, saved.id);
  const summary = mapCollege(saved, spots);
  void indexCollegeToElasticsearch(config, summary);
  return summary;
}

export async function listCollegeSpots(db: DbHandle, collegeId: string): Promise<CampusSpot[]> {
  const res = await db.query<SpotRow>(
    `SELECT * FROM campus_spots WHERE college_id = $1 ORDER BY is_official DESC, created_at ASC`,
    [collegeId]
  );
  return res.rows.map(mapSpot);
}

export async function addCollegeSpot(
  db: DbHandle,
  actorUserId: string,
  collegeId: string,
  rawInput: unknown
): Promise<CampusSpot> {
  const input = CreateCampusSpotRequestSchema.parse(rawInput);

  const collegeRes = await db.query<CollegeRow>(`SELECT * FROM colleges WHERE id = $1`, [collegeId]);
  const college = collegeRes.rows[0];
  if (!college) {
    throw notFoundError('College or campus location not found.');
  }

  const isOfficialAdmin = college.admin_user_id === actorUserId;
  if (college.admin_user_id && !isOfficialAdmin) {
    throw forbiddenError('Only the registered Main Admin for this university can log official spots here.');
  }

  if (!college.admin_user_id) {
    // Allow registered shop/canteen partner operating on this campus if no University Admin claimed it yet
    const partnerCheck = await db.query<{ role: string }>(
      `SELECT role FROM users WHERE id = $1`,
      [actorUserId]
    );
    const role = partnerCheck.rows[0]?.role;
    if (role !== 'admin' && role !== 'partner_viewer') {
      throw forbiddenError('Only University Admins or Partner owners can add campus spots.');
    }
  }

  const res = await db.query<SpotRow>(
    `INSERT INTO campus_spots (
       college_id, name, category, map_lat, map_lng, description, created_by_user_id, is_official
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (college_id, name) DO UPDATE SET
       category = EXCLUDED.category,
       map_lat = EXCLUDED.map_lat,
       map_lng = EXCLUDED.map_lng,
       description = EXCLUDED.description,
       is_official = (campus_spots.is_official OR EXCLUDED.is_official),
       updated_at = now()
     RETURNING *`,
    [
      collegeId,
      input.name,
      input.category,
      input.map_lat,
      input.map_lng,
      input.description ?? null,
      actorUserId,
      isOfficialAdmin,
    ]
  );

  const spot = mapSpot(res.rows[0]);
  liveSyncBus.emitToCollege(collegeId, 'campus_sync', { type: 'spot_added', college_id: collegeId, spot });
  void notifyCollegeUsers(db, {
    collegeId,
    collegeName: college.name,
    excludeUserId: actorUserId,
    category: 'campus_spot_update',
    title: `New campus spot at ${college.name}`,
    body: `${spot.name} is now live on campus maps & meetup spots.`,
    payload: { college_id: collegeId, spot_id: spot.id },
  });

  return spot;
}

export async function deleteCollegeSpot(
  db: DbHandle,
  actorUserId: string,
  collegeId: string,
  spotId: string
): Promise<void> {
  const collegeRes = await db.query<CollegeRow>(`SELECT * FROM colleges WHERE id = $1`, [collegeId]);
  const college = collegeRes.rows[0];
  if (!college) throw notFoundError('College not found.');
  if (college.admin_user_id && college.admin_user_id !== actorUserId) {
    throw forbiddenError('Only the Main Admin for this university can delete official spots.');
  }
  const del = await db.query(
    `DELETE FROM campus_spots WHERE id = $1 AND college_id = $2`,
    [spotId, collegeId]
  );
  if ((del.rowCount ?? 0) === 0) {
    throw validationError('Campus spot not found.');
  }
  liveSyncBus.emitToCollege(collegeId, 'campus_sync', { type: 'spot_deleted', college_id: collegeId, spot_id: spotId });
}
