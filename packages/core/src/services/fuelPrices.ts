import { getStorage } from '../lib/platform';
import { FuelType, StationPreset } from '../types';

const FUELUA_BASE = 'https://fuel.ua/open-data';
const CACHE_KEY = 'autovikua_fuelua_cache_v1';
const REGION_KEY = 'autovikua_fuelua_region_v1';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes (matches HTTP max-age=1800)

type FuelUaCode = 'lpg' | 'a95' | 'dp';

export interface FuelPriceMap {
  lpg?: number;
  petrol?: number;
  diesel?: number;
}

export interface FuelUaNetworkEntry {
  slug: string;
  name: string;
  prices: FuelPriceMap;
  asof: string;
}

export interface FuelUaRegionEntry {
  slug: string;
  name: string;
  prices: FuelPriceMap;
  asof: string;
}

export interface FuelUaSnapshot {
  fetchedAt: number;
  asof: string;
  uaAverage: FuelPriceMap;
  networks: Record<string, FuelUaNetworkEntry>;
  regions: Record<string, FuelUaRegionEntry>;
}

interface RawNetworkItem {
  network?: string;
  name?: string;
  fuel?: string;
  price_uah?: number;
  asof?: string;
}

interface RawRegionItem {
  region?: string;
  name?: string;
  fuel?: string;
  price_uah?: number;
  asof?: string;
}

interface RawUaItem {
  fuel?: string;
  price_uah?: number;
  asof?: string;
}

const FUEL_CODE_MAP: Record<FuelUaCode, FuelType> = {
  lpg: 'lpg',
  a95: 'petrol',
  dp: 'diesel',
};

// Normalized aliases mapping app station IDs/names to FUEL.UA network slugs
const STATION_ALIAS_TO_SLUG: Record<string, string> = {
  okko: 'okko',
  окко: 'okko',
  wog: 'wog',
  вог: 'wog',
  upg: 'upg',
  socar: 'socar',
  сокар: 'socar',
  brsm: 'brsm-nafta',
  'brsm-nafta': 'brsm-nafta',
  брсм: 'brsm-nafta',
  'брсм-нафта': 'brsm-nafta',
  ukrnafta: 'ukrnafta',
  укрнафта: 'ukrnafta',
};

function mapFuelCode(code: string | undefined): FuelType | null {
  if (!code) return null;
  if (code in FUEL_CODE_MAP) return FUEL_CODE_MAP[code as FuelUaCode];
  return null;
}

function validPrice(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  if (raw <= 0 || raw > 500) return null;
  return Math.round(raw * 100) / 100;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function loadFuelUaCache(): FuelUaSnapshot | null {
  try {
    const raw = getStorage().getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FuelUaSnapshot;
    if (
      !parsed ||
      typeof parsed.fetchedAt !== 'number' ||
      !parsed.uaAverage ||
      !parsed.networks ||
      !parsed.regions
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveFuelUaCache(snapshot: FuelUaSnapshot): void {
  try {
    getStorage().setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSelectedFuelRegion(): string {
  try {
    return getStorage().getItem(REGION_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveSelectedFuelRegion(regionSlug: string): void {
  try {
    if (regionSlug) {
      getStorage().setItem(REGION_KEY, regionSlug);
    } else {
      getStorage().removeItem(REGION_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { signal: controller.signal, mode: 'cors' });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchFuelUaSnapshot(force = false): Promise<FuelUaSnapshot> {
  const cached = loadFuelUaCache();
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const [networksJson, regionsJson, uaJson] = await Promise.all([
    fetchJson<{ data?: RawNetworkItem[] }>(`${FUELUA_BASE}/networks-latest.json`),
    fetchJson<{ data?: RawRegionItem[] }>(`${FUELUA_BASE}/regions-latest.json`),
    fetchJson<{ data?: RawUaItem[] }>(`${FUELUA_BASE}/ua-latest.json`),
  ]);

  let latestAsof = '';
  const trackAsof = (raw: string | undefined) => {
    if (raw && raw > latestAsof) latestAsof = raw;
  };

  const uaAverage: FuelPriceMap = {};
  for (const item of uaJson.data ?? []) {
    const ft = mapFuelCode(item.fuel);
    const price = validPrice(item.price_uah);
    if (ft && price !== null) {
      uaAverage[ft] = price;
      trackAsof(item.asof);
    }
  }

  const networks: Record<string, FuelUaNetworkEntry> = {};
  for (const item of networksJson.data ?? []) {
    const slug = (item.network ?? '').trim().toLowerCase();
    const ft = mapFuelCode(item.fuel);
    const price = validPrice(item.price_uah);
    if (!slug || !ft || price === null) continue;
    if (!networks[slug]) {
      networks[slug] = {
        slug,
        name: (item.name ?? slug).trim(),
        prices: {},
        asof: item.asof ?? '',
      };
    }
    networks[slug].prices[ft] = price;
    if (item.asof && item.asof > networks[slug].asof) {
      networks[slug].asof = item.asof;
    }
    trackAsof(item.asof);
  }

  const regions: Record<string, FuelUaRegionEntry> = {};
  for (const item of regionsJson.data ?? []) {
    const slug = (item.region ?? '').trim().toLowerCase();
    const ft = mapFuelCode(item.fuel);
    const price = validPrice(item.price_uah);
    if (!slug || !ft || price === null) continue;
    if (!regions[slug]) {
      regions[slug] = {
        slug,
        name: (item.name ?? slug).trim(),
        prices: {},
        asof: item.asof ?? '',
      };
    }
    regions[slug].prices[ft] = price;
    if (item.asof && item.asof > regions[slug].asof) {
      regions[slug].asof = item.asof;
    }
    trackAsof(item.asof);
  }

  if (
    Object.keys(uaAverage).length === 0 &&
    Object.keys(networks).length === 0
  ) {
    throw new Error('Порожня відповідь від FUEL.UA');
  }

  const snapshot: FuelUaSnapshot = {
    fetchedAt: Date.now(),
    asof: latestAsof,
    uaAverage,
    networks,
    regions,
  };
  saveFuelUaCache(snapshot);
  return snapshot;
}

export function matchNetworkEntry(
  snapshot: FuelUaSnapshot,
  stationOrName: Pick<StationPreset, 'id' | 'name'> | string
): FuelUaNetworkEntry | null {
  const rawId = typeof stationOrName === 'string' ? '' : normalizeKey(stationOrName.id);
  const rawName = normalizeKey(typeof stationOrName === 'string' ? stationOrName : stationOrName.name);

  if (rawId && STATION_ALIAS_TO_SLUG[rawId]) {
    const hit = snapshot.networks[STATION_ALIAS_TO_SLUG[rawId]];
    if (hit) return hit;
  }
  if (rawName && STATION_ALIAS_TO_SLUG[rawName]) {
    const hit = snapshot.networks[STATION_ALIAS_TO_SLUG[rawName]];
    if (hit) return hit;
  }
  if (rawId && snapshot.networks[rawId]) {
    return snapshot.networks[rawId];
  }
  if (rawName && snapshot.networks[rawName]) {
    return snapshot.networks[rawName];
  }

  for (const entry of Object.values(snapshot.networks)) {
    if (normalizeKey(entry.name) === rawName) {
      return entry;
    }
  }
  return null;
}

export function resolvePricesForStation(
  snapshot: FuelUaSnapshot,
  stationOrName: Pick<StationPreset, 'id' | 'name'> | string,
  regionSlug = ''
): {
  prices: FuelPriceMap;
  sourceLabel: string;
  matchedNetwork: boolean;
  asof: string;
} {
  const net = matchNetworkEntry(snapshot, stationOrName);
  const region = regionSlug ? snapshot.regions[regionSlug] ?? null : null;

  const fallback = region?.prices ?? snapshot.uaAverage;
  const fallbackLabel = region ? region.name : 'Середнє по Україні';

  const prices: FuelPriceMap = {
    lpg: net?.prices.lpg ?? fallback.lpg ?? snapshot.uaAverage.lpg,
    petrol: net?.prices.petrol ?? fallback.petrol ?? snapshot.uaAverage.petrol,
    diesel: net?.prices.diesel ?? fallback.diesel ?? snapshot.uaAverage.diesel,
  };

  if (net) {
    return {
      prices,
      sourceLabel: net.name,
      matchedNetwork: true,
      asof: net.asof || snapshot.asof,
    };
  }

  return {
    prices,
    sourceLabel: fallbackLabel,
    matchedNetwork: false,
    asof: region?.asof || snapshot.asof,
  };
}

export function formatFuelUaDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}`;
}
