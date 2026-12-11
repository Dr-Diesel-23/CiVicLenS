STATUS_FLOW = ["Submitted", "Acknowledged", "In Progress", "Resolved"]

STATUSES = STATUS_FLOW

LOCALITIES = [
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
]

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
