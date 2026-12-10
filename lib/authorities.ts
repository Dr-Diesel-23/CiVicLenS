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
