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
    label: "Traffic Signal / Waterlogging",
    icon: "🚦",
    authority: AUTHORITIES.btp,
    placeholder: "e.g., Signal malfunctioning at Sony World Junction...",
  },
];

export const BANGALORE_LOCALITIES = [
  "Indiranagar",
  "Koramangala",
  "Whitefield",
  "Jayanagar",
  "HSR Layout",
  "Malleshwaram",
  "Electronic City",
  "BTM Layout",
  "Marathahalli",
  "Hebbal",
  "Yelahanka",
  "Banashankari",
];

export interface LocalityPoint {
  name: string;
  latitude: number;
  longitude: number;
}

// Approximate neighbourhood centroids used for map defaults and nearest-ward
// detection when a resident drops a pin or shares GPS coordinates.
export const LOCALITY_POINTS: LocalityPoint[] = [
  { name: "Indiranagar", latitude: 12.9784, longitude: 77.6408 },
  { name: "Koramangala", latitude: 12.9352, longitude: 77.6245 },
  { name: "Whitefield", latitude: 12.9698, longitude: 77.75 },
  { name: "Jayanagar", latitude: 12.9308, longitude: 77.5838 },
  { name: "HSR Layout", latitude: 12.9121, longitude: 77.6446 },
  { name: "Malleshwaram", latitude: 13.0031, longitude: 77.5643 },
  { name: "Electronic City", latitude: 12.8452, longitude: 77.6602 },
  { name: "BTM Layout", latitude: 12.9166, longitude: 77.6101 },
  { name: "Marathahalli", latitude: 12.9569, longitude: 77.7011 },
  { name: "Hebbal", latitude: 13.0358, longitude: 77.597 },
  { name: "Yelahanka", latitude: 13.1007, longitude: 77.5963 },
  { name: "Banashankari", latitude: 12.925, longitude: 77.5468 },
];

export function localityPoint(name: string): LocalityPoint {
  return (
    LOCALITY_POINTS.find((point) => point.name === name) ?? LOCALITY_POINTS[0]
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
