"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "kn" | "hi";

export const LANGUAGES: { id: Lang; label: string; short: string }[] = [
  { id: "en", label: "English", short: "EN" },
  { id: "kn", label: "ಕನ್ನಡ", short: "ಕನ್ನಡ" },
  { id: "hi", label: "हिंदी", short: "हिंदी" },
];

const en = {
  "lang.label": "Language",
  "app.tagline":
    "Report civic issues • Tag BBMP, BESCOM, BWSSB & BTP • Track resolution",
  "mode.live": "● Live API",
  "mode.offline": "● Offline demo",
  "mode.connecting": "● Connecting…",
  "mode.live.title": "Connected to the FastAPI backend",
  "mode.offline.title": "Backend unreachable — using localStorage",
  "mode.connecting.title": "Checking backend connection",
  "nav.report": "Report an issue",
  "nav.track": "Track",
  "nav.mine": "My reports",
  "nav.authority": "Authority console",
  "auth.signIn": "Sign in",
  "auth.signOut": "Sign out",
  "auth.citizen": "Citizen",
  "stats.total": "Total",
  "stats.active": "Active",
  "stats.resolved": "Resolved",
  "notice.dismiss": "Dismiss notice",
  "footer.tagline":
    "CivicLens · AI-assisted civic reporting for Bengaluru · Prototype",
  "footer.depts": "BBMP · BESCOM · BWSSB · BTP",

  "form.title": "Report a Grievance",
  "form.subtitle":
    "Add a photo and let CivicLens classify the issue and draft the complaint for you.",
  "form.photo": "Photo Evidence",
  "form.remove": "Remove",
  "form.addPhoto": "Tap to add a photo",
  "form.photoHint": "JPEG, PNG or WebP · up to 8 MB",
  "form.analysing": "Analysing…",
  "form.suggest": "✨ Suggest category & complaint",
  "form.photoLive": "Photo is sent to your CivicLens API",
  "form.photoOffline": "Start the API for AI analysis",
  "form.keywordSuggestion": "Keyword suggestion",
  "form.aiSuggestion": "AI suggestion",
  "form.keywordMatch": "{value}% keyword match",
  "form.confidence": "{value}% confidence",
  "form.matched": "Matched in your description: {words}",
  "form.noMatch":
    "No matching keywords found. Add a short description such as “deep pothole” or choose a category manually.",
  "form.keywordFallback": "Keyword fallback",
  "form.apply": "Apply to form",
  "form.category": "Issue Category",
  "form.autoTagged": "Auto-Tagged: {authority}",
  "form.helpline": "Helpline",
  "form.locality": "Locality / Ward",
  "form.hideMap": "Hide map",
  "form.pinMap": "🗺️ Pin on map",
  "form.locating": "Locating…",
  "form.refreshLocation": "Refresh location",
  "form.useMyLocation": "📍 Use my location",
  "form.detectedOption": "{name} (detected from pin)",
  "form.attached": "Attached: {coords}",
  "form.clear": "Clear",
  "form.addressLoading": "Looking up the street address…",
  "form.addressUnavailable": "Street address unavailable for this pin.",
  "form.addressOff": "Street address lookup is off.",
  "form.details": "Grievance Details",
  "form.detailsHint":
    "AI drafts this for you — edit anything before submitting.",
  "form.name": "Your Name (Optional)",
  "form.namePlaceholder": "e.g., Rahul V.",
  "form.keepHint": "to keep this report under My reports.",
  "form.submit": "Generate Tracking ID & Tag Authority",
  "form.submitting": "Submitting…",
  "post.registered": "Grievance Registered",
  "post.copied": "Copied!",
  "post.dispatch":
    "Now dispatch your complaint to {authority} on social media and their official help portal:",
  "post.postX": "Post on X ↗",
  "post.openPortal": "Open {portal} ↗",
  "post.email": "Email {authority}",
  "post.emailing": "Sending…",
  "post.emailSent": "✓ Emailed",
  "recent.title": "Recent reports",
  "recent.viewAll": "View all →",
  "recent.empty": "No reports yet. Be the first to report an issue.",

  "hint.wardResolved":
    "Pin set. BBMP Ward {wardNo} · {ward}{zone}. Locality set to {locality} — change it above if needed.",
  "hint.zoneSuffix": " · {zone} zone",
  "hint.detected":
    "Pin set. Detected {locality} from the map address — change it above if the ward is wrong.",
  "hint.nearest":
    "Pin set. Nearest covered locality: {locality} ({km} km). You can change it above.",
  "hint.lookingUp":
    "Pin set{accuracy}. Looking up the BBMP ward and street address…",
  "hint.outside":
    "Pin set{accuracy}, but this looks outside Bengaluru. Pick the closest ward manually.",
  "hint.tapMap":
    "The map is open below — tap the exact spot to attach coordinates.",
  "pin.ward": "BBMP Ward {wardNo} · {name}",
  "err.noGeo":
    "This browser does not support geolocation. Drop a pin on the map instead.",
  "err.permission":
    "Location permission was blocked. Allow it in your browser settings, or drop a pin on the map.",
  "err.unavailable":
    "Your device could not determine a location. Drop a pin on the map instead.",
  "err.timeout":
    "The location request timed out. Try again, or drop a pin on the map.",
  "err.needPhotoOrText": "Add a photo or a short description first.",
  "err.aiFailed": "AI analysis failed: {message}",
  "err.aiFailedPlain": "AI analysis failed.",
  "err.imageType": "Please choose a JPEG, PNG, or WebP image.",
  "err.imageSize": "Image is larger than 8 MB. Try a smaller photo.",
  "notice.duplicate":
    "Heads up: this looks similar to {tracking} already reported nearby. Authorities may merge them.",
  "notice.offlineSaved":
    "API unavailable ({message}). Report saved locally in this browser.",
  "notice.offlineSavedPlain":
    "API unavailable. Report saved locally in this browser.",
  "notice.signedInAuthority": "Signed in as {name} · {department}.",
  "notice.signedInCitizen":
    "Signed in as {name}. Your reports will appear under My reports.",
  "notice.signedOut":
    "Signed out. Reports can still be tracked anonymously.",
  "notice.refreshFailed":
    "Could not refresh the authority queue. Check the API.",
  "notice.emailSent": "Complaint emailed to {authority}.",
  "notice.emailAlready": "This complaint was already emailed.",
  "notice.emailNotConfigured":
    "Email dispatch is not configured yet. Add SMTP settings to backend/.env and restart the API.",
  "notice.emailOpeningClient":
    "Email dispatch isn't configured, so Gmail is opening with the complaint pre-filled. Review it and press Send to mail {authority}.",
  "notice.emailFailed": "Could not send the email: {detail}",
  "notice.emailOffline": "Email dispatch needs the live API.",
  "remark.localOffline":
    "Grievance saved on this device. The API was unreachable, so it has not been sent to the server yet.",

  "track.title": "Track Grievances",
  "track.subtitle":
    "Search by tracking number (e.g., CL-BLR-2026-4821) or locality.",
  "track.placeholder": "Search tracking ID, locality, or authority...",
  "track.allStatuses": "All Statuses",
  "track.empty": "No grievances match your search.",
  "mine.signInTitle": "Sign in to see your reports",
  "mine.signInBody":
    "CivicLens uses your phone number as a demo account so you can track everything you have reported.",
  "mine.title": "My reports",
  "mine.new": "+ New report",
  "mine.loading": "Loading your reports…",
  "mine.empty": "You have not reported anything yet.",
  "mine.emptyLink": "Report an issue",
  "mine.authorityLoading": "Loading department queue…",
  "mine.authorityTitle": "Authority access required",
  "mine.authorityBody":
    "Sign in with the shared authority code to open your department’s queue and update report statuses.",
  "mine.authoritySignIn": "Authority sign in",

  "card.copyTitle": "Copy tracking number",
  "card.copied": "Copied!",
  "card.viewPin": "View pin ↗",
  "card.xPost": "X post ↗",
  "card.authorityUpdate": "Authority Update:",
  "card.by": "By {name}",
  "card.registered": "✓ Registered",
  "card.tagged": "✓ Tagged on X",
  "card.portalSent": "✓ Portal Sent",
  "card.emailed": "✓ Emailed",
  "card.ward": "Ward {wardNo} · {name}",
  "status.Submitted": "Submitted",
  "status.Acknowledged": "Acknowledged",
  "status.In Progress": "In Progress",
  "status.Resolved": "Resolved",

  "cat.water.label": "Water Stoppage / Leakage",
  "cat.water.ph":
    "e.g., No water supply since morning in 12th Main, Indiranagar...",
  "cat.power.label": "Power / Current Cut",
  "cat.power.ph":
    "e.g., Frequent voltage fluctuation and power outage near 80ft Road...",
  "cat.potholes.label": "Potholes / Road Damage",
  "cat.potholes.ph":
    "e.g., Deep pothole causing traffic bottleneck near Silk Board...",
  "cat.garbage.label": "Garbage Pickup Needed",
  "cat.garbage.ph":
    "e.g., Garbage auto hasn't arrived for 3 days in HSR Sector 2...",
  "cat.streetlight.label": "Streetlight Not Working",
  "cat.streetlight.ph":
    "e.g., Streetlights out along 4th Block Jayanagar park lane...",
  "cat.traffic.label": "Traffic Signal / Congestion",
  "cat.traffic.ph": "e.g., Signal malfunctioning at Sony World Junction...",
  "cat.waterlogging.label": "Waterlogging / Flooding",
  "cat.waterlogging.ph": "e.g., Knee-deep water on 80ft Road after rain...",
  "sev.low": "low",
  "sev.medium": "medium",
  "sev.high": "high",

  "auth.title": "Sign in or register",
  "auth.subtitle":
    "Returning? Just your mobile number and a one-time code. New numbers register with a name.",
  "auth.close": "Close sign in",
  "auth.citizenTab": "🧑 Citizen",
  "auth.authorityTab": "🏛️ Authority",
  "auth.mobile": "Mobile number",
  "auth.mobileHint": "10-digit Indian mobile, or include +country code.",
  "auth.fullName": "Full name",
  "auth.newAccount": "(new account)",
  "auth.department": "Department",
  "auth.selectDepartment": "Select your department",
  "auth.accessCode": "Authority access code",
  "auth.accessCodePlaceholder": "Enter access code",
  "auth.accessNote":
    "Authority access is restricted. Contact the CivicLens administrator if you need a department account.",
  "auth.newNumberNote":
    "This number is new. Enter your name once to create the account; future sign-ins only need the code.",
  "auth.sending": "Sending code…",
  "auth.resendIn": "Resend in {seconds}s",
  "auth.createAccount": "Create account & send code",
  "auth.sendCode": "Send code",
  "auth.creatingAccount": "Creating your account. ",
  "auth.demoNoSms":
    "Demo mode: no SMS is sent to {phone}. Use the code shown below.",
  "auth.codeSent": "Code sent to {phone}. Enter the 6-digit code.",
  "auth.otpLabel": "One-time code",
  "auth.verifying": "Verifying…",
  "auth.verify": "Verify code",
  "auth.needFresh": "Need a fresh code? ",
  "auth.didntReceive": "Didn’t receive it? ",
  "auth.requestIn": "Request again in {seconds}s",
  "auth.requestAgain": "Request again",
  "auth.demoPrefix": "Demo mode: your code is ",
  "auth.demoSuffix":
    ". Enter it above. Add Fast2SMS or Twilio keys in backend/.env to send real SMS.",
  "auth.signingInAs": "Signing in as {name}",

  "nav.admin": "Admin portal",
  "auth.adminTab": "🛡️ Admin",
  "auth.adminCode": "Admin access code",
  "auth.adminCodePlaceholder": "Enter admin access code",
  "auth.adminAccessNote":
    "Admin access is restricted. Admins can view and permanently delete reports and users.",
  "notice.signedInAdmin": "Signed in as {name} · Admin.",
  "admin.title": "Admin portal",
  "admin.subtitle":
    "Review the whole queue, filter it, and permanently delete reports or user accounts.",
  "admin.tabReports": "Reports",
  "admin.tabUsers": "Users",
  "admin.statReports": "Reports",
  "admin.statResolved": "Resolved",
  "admin.statEmailed": "Emailed",
  "admin.statUsers": "Users",
  "admin.search": "Search tracking ID, locality, reporter, description…",
  "admin.allStatuses": "All statuses",
  "admin.allDepartments": "All departments",
  "admin.refresh": "Refresh",
  "admin.selected": "{count} selected",
  "admin.deleteSelected": "Delete selected",
  "admin.deleteStatus": "Delete all “{status}”",
  "admin.deleteAll": "Delete all reports",
  "admin.deleteOne": "Delete",
  "admin.confirmDelete":
    "Permanently delete {tracking} and its photo? This cannot be undone.",
  "admin.confirmBulk":
    "Permanently delete {count} selected report(s) and their photos?",
  "admin.confirmStatus":
    "Permanently delete every report with status “{status}” and its photo?",
  "admin.confirmAll":
    "Permanently delete ALL {count} reports and their photos? This cannot be undone.",
  "admin.deletedOne": "Deleted {tracking}.",
  "admin.deletedBulk": "Deleted {count} report(s) and {images} photo(s).",
  "admin.loading": "Loading admin data…",
  "admin.emptyReports": "No reports match these filters.",
  "admin.emptyUsers": "No users match these filters.",
  "admin.userRole": "Role",
  "admin.userReports": "Reports",
  "admin.userJoined": "Joined",
  "admin.deleteUser": "Delete user",
  "admin.confirmUser":
    "Delete {name}’s account? Their reports stay but are unlinked from the account.",
  "admin.userDeleted": "Deleted {name}. {count} report(s) were unlinked.",
  "admin.self": "This is your account",
  "admin.error": "Admin action failed: {detail}",
  "admin.loadFailed": "Could not load admin data: {detail}",
  "admin.roleCitizen": "Citizen",
  "admin.roleAuthority": "Authority",
  "admin.roleAdmin": "Admin",
} as const;

export type TranslationKey = keyof typeof en;
type Dictionary = Record<TranslationKey, string>;

const kn: Dictionary = {
  "lang.label": "ಭಾಷೆ",
  "app.tagline":
    "ನಾಗರಿಕ ಸಮಸ್ಯೆಗಳನ್ನು ವರದಿ ಮಾಡಿ • BBMP, BESCOM, BWSSB ಮತ್ತು BTP ಅನ್ನು ಟ್ಯಾಗ್ ಮಾಡಿ • ಪರಿಹಾರವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
  "mode.live": "● ಲೈವ್ API",
  "mode.offline": "● ಆಫ್‌ಲೈನ್ ಡೆಮೊ",
  "mode.connecting": "● ಸಂಪರ್ಕಿಸುತ್ತಿದೆ…",
  "mode.live.title": "FastAPI ಬ್ಯಾಕೆಂಡ್‌ಗೆ ಸಂಪರ್ಕಗೊಂಡಿದೆ",
  "mode.offline.title": "ಬ್ಯಾಕೆಂಡ್ ಲಭ್ಯವಿಲ್ಲ — localStorage ಬಳಸುತ್ತಿದೆ",
  "mode.connecting.title": "ಬ್ಯಾಕೆಂಡ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸುತ್ತಿದೆ",
  "nav.report": "ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ",
  "nav.track": "ಟ್ರ್ಯಾಕ್",
  "nav.mine": "ನನ್ನ ವರದಿಗಳು",
  "nav.authority": "ಅಧಿಕಾರಿ ಕನ್ಸೋಲ್",
  "auth.signIn": "ಸೈನ್ ಇನ್",
  "auth.signOut": "ಸೈನ್ ಔಟ್",
  "auth.citizen": "ನಾಗರಿಕ",
  "stats.total": "ಒಟ್ಟು",
  "stats.active": "ಸಕ್ರಿಯ",
  "stats.resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
  "notice.dismiss": "ಅಧಿಸೂಚನೆ ಮುಚ್ಚಿ",
  "footer.tagline":
    "CivicLens · ಬೆಂಗಳೂರಿಗೆ AI-ಸಹಾಯಿತ ನಾಗರಿಕ ವರದಿ ವ್ಯವಸ್ಥೆ · ಪ್ರೋಟೋಟೈಪ್",
  "footer.depts": "BBMP · BESCOM · BWSSB · BTP",

  "form.title": "ದೂರು ನೋಂದಾಯಿಸಿ",
  "form.subtitle":
    "ಫೋಟೋ ಸೇರಿಸಿ; CivicLens ಸಮಸ್ಯೆಯನ್ನು ವರ್ಗೀಕರಿಸಿ ನಿಮಗಾಗಿ ದೂರನ್ನು ಸಿದ್ಧಪಡಿಸುತ್ತದೆ.",
  "form.photo": "ಫೋಟೋ ಸಾಕ್ಷ್ಯ",
  "form.remove": "ತೆಗೆದುಹಾಕಿ",
  "form.addPhoto": "ಫೋಟೋ ಸೇರಿಸಲು ಟ್ಯಾಪ್ ಮಾಡಿ",
  "form.photoHint": "JPEG, PNG ಅಥವಾ WebP · 8 MB ವರೆಗೆ",
  "form.analysing": "ವಿಶ್ಲೇಷಿಸುತ್ತಿದೆ…",
  "form.suggest": "✨ ವರ್ಗ ಮತ್ತು ದೂರು ಸೂಚಿಸಿ",
  "form.photoLive": "ಫೋಟೋ ನಿಮ್ಮ CivicLens API ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ",
  "form.photoOffline": "AI ವಿಶ್ಲೇಷಣೆಗಾಗಿ API ಪ್ರಾರಂಭಿಸಿ",
  "form.keywordSuggestion": "ಕೀವರ್ಡ್ ಸೂಚನೆ",
  "form.aiSuggestion": "AI ಸೂಚನೆ",
  "form.keywordMatch": "{value}% ಕೀವರ್ಡ್ ಹೊಂದಾಣಿಕೆ",
  "form.confidence": "{value}% ವಿಶ್ವಾಸ",
  "form.matched": "ನಿಮ್ಮ ವಿವರಣೆಯಲ್ಲಿ ಹೊಂದಿಕೆಯಾದವು: {words}",
  "form.noMatch":
    "ಹೊಂದಿಕೆಯಾಗುವ ಕೀವರ್ಡ್‌ಗಳಿಲ್ಲ. “ಆಳವಾದ ಗುಂಡಿ” ಮುಂತಾದ ಸಣ್ಣ ವಿವರಣೆ ಸೇರಿಸಿ ಅಥವಾ ವರ್ಗವನ್ನು ಕೈಯಿಂದ ಆರಿಸಿ.",
  "form.keywordFallback": "ಕೀವರ್ಡ್ ಫಾಲ್‌ಬ್ಯಾಕ್",
  "form.apply": "ಫಾರ್ಮ್‌ಗೆ ಅನ್ವಯಿಸಿ",
  "form.category": "ಸಮಸ್ಯೆಯ ವರ್ಗ",
  "form.autoTagged": "ಸ್ವಯಂ-ಟ್ಯಾಗ್: {authority}",
  "form.helpline": "ಸಹಾಯವಾಣಿ",
  "form.locality": "ಪ್ರದೇಶ / ವಾರ್ಡ್",
  "form.hideMap": "ನಕ್ಷೆ ಮರೆಮಾಡಿ",
  "form.pinMap": "🗺️ ನಕ್ಷೆಯಲ್ಲಿ ಗುರುತಿಸಿ",
  "form.locating": "ಸ್ಥಳ ಪತ್ತೆ ಮಾಡುತ್ತಿದೆ…",
  "form.refreshLocation": "ಸ್ಥಳ ನವೀಕರಿಸಿ",
  "form.useMyLocation": "📍 ನನ್ನ ಸ್ಥಳ ಬಳಸಿ",
  "form.detectedOption": "{name} (ಪಿನ್‌ನಿಂದ ಪತ್ತೆಯಾಗಿದೆ)",
  "form.attached": "ಲಗತ್ತಿಸಲಾಗಿದೆ: {coords}",
  "form.clear": "ತೆರವುಗೊಳಿಸಿ",
  "form.addressLoading": "ರಸ್ತೆ ವಿಳಾಸ ನೋಡುತ್ತಿದೆ…",
  "form.addressUnavailable": "ಈ ಪಿನ್‌ಗೆ ರಸ್ತೆ ವಿಳಾಸ ಲಭ್ಯವಿಲ್ಲ.",
  "form.addressOff": "ರಸ್ತೆ ವಿಳಾಸ ಹುಡುಕಾಟ ಆಫ್ ಆಗಿದೆ.",
  "form.details": "ದೂರಿನ ವಿವರಗಳು",
  "form.detailsHint":
    "AI ಇದನ್ನು ಸಿದ್ಧಪಡಿಸುತ್ತದೆ — ಸಲ್ಲಿಸುವ ಮೊದಲು ಏನನ್ನಾದರೂ ಸಂಪಾದಿಸಿ.",
  "form.name": "ನಿಮ್ಮ ಹೆಸರು (ಐಚ್ಛಿಕ)",
  "form.namePlaceholder": "ಉದಾ., ರಾಹುಲ್ ವಿ.",
  "form.keepHint": "ಈ ವರದಿಯನ್ನು ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಇರಿಸಲು.",
  "form.submit": "ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ ರಚಿಸಿ ಮತ್ತು ಅಧಿಕಾರಿಗೆ ಟ್ಯಾಗ್ ಮಾಡಿ",
  "form.submitting": "ಸಲ್ಲಿಸುತ್ತಿದೆ…",
  "post.registered": "ದೂರು ನೋಂದಾಯಿಸಲಾಗಿದೆ",
  "post.copied": "ನಕಲಿಸಲಾಗಿದೆ!",
  "post.dispatch":
    "ಈಗ ನಿಮ್ಮ ದೂರನ್ನು {authority} ಗೆ ಸಾಮಾಜಿಕ ಮಾಧ್ಯಮ ಮತ್ತು ಅವರ ಅಧಿಕೃತ ಪೋರ್ಟಲ್‌ನಲ್ಲಿ ಕಳುಹಿಸಿ:",
  "post.postX": "X ನಲ್ಲಿ ಪೋಸ್ಟ್ ಮಾಡಿ ↗",
  "post.openPortal": "{portal} ತೆರೆಯಿರಿ ↗",
  "post.email": "{authority} ಗೆ ಇಮೇಲ್ ಮಾಡಿ",
  "post.emailing": "ಕಳುಹಿಸುತ್ತಿದೆ…",
  "post.emailSent": "✓ ಇಮೇಲ್ ಆಗಿದೆ",
  "recent.title": "ಇತ್ತೀಚಿನ ವರದಿಗಳು",
  "recent.viewAll": "ಎಲ್ಲವನ್ನೂ ನೋಡಿ →",
  "recent.empty": "ಇನ್ನೂ ವರದಿಗಳಿಲ್ಲ. ಮೊದಲು ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ.",

  "hint.wardResolved":
    "ಪಿನ್ ಸೆಟ್ ಆಗಿದೆ. BBMP ವಾರ್ಡ್ {wardNo} · {ward}{zone}. ಪ್ರದೇಶ {locality} ಎಂದು ಸೆಟ್ ಆಗಿದೆ — ಬೇಕಾದರೆ ಮೇಲೆ ಬದಲಾಯಿಸಿ.",
  "hint.zoneSuffix": " · {zone} ವಲಯ",
  "hint.detected":
    "ಪಿನ್ ಸೆಟ್ ಆಗಿದೆ. ನಕ್ಷೆ ವಿಳಾಸದಿಂದ {locality} ಪತ್ತೆಯಾಗಿದೆ — ವಾರ್ಡ್ ತಪ್ಪಿದ್ದರೆ ಮೇಲೆ ಬದಲಾಯಿಸಿ.",
  "hint.nearest":
    "ಪಿನ್ ಸೆಟ್ ಆಗಿದೆ. ಹತ್ತಿರದ ವ್ಯಾಪ್ತಿಯ ಪ್ರದೇಶ: {locality} ({km} ಕಿ.ಮೀ). ಮೇಲೆ ಬದಲಾಯಿಸಬಹುದು.",
  "hint.lookingUp":
    "ಪಿನ್ ಸೆಟ್ ಆಗಿದೆ{accuracy}. BBMP ವಾರ್ಡ್ ಮತ್ತು ರಸ್ತೆ ವಿಳಾಸ ನೋಡುತ್ತಿದೆ…",
  "hint.outside":
    "ಪಿನ್ ಸೆಟ್ ಆಗಿದೆ{accuracy}, ಆದರೆ ಇದು ಬೆಂಗಳೂರಿನ ಹೊರಗಿರುವಂತೆ ಕಾಣುತ್ತದೆ. ಹತ್ತಿರದ ವಾರ್ಡ್ ಅನ್ನು ಕೈಯಿಂದ ಆರಿಸಿ.",
  "hint.tapMap":
    "ನಕ್ಷೆ ಕೆಳಗೆ ತೆರೆದಿದೆ — ನಿರ್ದೇಶಾಂಕ ಲಗತ್ತಿಸಲು ನಿಖರ ಸ್ಥಳವನ್ನು ಟ್ಯಾಪ್ ಮಾಡಿ.",
  "pin.ward": "BBMP ವಾರ್ಡ್ {wardNo} · {name}",
  "err.noGeo":
    "ಈ ಬ್ರೌಸರ್ ಜಿಯೋಲೊಕೇಶನ್ ಬೆಂಬಲಿಸುವುದಿಲ್ಲ. ಬದಲಾಗಿ ನಕ್ಷೆಯಲ್ಲಿ ಪಿನ್ ಹಾಕಿ.",
  "err.permission":
    "ಸ್ಥಳ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್ಸ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ ಅಥವಾ ನಕ್ಷೆಯಲ್ಲಿ ಪಿನ್ ಹಾಕಿ.",
  "err.unavailable":
    "ನಿಮ್ಮ ಸಾಧನ ಸ್ಥಳ ಪತ್ತೆ ಮಾಡಲಾಗಲಿಲ್ಲ. ಬದಲಾಗಿ ನಕ್ಷೆಯಲ್ಲಿ ಪಿನ್ ಹಾಕಿ.",
  "err.timeout":
    "ಸ್ಥಳ ವಿನಂತಿ ಸಮಯ ಮೀರಿತು. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ನಕ್ಷೆಯಲ್ಲಿ ಪಿನ್ ಹಾಕಿ.",
  "err.needPhotoOrText": "ಮೊದಲು ಫೋಟೋ ಅಥವಾ ಸಣ್ಣ ವಿವರಣೆ ಸೇರಿಸಿ.",
  "err.aiFailed": "AI ವಿಶ್ಲೇಷಣೆ ವಿಫಲವಾಗಿದೆ: {message}",
  "err.aiFailedPlain": "AI ವಿಶ್ಲೇಷಣೆ ವಿಫಲವಾಗಿದೆ.",
  "err.imageType": "ದಯವಿಟ್ಟು JPEG, PNG ಅಥವಾ WebP ಚಿತ್ರವನ್ನು ಆರಿಸಿ.",
  "err.imageSize": "ಚಿತ್ರ 8 MB ಗಿಂತ ದೊಡ್ಡದಾಗಿದೆ. ಚಿಕ್ಕ ಫೋಟೋ ಪ್ರಯತ್ನಿಸಿ.",
  "notice.duplicate":
    "ಗಮನಿಸಿ: ಇದು ಹತ್ತಿರದಲ್ಲಿ ಈಗಾಗಲೇ ವರದಿಯಾದ {tracking} ನಂತೆ ಕಾಣುತ್ತದೆ. ಅಧಿಕಾರಿಗಳು ಅವುಗಳನ್ನು ವಿಲೀನಗೊಳಿಸಬಹುದು.",
  "notice.offlineSaved":
    "API ಲಭ್ಯವಿಲ್ಲ ({message}). ವರದಿ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ.",
  "notice.offlineSavedPlain":
    "API ಲಭ್ಯವಿಲ್ಲ. ವರದಿ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ.",
  "notice.signedInAuthority": "{name} ಆಗಿ ಸೈನ್ ಇನ್ ಆಗಿದೆ · {department}.",
  "notice.signedInCitizen":
    "{name} ಆಗಿ ಸೈನ್ ಇನ್ ಆಗಿದೆ. ನಿಮ್ಮ ವರದಿಗಳು ನನ್ನ ವರದಿಗಳಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
  "notice.signedOut":
    "ಸೈನ್ ಔಟ್ ಆಗಿದೆ. ವರದಿಗಳನ್ನು ಇನ್ನೂ ಅನಾಮಧೇಯವಾಗಿ ಟ್ರ್ಯಾಕ್ ಮಾಡಬಹುದು.",
  "notice.refreshFailed":
    "ಅಧಿಕಾರಿ ಸರದಿಯನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಲಾಗಲಿಲ್ಲ. API ಪರಿಶೀಲಿಸಿ.",
  "notice.emailSent": "{authority} ಗೆ ದೂರನ್ನು ಇಮೇಲ್ ಮಾಡಲಾಗಿದೆ.",
  "notice.emailAlready": "ಈ ದೂರನ್ನು ಈಗಾಗಲೇ ಇಮೇಲ್ ಮಾಡಲಾಗಿದೆ.",
  "notice.emailNotConfigured":
    "ಇಮೇಲ್ ಕಳುಹಿಸುವಿಕೆ ಇನ್ನೂ ಸಂರಚಿಸಲಾಗಿಲ್ಲ. backend/.env ಗೆ SMTP ಸೆಟ್ಟಿಂಗ್‌ಗಳನ್ನು ಸೇರಿಸಿ ಮತ್ತು API ಮರುಪ್ರಾರಂಭಿಸಿ.",
  "notice.emailOpeningClient":
    "ಇಮೇಲ್ ಕಳುಹಿಸುವಿಕೆ ಸಂರಚಿಸಲಾಗಿಲ್ಲ, ಆದ್ದರಿಂದ ದೂರನ್ನು ತುಂಬಿಸಿ Gmail ತೆರೆಯಲಾಗುತ್ತಿದೆ. ಪರಿಶೀಲಿಸಿ ಮತ್ತು {authority} ಗೆ ಕಳುಹಿಸಲು Send ಒತ್ತಿರಿ.",
  "notice.emailFailed": "ಇಮೇಲ್ ಕಳುಹಿಸಲಾಗಲಿಲ್ಲ: {detail}",
  "notice.emailOffline": "ಇಮೇಲ್ ಕಳುಹಿಸಲು ಲೈವ್ API ಬೇಕು.",
  "remark.localOffline":
    "ಈ ಸಾಧನದಲ್ಲಿ ದೂರು ಉಳಿಸಲಾಗಿದೆ. API ಲಭ್ಯವಿರಲಿಲ್ಲ, ಆದ್ದರಿಂದ ಸರ್ವರ್‌ಗೆ ಇನ್ನೂ ಕಳುಹಿಸಿಲ್ಲ.",

  "track.title": "ದೂರುಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ",
  "track.subtitle":
    "ಟ್ರ್ಯಾಕಿಂಗ್ ಸಂಖ್ಯೆ (ಉದಾ., CL-BLR-2026-4821) ಅಥವಾ ಪ್ರದೇಶದಿಂದ ಹುಡುಕಿ.",
  "track.placeholder": "ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ, ಪ್ರದೇಶ ಅಥವಾ ಅಧಿಕಾರಿಯನ್ನು ಹುಡುಕಿ...",
  "track.allStatuses": "ಎಲ್ಲಾ ಸ್ಥಿತಿಗಳು",
  "track.empty": "ನಿಮ್ಮ ಹುಡುಕಾಟಕ್ಕೆ ಹೊಂದುವ ದೂರುಗಳಿಲ್ಲ.",
  "mine.signInTitle": "ನಿಮ್ಮ ವರದಿಗಳನ್ನು ನೋಡಲು ಸೈನ್ ಇನ್ ಮಾಡಿ",
  "mine.signInBody":
    "ನೀವು ವರದಿ ಮಾಡಿದ ಎಲ್ಲವನ್ನೂ ಟ್ರ್ಯಾಕ್ ಮಾಡಲು CivicLens ನಿಮ್ಮ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ಡೆಮೊ ಖಾತೆಯಾಗಿ ಬಳಸುತ್ತದೆ.",
  "mine.title": "ನನ್ನ ವರದಿಗಳು",
  "mine.new": "+ ಹೊಸ ವರದಿ",
  "mine.loading": "ನಿಮ್ಮ ವರದಿಗಳನ್ನು ಲೋಡ್ ಮಾಡುತ್ತಿದೆ…",
  "mine.empty": "ನೀವು ಇನ್ನೂ ಏನನ್ನೂ ವರದಿ ಮಾಡಿಲ್ಲ.",
  "mine.emptyLink": "ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ",
  "mine.authorityLoading": "ವಿಭಾಗದ ಸರದಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  "mine.authorityTitle": "ಅಧಿಕಾರಿ ಪ್ರವೇಶ ಅಗತ್ಯವಿದೆ",
  "mine.authorityBody":
    "ನಿಮ್ಮ ವಿಭಾಗದ ಸರದಿ ತೆರೆಯಲು ಮತ್ತು ಸ್ಥಿತಿ ನವೀಕರಿಸಲು ಹಂಚಿಕೆಯ ಅಧಿಕಾರಿ ಕೋಡ್‌ನೊಂದಿಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ.",
  "mine.authoritySignIn": "ಅಧಿಕಾರಿ ಸೈನ್ ಇನ್",

  "card.copyTitle": "ಟ್ರ್ಯಾಕಿಂಗ್ ಸಂಖ್ಯೆ ನಕಲಿಸಿ",
  "card.copied": "ನಕಲಿಸಲಾಗಿದೆ!",
  "card.viewPin": "ಪಿನ್ ನೋಡಿ ↗",
  "card.xPost": "X ಪೋಸ್ಟ್ ↗",
  "card.authorityUpdate": "ಅಧಿಕಾರಿ ನವೀಕರಣ:",
  "card.by": "ವರದಿಗಾರರು: {name}",
  "card.registered": "✓ ನೋಂದಾಯಿತ",
  "card.tagged": "✓ X ನಲ್ಲಿ ಟ್ಯಾಗ್ ಆಗಿದೆ",
  "card.portalSent": "✓ ಪೋರ್ಟಲ್‌ಗೆ ಕಳುಹಿಸಲಾಗಿದೆ",
  "card.emailed": "✓ ಇಮೇಲ್ ಆಗಿದೆ",
  "card.ward": "ವಾರ್ಡ್ {wardNo} · {name}",
  "status.Submitted": "ಸಲ್ಲಿಸಲಾಗಿದೆ",
  "status.Acknowledged": "ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
  "status.In Progress": "ಪ್ರಗತಿಯಲ್ಲಿದೆ",
  "status.Resolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",

  "cat.water.label": "ನೀರಿನ ನಿಲುಗಡೆ / ಸೋರಿಕೆ",
  "cat.water.ph":
    "ಉದಾ., ಇಂದು ಬೆಳಗಿನಿಂದ 12ನೇ ಮೇನ್, ಇಂದಿರಾನಗರದಲ್ಲಿ ನೀರಿನ ಪೂರೈಕೆ ಇಲ್ಲ...",
  "cat.power.label": "ವಿದ್ಯುತ್ ಕಡಿತ",
  "cat.power.ph":
    "ಉದಾ., 80 ಅಡಿ ರಸ್ತೆ ಬಳಿ ಪದೇ ಪದೇ ವೋಲ್ಟೇಜ್ ಏರಿಳಿತ ಮತ್ತು ವಿದ್ಯುತ್ ಕಡಿತ...",
  "cat.potholes.label": "ರಸ್ತೆ ಗುಂಡಿಗಳು / ರಸ್ತೆ ಹಾನಿ",
  "cat.potholes.ph":
    "ಉದಾ., ಸಿಲ್ಕ್ ಬೋರ್ಡ್ ಬಳಿ ಆಳವಾದ ಗುಂಡಿ ಟ್ರಾಫಿಕ್ ಜಾಮ್ ಉಂಟುಮಾಡುತ್ತಿದೆ...",
  "cat.garbage.label": "ಕಸ ಸಂಗ್ರಹ ಅಗತ್ಯ",
  "cat.garbage.ph":
    "ಉದಾ., HSR ಸೆಕ್ಟರ್ 2 ರಲ್ಲಿ 3 ದಿನಗಳಿಂದ ಕಸದ ವಾಹನ ಬಂದಿಲ್ಲ...",
  "cat.streetlight.label": "ಬೀದಿ ದೀಪ ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ",
  "cat.streetlight.ph":
    "ಉದಾ., ಜಯನಗರ 4ನೇ ಬ್ಲಾಕ್ ಪಾರ್ಕ್ ಲೇನ್‌ನಲ್ಲಿ ಬೀದಿ ದೀಪಗಳು ಆಫ್ ಆಗಿವೆ...",
  "cat.traffic.label": "ಟ್ರಾಫಿಕ್ ಸಿಗ್ನಲ್ / ಜಾಮ್",
  "cat.traffic.ph": "ಉದಾ., ಸೋನಿ ವರ್ಲ್ಡ್ ಜಂಕ್ಷನ್‌ನಲ್ಲಿ ಸಿಗ್ನಲ್ ಕೆಟ್ಟಿದೆ...",
  "cat.waterlogging.label": "ನೀರು ನಿಂತಿರುವುದು / ಪ್ರವಾಹ",
  "cat.waterlogging.ph":
    "ಉದಾ., ಮಳೆಯ ನಂತರ 80 ಅಡಿ ರಸ್ತೆಯಲ್ಲಿ ಮೊಣಕಾಲಿನವರೆಗೆ ನೀರು...",
  "sev.low": "ಕಡಿಮೆ",
  "sev.medium": "ಮಧ್ಯಮ",
  "sev.high": "ಹೆಚ್ಚು",

  "auth.title": "ಸೈನ್ ಇನ್ ಅಥವಾ ನೋಂದಣಿ",
  "auth.subtitle":
    "ಮರಳಿ ಬಂದವರಿಗೆ? ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ಮತ್ತು ಒಂದು ಬಾರಿಯ ಕೋಡ್ ಸಾಕು. ಹೊಸ ಸಂಖ್ಯೆಗಳಿಗೆ ಹೆಸರಿನೊಂದಿಗೆ ನೋಂದಣಿ.",
  "auth.close": "ಸೈನ್ ಇನ್ ಮುಚ್ಚಿ",
  "auth.citizenTab": "🧑 ನಾಗರಿಕ",
  "auth.authorityTab": "🏛️ ಅಧಿಕಾರಿ",
  "auth.mobile": "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
  "auth.mobileHint":
    "10 ಅಂಕಿಯ ಭಾರತೀಯ ಮೊಬೈಲ್, ಅಥವಾ +ದೇಶ ಕೋಡ್ ಸೇರಿಸಿ.",
  "auth.fullName": "ಪೂರ್ಣ ಹೆಸರು",
  "auth.newAccount": "(ಹೊಸ ಖಾತೆ)",
  "auth.department": "ವಿಭಾಗ",
  "auth.selectDepartment": "ನಿಮ್ಮ ವಿಭಾಗವನ್ನು ಆರಿಸಿ",
  "auth.accessCode": "ಅಧಿಕಾರಿ ಪ್ರವೇಶ ಕೋಡ್",
  "auth.accessCodePlaceholder": "ಪ್ರವೇಶ ಕೋಡ್ ನಮೂದಿಸಿ",
  "auth.accessNote":
    "ಅಧಿಕಾರಿ ಪ್ರವೇಶ ನಿರ್ಬಂಧಿತವಾಗಿದೆ. ವಿಭಾಗ ಖಾತೆ ಬೇಕಿದ್ದರೆ CivicLens ನಿರ್ವಾಹಕರನ್ನು ಸಂಪರ್ಕಿಸಿ.",
  "auth.newNumberNote":
    "ಈ ಸಂಖ್ಯೆ ಹೊಸದು. ಖಾತೆ ರಚಿಸಲು ಒಮ್ಮೆ ಹೆಸರು ನಮೂದಿಸಿ; ಮುಂದಿನ ಸೈನ್ ಇನ್‌ಗಳಿಗೆ ಕೋಡ್ ಮಾತ್ರ ಸಾಕು.",
  "auth.sending": "ಕೋಡ್ ಕಳುಹಿಸುತ್ತಿದೆ…",
  "auth.resendIn": "{seconds} ಸೆಕೆಂಡುಗಳಲ್ಲಿ ಮತ್ತೆ ಕಳುಹಿಸಿ",
  "auth.createAccount": "ಖಾತೆ ರಚಿಸಿ ಮತ್ತು ಕೋಡ್ ಕಳುಹಿಸಿ",
  "auth.sendCode": "ಕೋಡ್ ಕಳುಹಿಸಿ",
  "auth.creatingAccount": "ನಿಮ್ಮ ಖಾತೆ ರಚಿಸಲಾಗುತ್ತಿದೆ. ",
  "auth.demoNoSms":
    "ಡೆಮೊ ಮೋಡ್: {phone} ಗೆ SMS ಕಳುಹಿಸಲಾಗುವುದಿಲ್ಲ. ಕೆಳಗೆ ತೋರಿಸಿರುವ ಕೋಡ್ ಬಳಸಿ.",
  "auth.codeSent": "{phone} ಗೆ ಕೋಡ್ ಕಳುಹಿಸಲಾಗಿದೆ. 6 ಅಂಕಿಯ ಕೋಡ್ ನಮೂದಿಸಿ.",
  "auth.otpLabel": "ಒಂದು ಬಾರಿಯ ಕೋಡ್",
  "auth.verifying": "ಪರಿಶೀಲಿಸುತ್ತಿದೆ…",
  "auth.verify": "ಕೋಡ್ ಪರಿಶೀಲಿಸಿ",
  "auth.needFresh": "ಹೊಸ ಕೋಡ್ ಬೇಕೇ? ",
  "auth.didntReceive": "ಸಿಗಲಿಲ್ಲವೇ? ",
  "auth.requestIn": "{seconds} ಸೆಕೆಂಡುಗಳಲ್ಲಿ ಮತ್ತೆ ವಿನಂತಿಸಿ",
  "auth.requestAgain": "ಮತ್ತೆ ವಿನಂತಿಸಿ",
  "auth.demoPrefix": "ಡೆಮೊ ಮೋಡ್: ನಿಮ್ಮ ಕೋಡ್ ",
  "auth.demoSuffix":
    ". ಮೇಲೆ ನಮೂದಿಸಿ. ನಿಜವಾದ SMS ಗಾಗಿ backend/.env ನಲ್ಲಿ Fast2SMS ಅಥವಾ Twilio ಕೀಗಳನ್ನು ಸೇರಿಸಿ.",
  "auth.signingInAs": "{name} ಆಗಿ ಸೈನ್ ಇನ್ ಆಗುತ್ತಿದೆ",

  "nav.admin": "ಅಡ್ಮಿನ್ ಪೋರ್ಟಲ್",
  "auth.adminTab": "🛡️ ಅಡ್ಮಿನ್",
  "auth.adminCode": "ಅಡ್ಮಿನ್ ಪ್ರವೇಶ ಕೋಡ್",
  "auth.adminCodePlaceholder": "ಅಡ್ಮಿನ್ ಪ್ರವೇಶ ಕೋಡ್ ನಮೂದಿಸಿ",
  "auth.adminAccessNote":
    "ಅಡ್ಮಿನ್ ಪ್ರವೇಶ ನಿರ್ಬಂಧಿತವಾಗಿದೆ. ಅಡ್ಮಿನ್‌ಗಳು ವರದಿಗಳು ಮತ್ತು ಬಳಕೆದಾರರನ್ನು ವೀಕ್ಷಿಸಿ ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಬಹುದು.",
  "notice.signedInAdmin": "{name} ಆಗಿ ಸೈನ್ ಇನ್ ಆಗಿದೆ · ಅಡ್ಮಿನ್.",
  "admin.title": "ಅಡ್ಮಿನ್ ಪೋರ್ಟಲ್",
  "admin.subtitle":
    "ಇಡೀ ಸರತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ, ಫಿಲ್ಟರ್ ಮಾಡಿ ಮತ್ತು ವರದಿಗಳು ಅಥವಾ ಬಳಕೆದಾರರ ಖಾತೆಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಿ.",
  "admin.tabReports": "ವರದಿಗಳು",
  "admin.tabUsers": "ಬಳಕೆದಾರರು",
  "admin.statReports": "ವರದಿಗಳು",
  "admin.statResolved": "ಪರಿಹರಿಸಲಾಗಿದೆ",
  "admin.statEmailed": "ಇಮೇಲ್ ಮಾಡಲಾಗಿದೆ",
  "admin.statUsers": "ಬಳಕೆದಾರರು",
  "admin.search": "ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ, ಪ್ರದೇಶ, ವರದಿಗಾರ, ವಿವರಣೆ ಹುಡುಕಿ…",
  "admin.allStatuses": "ಎಲ್ಲ ಸ್ಥಿತಿಗಳು",
  "admin.allDepartments": "ಎಲ್ಲ ಇಲಾಖೆಗಳು",
  "admin.refresh": "ರಿಫ್ರೆಶ್",
  "admin.selected": "{count} ಆಯ್ಕೆಯಾಗಿದೆ",
  "admin.deleteSelected": "ಆಯ್ಕೆಮಾಡಿದವನ್ನು ಅಳಿಸಿ",
  "admin.deleteStatus": "ಎಲ್ಲ “{status}” ಅಳಿಸಿ",
  "admin.deleteAll": "ಎಲ್ಲ ವರದಿಗಳನ್ನು ಅಳಿಸಿ",
  "admin.deleteOne": "ಅಳಿಸಿ",
  "admin.confirmDelete":
    "{tracking} ಮತ್ತು ಅದರ ಫೋಟೋವನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುವುದೇ? ಇದನ್ನು ವಾಪಸ್ ಪಡೆಯಲಾಗದು.",
  "admin.confirmBulk":
    "ಆಯ್ಕೆಮಾಡಿದ {count} ವರದಿ(ಗಳು) ಮತ್ತು ಅವುಗಳ ಫೋಟೋಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುವುದೇ?",
  "admin.confirmStatus":
    "ಸ್ಥಿತಿ “{status}” ಹೊಂದಿರುವ ಎಲ್ಲ ವರದಿಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುವುದೇ?",
  "admin.confirmAll":
    "ಎಲ್ಲ {count} ವರದಿಗಳು ಮತ್ತು ಅವುಗಳ ಫೋಟೋಗಳನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುವುದೇ? ಇದನ್ನು ವಾಪಸ್ ಪಡೆಯಲಾಗದು.",
  "admin.deletedOne": "{tracking} ಅಳಿಸಲಾಗಿದೆ.",
  "admin.deletedBulk": "{count} ವರದಿ(ಗಳು) ಮತ್ತು {images} ಫೋಟೋ(ಗಳು) ಅಳಿಸಲಾಗಿದೆ.",
  "admin.loading": "ಅಡ್ಮಿನ್ ಡೇಟಾ ಲೋಡ್ ಆಗುತ್ತಿದೆ…",
  "admin.emptyReports": "ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಯಾವುದೇ ವರದಿಗಳು ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ.",
  "admin.emptyUsers": "ಈ ಫಿಲ್ಟರ್‌ಗಳಿಗೆ ಯಾವುದೇ ಬಳಕೆದಾರರು ಹೊಂದಿಕೆಯಾಗಿಲ್ಲ.",
  "admin.userRole": "ಪಾತ್ರ",
  "admin.userReports": "ವರದಿಗಳು",
  "admin.userJoined": "ಸೇರಿದ ದಿನಾಂಕ",
  "admin.deleteUser": "ಬಳಕೆದಾರರನ್ನು ಅಳಿಸಿ",
  "admin.confirmUser":
    "{name} ಅವರ ಖಾತೆಯನ್ನು ಅಳಿಸುವುದೇ? ಅವರ ವರದಿಗಳು ಉಳಿಯುತ್ತವೆ ಆದರೆ ಖಾತೆಯಿಂದ ಸಂಪರ್ಕ ಕಡಿತಗೊಳ್ಳುತ್ತವೆ.",
  "admin.userDeleted": "{name} ಅಳಿಸಲಾಗಿದೆ. {count} ವರದಿ(ಗಳು) ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿವೆ.",
  "admin.self": "ಇದು ನಿಮ್ಮ ಖಾತೆ",
  "admin.error": "ಅಡ್ಮಿನ್ ಕ್ರಿಯೆ ವಿಫಲವಾಗಿದೆ: {detail}",
  "admin.loadFailed": "ಅಡ್ಮಿನ್ ಡೇಟಾ ಲೋಡ್ ಆಗಲಿಲ್ಲ: {detail}",
  "admin.roleCitizen": "ನಾಗರಿಕ",
  "admin.roleAuthority": "ಅಧಿಕಾರಿ",
  "admin.roleAdmin": "ಅಡ್ಮಿನ್",
};

const hi: Dictionary = {
  "lang.label": "भाषा",
  "app.tagline":
    "नागरिक समस्याएँ रिपोर्ट करें • BBMP, BESCOM, BWSSB और BTP को टैग करें • समाधान ट्रैक करें",
  "mode.live": "● लाइव API",
  "mode.offline": "● ऑफ़लाइन डेमो",
  "mode.connecting": "● कनेक्ट हो रहा है…",
  "mode.live.title": "FastAPI बैकएंड से जुड़ा है",
  "mode.offline.title": "बैकएंड उपलब्ध नहीं — localStorage का उपयोग",
  "mode.connecting.title": "बैकएंड कनेक्शन जाँच रहा है",
  "nav.report": "समस्या रिपोर्ट करें",
  "nav.track": "ट्रैक करें",
  "nav.mine": "मेरी रिपोर्टें",
  "nav.authority": "अधिकारी कंसोल",
  "auth.signIn": "साइन इन",
  "auth.signOut": "साइन आउट",
  "auth.citizen": "नागरिक",
  "stats.total": "कुल",
  "stats.active": "सक्रिय",
  "stats.resolved": "समाधान हुआ",
  "notice.dismiss": "सूचना बंद करें",
  "footer.tagline":
    "CivicLens · बेंगलुरु के लिए AI-सहायित नागरिक रिपोर्टिंग · प्रोटोटाइप",
  "footer.depts": "BBMP · BESCOM · BWSSB · BTP",

  "form.title": "शिकायत दर्ज करें",
  "form.subtitle":
    "फ़ोटो जोड़ें और CivicLens को समस्या वर्गीकृत कर शिकायत का मसौदा बनाने दें।",
  "form.photo": "फ़ोटो सबूत",
  "form.remove": "हटाएँ",
  "form.addPhoto": "फ़ोटो जोड़ने के लिए टैप करें",
  "form.photoHint": "JPEG, PNG या WebP · 8 MB तक",
  "form.analysing": "विश्लेषण हो रहा है…",
  "form.suggest": "✨ श्रेणी और शिकायत सुझाएँ",
  "form.photoLive": "फ़ोटो आपके CivicLens API पर भेजी जाती है",
  "form.photoOffline": "AI विश्लेषण के लिए API शुरू करें",
  "form.keywordSuggestion": "कीवर्ड सुझाव",
  "form.aiSuggestion": "AI सुझाव",
  "form.keywordMatch": "{value}% कीवर्ड मेल",
  "form.confidence": "{value}% विश्वास",
  "form.matched": "आपके विवरण में मेल खाया: {words}",
  "form.noMatch":
    "कोई मेल खाता कीवर्ड नहीं मिला। “गहरा गड्ढा” जैसा छोटा विवरण जोड़ें या श्रेणी मैन्युअल रूप से चुनें।",
  "form.keywordFallback": "कीवर्ड फ़ॉलबैक",
  "form.apply": "फ़ॉर्म पर लागू करें",
  "form.category": "समस्या की श्रेणी",
  "form.autoTagged": "स्वतः-टैग: {authority}",
  "form.helpline": "हेल्पलाइन",
  "form.locality": "इलाक़ा / वार्ड",
  "form.hideMap": "नक्शा छिपाएँ",
  "form.pinMap": "🗺️ नक्शे पर पिन लगाएँ",
  "form.locating": "स्थान खोजा जा रहा है…",
  "form.refreshLocation": "स्थान रीफ़्रेश करें",
  "form.useMyLocation": "📍 मेरा स्थान उपयोग करें",
  "form.detectedOption": "{name} (पिन से पता चला)",
  "form.attached": "जोड़ा गया: {coords}",
  "form.clear": "हटाएँ",
  "form.addressLoading": "सड़क का पता देखा जा रहा है…",
  "form.addressUnavailable": "इस पिन के लिए सड़क का पता उपलब्ध नहीं।",
  "form.addressOff": "सड़क पता लुकअप बंद है।",
  "form.details": "शिकायत का विवरण",
  "form.detailsHint":
    "AI इसे आपके लिए लिखता है — सबमिट से पहले कुछ भी बदलें।",
  "form.name": "आपका नाम (वैकल्पिक)",
  "form.namePlaceholder": "उदा., राहुल वी.",
  "form.keepHint": "इस रिपोर्ट को मेरी रिपोर्टें में रखने के लिए।",
  "form.submit": "ट्रैकिंग आईडी बनाएँ और अधिकारी को टैग करें",
  "form.submitting": "सबमिट हो रहा है…",
  "post.registered": "शिकायत दर्ज हुई",
  "post.copied": "कॉपी हो गया!",
  "post.dispatch":
    "अब अपनी शिकायत {authority} को सोशल मीडिया और उनके आधिकारिक पोर्टल पर भेजें:",
  "post.postX": "X पर पोस्ट करें ↗",
  "post.openPortal": "{portal} खोलें ↗",
  "post.email": "{authority} को ईमेल करें",
  "post.emailing": "भेजा जा रहा है…",
  "post.emailSent": "✓ ईमेल हो गया",
  "recent.title": "हाल की रिपोर्टें",
  "recent.viewAll": "सभी देखें →",
  "recent.empty": "अभी कोई रिपोर्ट नहीं। पहली समस्या रिपोर्ट करें।",

  "hint.wardResolved":
    "पिन सेट। BBMP वार्ड {wardNo} · {ward}{zone}। इलाक़ा {locality} पर सेट — ज़रूरत हो तो ऊपर बदलें।",
  "hint.zoneSuffix": " · {zone} ज़ोन",
  "hint.detected":
    "पिन सेट। नक्शे के पते से {locality} पता चला — वार्ड गलत हो तो ऊपर बदलें।",
  "hint.nearest":
    "पिन सेट। निकटतम कवर इलाक़ा: {locality} ({km} कि.मी)। आप ऊपर बदल सकते हैं।",
  "hint.lookingUp":
    "पिन सेट{accuracy}। BBMP वार्ड और सड़क का पता देखा जा रहा है…",
  "hint.outside":
    "पिन सेट{accuracy}, लेकिन यह बेंगलुरु के बाहर लगता है। निकटतम वार्ड मैन्युअल रूप से चुनें।",
  "hint.tapMap":
    "नक्शा नीचे खुला है — निर्देशांक जोड़ने के लिए सटीक जगह टैप करें।",
  "pin.ward": "BBMP वार्ड {wardNo} · {name}",
  "err.noGeo":
    "यह ब्राउज़र जियोलोकेशन समर्थित नहीं करता। इसके बजाय नक्शे पर पिन लगाएँ।",
  "err.permission":
    "स्थान की अनुमति रोक दी गई। ब्राउज़र सेटिंग्स में अनुमति दें, या नक्शे पर पिन लगाएँ।",
  "err.unavailable":
    "आपका डिवाइस स्थान निर्धारित नहीं कर सका। इसके बजाय नक्शे पर पिन लगाएँ।",
  "err.timeout":
    "स्थान अनुरोध का समय समाप्त हो गया। फिर कोशिश करें या नक्शे पर पिन लगाएँ।",
  "err.needPhotoOrText": "पहले फ़ोटो या छोटा विवरण जोड़ें।",
  "err.aiFailed": "AI विश्लेषण विफल: {message}",
  "err.aiFailedPlain": "AI विश्लेषण विफल।",
  "err.imageType": "कृपया JPEG, PNG या WebP छवि चुनें।",
  "err.imageSize": "छवि 8 MB से बड़ी है। छोटी फ़ोटो आज़माएँ।",
  "notice.duplicate":
    "ध्यान दें: यह पास में पहले से दर्ज {tracking} जैसा लगता है। अधिकारी इन्हें मर्ज कर सकते हैं।",
  "notice.offlineSaved":
    "API उपलब्ध नहीं ({message})। रिपोर्ट इस ब्राउज़र में स्थानीय रूप से सहेजी गई।",
  "notice.offlineSavedPlain":
    "API उपलब्ध नहीं। रिपोर्ट इस ब्राउज़र में स्थानीय रूप से सहेजी गई।",
  "notice.signedInAuthority": "{name} के रूप में साइन इन · {department}।",
  "notice.signedInCitizen":
    "{name} के रूप में साइन इन। आपकी रिपोर्टें मेरी रिपोर्टें में दिखेंगी।",
  "notice.signedOut":
    "साइन आउट हो गया। रिपोर्टें अभी भी गुमनाम रूप से ट्रैक की जा सकती हैं।",
  "notice.refreshFailed": "अधिकारी कतार रीफ़्रेश नहीं हो सकी। API जाँचें।",
  "notice.emailSent": "{authority} को शिकायत ईमेल कर दी गई।",
  "notice.emailAlready": "यह शिकायत पहले ही ईमेल की जा चुकी है।",
  "notice.emailNotConfigured":
    "ईमेल डिस्पैच अभी कॉन्फ़िगर नहीं है। backend/.env में SMTP सेटिंग्स जोड़ें और API रीस्टार्ट करें।",
  "notice.emailOpeningClient":
    "ईमेल डिस्पैच कॉन्फ़िगर नहीं है, इसलिए शिकायत के साथ भरा हुआ Gmail खुल रहा है। जाँचें और {authority} को भेजने के लिए Send दबाएँ।",
  "notice.emailFailed": "ईमेल नहीं भेजा जा सका: {detail}",
  "notice.emailOffline": "ईमेल भेजने के लिए लाइव API चाहिए।",
  "remark.localOffline":
    "शिकायत इस डिवाइस पर सहेजी गई। API उपलब्ध नहीं था, इसलिए सर्वर पर अभी नहीं भेजी गई।",

  "track.title": "शिकायतें ट्रैक करें",
  "track.subtitle":
    "ट्रैकिंग नंबर (उदा., CL-BLR-2026-4821) या इलाक़े से खोजें।",
  "track.placeholder": "ट्रैकिंग आईडी, इलाक़ा या अधिकारी खोजें...",
  "track.allStatuses": "सभी स्थितियाँ",
  "track.empty": "आपकी खोज से मेल खाती कोई शिकायत नहीं।",
  "mine.signInTitle": "अपनी रिपोर्टें देखने के लिए साइन इन करें",
  "mine.signInBody":
    "CivicLens आपके फ़ोन नंबर को डेमो खाते के रूप में उपयोग करता है ताकि आप अपनी सभी रिपोर्टें ट्रैक कर सकें।",
  "mine.title": "मेरी रिपोर्टें",
  "mine.new": "+ नई रिपोर्ट",
  "mine.loading": "आपकी रिपोर्टें लोड हो रही हैं…",
  "mine.empty": "आपने अभी तक कुछ रिपोर्ट नहीं किया है।",
  "mine.emptyLink": "समस्या रिपोर्ट करें",
  "mine.authorityLoading": "विभाग की कतार लोड हो रही है…",
  "mine.authorityTitle": "अधिकारी पहुँच आवश्यक",
  "mine.authorityBody":
    "अपने विभाग की कतार खोलने और स्थिति अपडेट करने के लिए साझा अधिकारी कोड से साइन इन करें।",
  "mine.authoritySignIn": "अधिकारी साइन इन",

  "card.copyTitle": "ट्रैकिंग नंबर कॉपी करें",
  "card.copied": "कॉपी हो गया!",
  "card.viewPin": "पिन देखें ↗",
  "card.xPost": "X पोस्ट ↗",
  "card.authorityUpdate": "अधिकारी अपडेट:",
  "card.by": "द्वारा {name}",
  "card.registered": "✓ दर्ज",
  "card.tagged": "✓ X पर टैग",
  "card.portalSent": "✓ पोर्टल पर भेजा",
  "card.emailed": "✓ ईमेल हो गया",
  "card.ward": "वार्ड {wardNo} · {name}",
  "status.Submitted": "दर्ज",
  "status.Acknowledged": "स्वीकृत",
  "status.In Progress": "प्रगति में",
  "status.Resolved": "समाधान हुआ",

  "cat.water.label": "पानी बंद / रिसाव",
  "cat.water.ph":
    "उदा., आज सुबह से 12वीं मेन, इंदिरानगर में पानी की आपूर्ति नहीं...",
  "cat.power.label": "बिजली कटौती",
  "cat.power.ph":
    "उदा., 80 फीट रोड के पास बार-बार वोल्टेज उतार-चढ़ाव और बिजली कटौती...",
  "cat.potholes.label": "सड़क के गड्ढे / क्षति",
  "cat.potholes.ph":
    "उदा., सिल्क बोर्ड के पास गहरा गड्ढा, ट्रैफ़िक जाम...",
  "cat.garbage.label": "कचरा उठान आवश्यक",
  "cat.garbage.ph":
    "उदा., HSR सेक्टर 2 में 3 दिनों से कचरे की गाड़ी नहीं आई...",
  "cat.streetlight.label": "स्ट्रीट लाइट खराब",
  "cat.streetlight.ph":
    "उदा., जयनगर 4थे ब्लॉक पार्क लेन में स्ट्रीट लाइट बंद हैं...",
  "cat.traffic.label": "ट्रैफ़िक सिग्नल / जाम",
  "cat.traffic.ph": "उदा., सोनी वर्ल्ड जंक्शन पर सिग्नल खराब है...",
  "cat.waterlogging.label": "पानी भराव / बाढ़",
  "cat.waterlogging.ph":
    "उदा., बारिश के बाद 80 फीट रोड पर घुटनों तक पानी...",
  "sev.low": "कम",
  "sev.medium": "मध्यम",
  "sev.high": "उच्च",

  "auth.title": "साइन इन या रजिस्टर करें",
  "auth.subtitle":
    "वापस आए हैं? बस अपना मोबाइल नंबर और एक बार का कोड। नए नंबर नाम के साथ रजिस्टर होते हैं।",
  "auth.close": "साइन इन बंद करें",
  "auth.citizenTab": "🧑 नागरिक",
  "auth.authorityTab": "🏛️ अधिकारी",
  "auth.mobile": "मोबाइल नंबर",
  "auth.mobileHint":
    "10 अंकों का भारतीय मोबाइल, या +देश कोड शामिल करें।",
  "auth.fullName": "पूरा नाम",
  "auth.newAccount": "(नया खाता)",
  "auth.department": "विभाग",
  "auth.selectDepartment": "अपना विभाग चुनें",
  "auth.accessCode": "अधिकारी एक्सेस कोड",
  "auth.accessCodePlaceholder": "एक्सेस कोड दर्ज करें",
  "auth.accessNote":
    "अधिकारी पहुँच प्रतिबंधित है। विभाग खाता चाहिए तो CivicLens प्रशासक से संपर्क करें।",
  "auth.newNumberNote":
    "यह नंबर नया है। खाता बनाने के लिए एक बार नाम दर्ज करें; आगे साइन इन के लिए केवल कोड चाहिए।",
  "auth.sending": "कोड भेजा जा रहा है…",
  "auth.resendIn": "{seconds} सेकंड में फिर भेजें",
  "auth.createAccount": "खाता बनाएँ और कोड भेजें",
  "auth.sendCode": "कोड भेजें",
  "auth.creatingAccount": "आपका खाता बन रहा है। ",
  "auth.demoNoSms":
    "डेमो मोड: {phone} पर SMS नहीं भेजा जाता। नीचे दिखाया कोड उपयोग करें।",
  "auth.codeSent": "{phone} पर कोड भेजा गया। 6 अंकों का कोड दर्ज करें।",
  "auth.otpLabel": "वन-टाइम कोड",
  "auth.verifying": "सत्यापन हो रहा है…",
  "auth.verify": "कोड सत्यापित करें",
  "auth.needFresh": "नया कोड चाहिए? ",
  "auth.didntReceive": "नहीं मिला? ",
  "auth.requestIn": "{seconds} सेकंड में फिर अनुरोध करें",
  "auth.requestAgain": "फिर अनुरोध करें",
  "auth.demoPrefix": "डेमो मोड: आपका कोड ",
  "auth.demoSuffix":
    " है। ऊपर दर्ज करें। असली SMS के लिए backend/.env में Fast2SMS या Twilio कुंजियाँ जोड़ें।",
  "auth.signingInAs": "{name} के रूप में साइन इन हो रहा है",

  "nav.admin": "एडमिन पोर्टल",
  "auth.adminTab": "🛡️ एडमिन",
  "auth.adminCode": "एडमिन एक्सेस कोड",
  "auth.adminCodePlaceholder": "एडमिन एक्सेस कोड दर्ज करें",
  "auth.adminAccessNote":
    "एडमिन पहुँच प्रतिबंधित है। एडमिन रिपोर्ट और उपयोगकर्ता देख सकते हैं और स्थायी रूप से हटा सकते हैं।",
  "notice.signedInAdmin": "{name} के रूप में साइन इन · एडमिन।",
  "admin.title": "एडमिन पोर्टल",
  "admin.subtitle":
    "पूरी सूची देखें, फ़िल्टर करें और रिपोर्ट या उपयोगकर्ता खाते स्थायी रूप से हटाएँ।",
  "admin.tabReports": "रिपोर्ट",
  "admin.tabUsers": "उपयोगकर्ता",
  "admin.statReports": "रिपोर्ट",
  "admin.statResolved": "हल हुई",
  "admin.statEmailed": "ईमेल भेजे",
  "admin.statUsers": "उपयोगकर्ता",
  "admin.search": "ट्रैकिंग आईडी, इलाका, रिपोर्टर, विवरण खोजें…",
  "admin.allStatuses": "सभी स्थितियाँ",
  "admin.allDepartments": "सभी विभाग",
  "admin.refresh": "रीफ़्रेश",
  "admin.selected": "{count} चयनित",
  "admin.deleteSelected": "चयनित हटाएँ",
  "admin.deleteStatus": "सभी “{status}” हटाएँ",
  "admin.deleteAll": "सभी रिपोर्ट हटाएँ",
  "admin.deleteOne": "हटाएँ",
  "admin.confirmDelete":
    "{tracking} और उसकी फ़ोटो स्थायी रूप से हटाएँ? इसे वापस नहीं पाया जा सकता।",
  "admin.confirmBulk":
    "चयनित {count} रिपोर्ट और उनकी फ़ोटो स्थायी रूप से हटाएँ?",
  "admin.confirmStatus":
    "स्थिति “{status}” वाली सभी रिपोर्ट और उनकी फ़ोटो स्थायी रूप से हटाएँ?",
  "admin.confirmAll":
    "सभी {count} रिपोर्ट और उनकी फ़ोटो स्थायी रूप से हटाएँ? इसे वापस नहीं पाया जा सकता।",
  "admin.deletedOne": "{tracking} हटा दिया गया।",
  "admin.deletedBulk": "{count} रिपोर्ट और {images} फ़ोटो हटा दिए गए।",
  "admin.loading": "एडमिन डेटा लोड हो रहा है…",
  "admin.emptyReports": "इन फ़िल्टर से कोई रिपोर्ट मेल नहीं खाती।",
  "admin.emptyUsers": "इन फ़िल्टर से कोई उपयोगकर्ता मेल नहीं खाता।",
  "admin.userRole": "भूमिका",
  "admin.userReports": "रिपोर्ट",
  "admin.userJoined": "जॉइन किया",
  "admin.deleteUser": "उपयोगकर्ता हटाएँ",
  "admin.confirmUser":
    "{name} का खाता हटाएँ? उनकी रिपोर्ट रहेंगी लेकिन खाते से लिंक हट जाएगा।",
  "admin.userDeleted": "{name} हटा दिया गया। {count} रिपोर्ट अनलिंक हुईं।",
  "admin.self": "यह आपका खाता है",
  "admin.error": "एडमिन कार्रवाई विफल: {detail}",
  "admin.loadFailed": "एडमिन डेटा लोड नहीं हुआ: {detail}",
  "admin.roleCitizen": "नागरिक",
  "admin.roleAuthority": "अधिकारी",
  "admin.roleAdmin": "एडमिन",
};

const DICTIONARIES: Record<Lang, Dictionary> = { en, kn, hi };
const STORAGE_KEY = "civiclens_language";

export type TranslateParams = Record<string, string | number>;

export interface Translate {
  (key: TranslationKey, params?: TranslateParams): string;
  (key: string, params?: TranslateParams): string;
}

interface LanguageContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Translate;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readStoredLanguage(): Lang | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "kn" || stored === "hi") return stored;
  } catch {
    // localStorage can be blocked in private modes; fall back to English.
  }
  return null;
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const stored = readStoredLanguage();
    if (stored) {
      // Reading the saved preference after mount avoids a hydration mismatch
      // between the server-rendered English markup and the client locale.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLangState(stored);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures; the switch still applies for this session.
    }
  }, []);

  const t = useMemo<Translate>(() => {
    return ((key: string, params?: TranslateParams) => {
      const template =
        DICTIONARIES[lang][key as TranslationKey] ??
        en[key as TranslationKey] ??
        key;
      if (!params) return template;
      return template.replace(/\{(\w+)\}/g, (match, name: string) =>
        name in params ? String(params[name]) : match
      );
    }) as Translate;
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }
  return context;
}

export function LanguageSwitcher() {
  const { lang, setLang, t } = useLanguage();
  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5"
    >
      {LANGUAGES.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => setLang(item.id)}
          aria-pressed={lang === item.id}
          title={item.label}
          className={`rounded-md px-1.5 py-1 text-[11px] font-semibold leading-none transition ${
            lang === item.id
              ? "bg-[#176b55] text-white"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
        >
          {item.short}
        </button>
      ))}
    </div>
  );
}
