STATUS_FLOW = ["Submitted", "Acknowledged", "In Progress", "Resolved"]

STATUSES = STATUS_FLOW

# Neighbourhood centroids used to suggest a locality from a BBMP ward polygon.
# Keep in sync with LOCALITY_POINTS in frontend/lib/authorities.ts (the frontend
# uses the same points when the API is unreachable).
LOCALITY_POINTS = [
    {"name": "Indiranagar", "latitude": 12.9784, "longitude": 77.6408},
    {"name": "Domlur", "latitude": 12.9609, "longitude": 77.6387},
    {"name": "Koramangala", "latitude": 12.9352, "longitude": 77.6245},
    {"name": "Ejipura", "latitude": 12.943, "longitude": 77.623},
    {"name": "Vivek Nagar", "latitude": 12.955, "longitude": 77.615},
    {"name": "Austin Town", "latitude": 12.955, "longitude": 77.61},
    {"name": "Whitefield", "latitude": 12.9698, "longitude": 77.75},
    {"name": "Brookefield", "latitude": 12.965, "longitude": 77.718},
    {"name": "Kundalahalli", "latitude": 12.97, "longitude": 77.71},
    {"name": "Marathahalli", "latitude": 12.9569, "longitude": 77.7011},
    {"name": "Bellandur", "latitude": 12.926, "longitude": 77.676},
    {"name": "Kadubeesanahalli", "latitude": 12.936, "longitude": 77.69},
    {"name": "HSR Layout", "latitude": 12.9121, "longitude": 77.6446},
    {"name": "Bommanahalli", "latitude": 12.9, "longitude": 77.62},
    {"name": "BTM Layout", "latitude": 12.9166, "longitude": 77.6101},
    {"name": "Jayanagar", "latitude": 12.9308, "longitude": 77.5838},
    {"name": "Basavanagudi", "latitude": 12.942, "longitude": 77.574},
    {"name": "Banashankari", "latitude": 12.925, "longitude": 77.5468},
    {"name": "JP Nagar", "latitude": 12.907, "longitude": 77.585},
    {"name": "Kumaraswamy Layout", "latitude": 12.907, "longitude": 77.555},
    {"name": "Padmanabhanagar", "latitude": 12.918, "longitude": 77.555},
    {"name": "Girinagar", "latitude": 12.94, "longitude": 77.54},
    {"name": "Malleshwaram", "latitude": 13.0031, "longitude": 77.5643},
    {"name": "Rajajinagar", "latitude": 12.99, "longitude": 77.55},
    {"name": "Basaveshwaranagar", "latitude": 12.99, "longitude": 77.535},
    {"name": "Vijayanagar", "latitude": 12.97, "longitude": 77.53},
    {"name": "Yeshwanthpur", "latitude": 13.02, "longitude": 77.55},
    {"name": "Hebbal", "latitude": 13.0358, "longitude": 77.597},
    {"name": "Sahakar Nagar", "latitude": 13.06, "longitude": 77.59},
    {"name": "Yelahanka", "latitude": 13.1007, "longitude": 77.5963},
    {"name": "Jakkur", "latitude": 13.07, "longitude": 77.61},
    {"name": "Hennur", "latitude": 13.03, "longitude": 77.64},
    {"name": "Kalyan Nagar", "latitude": 13.02, "longitude": 77.64},
    {"name": "Banaswadi", "latitude": 13.01, "longitude": 77.65},
    {"name": "Ramamurthy Nagar", "latitude": 13.01, "longitude": 77.68},
    {"name": "KR Puram", "latitude": 13.0, "longitude": 77.7},
    {"name": "Mahadevapura", "latitude": 12.99, "longitude": 77.7},
    {"name": "Electronic City", "latitude": 12.8452, "longitude": 77.6602},
    {"name": "Bommasandra", "latitude": 12.82, "longitude": 77.69},
    {"name": "Jigani", "latitude": 12.78, "longitude": 77.64},
    {"name": "Kengeri", "latitude": 12.91, "longitude": 77.48},
    {"name": "RR Nagar", "latitude": 12.925, "longitude": 77.51},
    {"name": "Nagarbhavi", "latitude": 12.96, "longitude": 77.51},
    {"name": "Peenya", "latitude": 13.03, "longitude": 77.52},
]

LOCALITIES = [point["name"] for point in LOCALITY_POINTS]

DEPARTMENTS = [
    {
        "id": "bwssb",
        "name": "Bangalore Water Supply and Sewerage Board",
        "short_name": "BWSSB",
        "x_handle": "@BWSSB_Official",
        "portal_name": "BWSSB Citizen Portal",
        "portal_url": "https://bwssb.karnataka.gov.in/",
        "helpline": "1916",
    },
    {
        "id": "bescom",
        "name": "Bangalore Electricity Supply Company",
        "short_name": "BESCOM",
        "x_handle": "@NammaBESCOM",
        "portal_name": "BESCOM Mithra / Portal",
        "portal_url": "https://bescom.karnataka.gov.in/",
        "helpline": "1912",
    },
    {
        "id": "bbmp",
        "name": "Bruhat Bengaluru Mahanagara Palike",
        "short_name": "BBMP",
        "x_handle": "@BBMPCOMM",
        "portal_name": "BBMP Sahaaya 2.0",
        "portal_url": "https://bbmp.gov.in/",
        "helpline": "1533",
    },
    {
        "id": "btp",
        "name": "Bengaluru Traffic Police",
        "short_name": "BTP",
        "x_handle": "@blrcitytraffic",
        "portal_name": "BTP Public Eye",
        "portal_url": "https://btp.gov.in/",
        "helpline": "103",
    },
]

CATEGORIES = [
    {
        "id": "water",
        "label": "Water Stoppage / Leakage",
        "icon": "💧",
        "department_id": "bwssb",
        "placeholder": "e.g., No water supply since morning in 12th Main, Indiranagar...",
    },
    {
        "id": "power",
        "label": "Power / Current Cut",
        "icon": "⚡",
        "department_id": "bescom",
        "placeholder": "e.g., Frequent voltage fluctuation and power outage near 80ft Road...",
    },
    {
        "id": "potholes",
        "label": "Potholes / Road Damage",
        "icon": "🕳️",
        "department_id": "bbmp",
        "placeholder": "e.g., Deep pothole causing traffic bottleneck near Silk Board...",
    },
    {
        "id": "garbage",
        "label": "Garbage Pickup Needed",
        "icon": "🗑️",
        "department_id": "bbmp",
        "placeholder": "e.g., Garbage auto hasn't arrived for 3 days in HSR Sector 2...",
    },
    {
        "id": "streetlight",
        "label": "Streetlight Not Working",
        "icon": "💡",
        "department_id": "bbmp",
        "placeholder": "e.g., Streetlights out along 4th Block Jayanagar park lane...",
    },
    {
        "id": "traffic",
        "label": "Traffic Signal / Congestion",
        "icon": "🚦",
        "department_id": "btp",
        "placeholder": "e.g., Signal malfunctioning at Sony World Junction...",
    },
    {
        "id": "waterlogging",
        "label": "Waterlogging / Flooding",
        "icon": "🌊",
        "department_id": "bbmp",
        "placeholder": "e.g., Knee-deep water on 80ft Road after rain...",
    },
]

REMARK_BY_STATUS = {
    "Submitted": "Grievance registered on CivicLens. Ready to tag the authority.",
    "Acknowledged": "{authority} has acknowledged the complaint.",
    "In Progress": "{authority} field team assigned and working on site.",
    "Resolved": "Issue resolved and closed by {authority}.",
}

# Service-level targets used by the authority console for overdue badges.
SLA_HOURS = {
    "water": 24,
    "power": 24,
    "traffic": 12,
    "waterlogging": 12,
    "garbage": 48,
    "potholes": 72,
    "streetlight": 72,
}


def next_status(current: str) -> str:
    try:
        index = STATUS_FLOW.index(current)
    except ValueError:
        return STATUS_FLOW[0]
    return STATUS_FLOW[min(index + 1, len(STATUS_FLOW) - 1)]
