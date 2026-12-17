export const RISK_COLORS = {
  Low: "#16a34a",
  Moderate: "#eab308",
  High: "#f97316",
  Severe: "#dc2626",
  "No Travel": "#7f1d1d",
  Unknown: "#64748b",
};

export const RISK_BADGE_CLASSES = {
  Low: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Moderate: "bg-yellow-50 text-yellow-800 border-yellow-200",
  High: "bg-orange-50 text-orange-700 border-orange-200",
  Severe: "bg-red-50 text-red-700 border-red-200",
  "No Travel": "bg-red-950 text-red-100 border-red-900",
  Unknown: "bg-slate-100 text-slate-600 border-slate-200",
};

export const ROUTE_PALETTE = {
  route_1: "#0f766e",
  route_2: "#4f46e5",
  route_3: "#0284c7",
};

export function getRouteColor(routeId, index = 0) {
  if (ROUTE_PALETTE[routeId]) return ROUTE_PALETTE[routeId];
  const fallbacks = ["#0f766e", "#4f46e5", "#0284c7"];
  return fallbacks[index % fallbacks.length];
}

export function getRiskColor(label) {
  return RISK_COLORS[label] || RISK_COLORS.Unknown;
}

export function getRiskBadgeClass(label) {
  return RISK_BADGE_CLASSES[label] || RISK_BADGE_CLASSES.Unknown;
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return "—";
  }
  const totalMins = Math.round(Number(minutes));
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${mins}m`;
}

export function formatMiles(miles, decimals = 1) {
  if (miles === null || miles === undefined || Number.isNaN(Number(miles))) {
    return "—";
  }
  return `${Number(miles).toFixed(decimals)} mi`;
}

export function formatWeight(lb) {
  if (lb === null || lb === undefined || Number.isNaN(Number(lb))) {
    return "—";
  }
  return `${Number(lb).toLocaleString()} lb`;
}

export function formatLocalDateTime(isoString, timezoneAbbr = "") {
  if (!isoString) return "—";
  // Preserve wall-clock local time from ISO offset string (YYYY-MM-DDTHH:MM:SS±HH:MM)
  const match = isoString.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (!match) return isoString;
  const datePart = match[1];
  const timePart = match[2];
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
  return timezoneAbbr ? `${formatted} ${timezoneAbbr}` : formatted;
}

export function getDefaultDepartureInputs() {
  const now = new Date();
  // Round up to next hour for sensible default departure
  const next = new Date(now.getTime() + 60 * 60 * 1000);
  next.setMinutes(0, 0, 0);
  const yyyy = next.getFullYear();
  const mm = String(next.getMonth() + 1).padStart(2, "0");
  const dd = String(next.getDate()).padStart(2, "0");
  const hh = String(next.getHours()).padStart(2, "0");
  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:00`,
  };
}
