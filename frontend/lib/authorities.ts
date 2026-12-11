export interface Authority {
  id: string;
  name: string;
  shortName: string;
  xHandle: string;
  portalName: string;
  portalUrl: string;
  helpline: string;
}

export interface GrievanceCategory {
  id: string;
  label: string;
  icon: string;
  authority: Authority;
  placeholder: string;
}

export const AUTHORITIES: Record<string, Authority> = {
  bwssb: {
    id: "bwssb",
    name: "Bangalore Water Supply and Sewerage Board",
    shortName: "BWSSB",
    xHandle: "@BWSSB_Official",
    portalName: "BWSSB Citizen Portal",
    portalUrl: "https://bwssb.karnataka.gov.in/",
    helpline: "1916",
  },
  bescom: {
    id: "bescom",
    name: "Bangalore Electricity Supply Company",
    shortName: "BESCOM",
    xHandle: "@NammaBESCOM",
    portalName: "BESCOM Mithra / Portal",
    portalUrl: "https://bescom.karnataka.gov.in/",
    helpline: "1912",
  },
  bbmp: {
    id: "bbmp",
    name: "Bruhat Bengaluru Mahanagara Palike",
    shortName: "BBMP",
    xHandle: "@BBMPCOMM",
    portalName: "BBMP Sahaaya 2.0",
    portalUrl: "https://bbmp.gov.in/",
    helpline: "1533",
  },
  btp: {
    id: "btp",
    name: "Bengaluru Traffic Police",
    shortName: "BTP",
    xHandle: "@blrcitytraffic",
    portalName: "BTP Public Eye",
    portalUrl: "https://btp.gov.in/",
    helpline: "103",
  },
};

export const GRIEVANCE_CATEGORIES: GrievanceCategory[] = [
  {
    id: "water",
    label: "Water Stoppage / Leakage",
    icon: "💧",
    authority: AUTHORITIES.bwssb,
    placeholder: "e.g., No water supply since morning in 12th Main, Indiranagar...",
  },
  {
    id: "power",
    label: "Power / Current Cut",
    icon: "⚡",
    authority: AUTHORITIES.bescom,
    placeholder: "e.g., Frequent voltage fluctuation and power outage near 80ft Road...",
  },
  {
    id: "potholes",
    label: "Potholes / Road Damage",
    icon: "🕳️",
    authority: AUTHORITIES.bbmp,
    placeholder: "e.g., Deep pothole causing traffic bottleneck near Silk Board...",
  },
  {
    id: "garbage",
    label: "Garbage Pickup Needed",
    icon: "🗑️",
    authority: AUTHORITIES.bbmp,
    placeholder: "e.g., Garbage auto hasn't arrived for 3 days in HSR Sector 2...",
  },
  {
    id: "streetlight",
    label: "Streetlight Not Working",
    icon: "💡",
    authority: AUTHORITIES.bbmp,
    placeholder: "e.g., Streetlights out along 4th Block Jayanagar park lane...",
  },
  {
    id: "traffic",
    label: "Traffic Signal / Congestion",
    icon: "🚦",
    authority: AUTHORITIES.btp,
    placeholder: "e.g., Signal malfunctioning at Sony World Junction...",
  },
  {
    id: "waterlogging",
    label: "Waterlogging / Flooding",
    icon: "🌊",
    authority: AUTHORITIES.bbmp,
    placeholder: "e.g., Knee-deep water on 80ft Road after rain...",
  },
];

export interface LocalityPoint {
  name: string;
  latitude: number;
  longitude: number;
}

// Approximate neighbourhood centroids. These are only a fallback when reverse
// geocoding is unavailable; the map address is preferred for ward detection.
export const LOCALITY_POINTS: LocalityPoint[] = [
  { name: "Indiranagar", latitude: 12.9784, longitude: 77.6408 },
  { name: "Domlur", latitude: 12.9609, longitude: 77.6387 },
  { name: "Koramangala", latitude: 12.9352, longitude: 77.6245 },
  { name: "Ejipura", latitude: 12.943, longitude: 77.623 },
  { name: "Vivek Nagar", latitude: 12.955, longitude: 77.615 },
  { name: "Austin Town", latitude: 12.955, longitude: 77.61 },
  { name: "Whitefield", latitude: 12.9698, longitude: 77.75 },
  { name: "Brookefield", latitude: 12.965, longitude: 77.718 },
  { name: "Kundalahalli", latitude: 12.97, longitude: 77.71 },
  { name: "Marathahalli", latitude: 12.9569, longitude: 77.7011 },
  { name: "Bellandur", latitude: 12.926, longitude: 77.676 },
  { name: "Kadubeesanahalli", latitude: 12.936, longitude: 77.69 },
  { name: "HSR Layout", latitude: 12.9121, longitude: 77.6446 },
  { name: "Bommanahalli", latitude: 12.9, longitude: 77.62 },
  { name: "BTM Layout", latitude: 12.9166, longitude: 77.6101 },
  { name: "Jayanagar", latitude: 12.9308, longitude: 77.5838 },
  { name: "Basavanagudi", latitude: 12.942, longitude: 77.574 },
  { name: "Banashankari", latitude: 12.925, longitude: 77.5468 },
  { name: "JP Nagar", latitude: 12.907, longitude: 77.585 },
  { name: "Kumaraswamy Layout", latitude: 12.907, longitude: 77.555 },
  { name: "Padmanabhanagar", latitude: 12.918, longitude: 77.555 },
  { name: "Girinagar", latitude: 12.94, longitude: 77.54 },
  { name: "Malleshwaram", latitude: 13.0031, longitude: 77.5643 },
  { name: "Rajajinagar", latitude: 12.99, longitude: 77.55 },
  { name: "Basaveshwaranagar", latitude: 12.99, longitude: 77.535 },
  { name: "Vijayanagar", latitude: 12.97, longitude: 77.53 },
  { name: "Yeshwanthpur", latitude: 13.02, longitude: 77.55 },
  { name: "Hebbal", latitude: 13.0358, longitude: 77.597 },
  { name: "Sahakar Nagar", latitude: 13.06, longitude: 77.59 },
  { name: "Yelahanka", latitude: 13.1007, longitude: 77.5963 },
  { name: "Jakkur", latitude: 13.07, longitude: 77.61 },
  { name: "Hennur", latitude: 13.03, longitude: 77.64 },
  { name: "Kalyan Nagar", latitude: 13.02, longitude: 77.64 },
  { name: "Banaswadi", latitude: 13.01, longitude: 77.65 },
  { name: "Ramamurthy Nagar", latitude: 13.01, longitude: 77.68 },
  { name: "KR Puram", latitude: 13.0, longitude: 77.7 },
  { name: "Mahadevapura", latitude: 12.99, longitude: 77.7 },
  { name: "Electronic City", latitude: 12.8452, longitude: 77.6602 },
  { name: "Bommasandra", latitude: 12.82, longitude: 77.69 },
  { name: "Jigani", latitude: 12.78, longitude: 77.64 },
  { name: "Kengeri", latitude: 12.91, longitude: 77.48 },
  { name: "RR Nagar", latitude: 12.925, longitude: 77.51 },
  { name: "Nagarbhavi", latitude: 12.96, longitude: 77.51 },
  { name: "Peenya", latitude: 13.03, longitude: 77.52 },
];

export const BANGALORE_LOCALITIES = LOCALITY_POINTS.map((point) => point.name);

const LOCALITY_ALIASES: Record<string, string> = {
  bellanduru: "Bellandur",
  bellandur: "Bellandur",
  "hsr": "HSR Layout",
  "hsr layout": "HSR Layout",
  "hsr sector 1": "HSR Layout",
  "hsr sector 2": "HSR Layout",
  "hsr sector 3": "HSR Layout",
  "hsr sector 4": "HSR Layout",
  "hsr sector 5": "HSR Layout",
  kormangala: "Koramangala",
  koramangla: "Koramangala",
  "jp nagar": "JP Nagar",
  "j p nagar": "JP Nagar",
  "btm layout": "BTM Layout",
  "btm 1st stage": "BTM Layout",
  "btm 2nd stage": "BTM Layout",
  "electronic city phase 1": "Electronic City",
  "electronic city phase 2": "Electronic City",
  "e city": "Electronic City",
  whitefield: "Whitefield",
  mahadevapura: "Mahadevapura",
  "rr nagar": "RR Nagar",
  "rajarajeshwari nagar": "RR Nagar",
};

const ACRONYMS = new Set(["hsr", "btm", "jp", "kr", "rr", "cv"]);

function titleCaseLocality(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      ACRONYMS.has(word.toLowerCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ");
}

function normalizeLocalityKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function canonicalLocality(value: string): string | null {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  if (/bengaluru|bangalore|corporation|karnataka|india/i.test(clean)) {
    return null;
  }
  const key = normalizeLocalityKey(clean);
  return LOCALITY_ALIASES[key] ?? titleCaseLocality(key);
}

/** Prefer the OSM suburb/neighbourhood name over a nearest-centroid guess. */
export function detectLocality(parts: {
  suburb?: string | null;
  neighbourhood?: string | null;
}): string | null {
  for (const candidate of [parts.suburb, parts.neighbourhood]) {
    if (!candidate) continue;
    const detected = canonicalLocality(candidate);
    if (detected) return detected;
  }
  return null;
}

export function localityPoint(name: string): LocalityPoint {
  const key = normalizeLocalityKey(name);
  return (
    LOCALITY_POINTS.find((point) => normalizeLocalityKey(point.name) === key) ??
    LOCALITY_POINTS[0]
  );
}

export function distanceMeters(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  const earthRadius = 6_371_000;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(bLat - aLat);
  const dLng = toRadians(bLng - aLng);
  const lat1 = toRadians(aLat);
  const lat2 = toRadians(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearestLocality(
  latitude: number,
  longitude: number
): { name: string; distanceMeters: number } {
  const ranked = LOCALITY_POINTS.map((point) => ({
    name: point.name,
    distanceMeters: distanceMeters(
      latitude,
      longitude,
      point.latitude,
      point.longitude
    ),
  })).sort((a, b) => a.distanceMeters - b.distanceMeters);
  return ranked[0];
}

// Rough bounding box for Bengaluru's urban area. Used to decide whether GPS
// coordinates are plausible enough to snap to a covered ward.
export const BENGALURU_BOUNDS = {
  minLat: 12.75,
  maxLat: 13.18,
  minLng: 77.35,
  maxLng: 77.85,
};

export function isWithinBengaluru(
  latitude: number,
  longitude: number
): boolean {
  return (
    latitude >= BENGALURU_BOUNDS.minLat &&
    latitude <= BENGALURU_BOUNDS.maxLat &&
    longitude >= BENGALURU_BOUNDS.minLng &&
    longitude <= BENGALURU_BOUNDS.maxLng
  );
}

export function generateTrackingNumber(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `CL-BLR-2026-${num}`;
}

export function buildXIntentUrl(
  authority: Authority,
  categoryLabel: string,
  locality: string,
  description: string,
  trackingNumber: string
): string {
  const text = `${authority.xHandle} Civic grievance (${categoryLabel}) in ${locality}, Bengaluru: "${description.slice(0, 110)}"\n\nTracking ID: ${trackingNumber} via #CivicLens #Bengaluru`;
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
}
