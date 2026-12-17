import React from "react";
import { CheckCircle2, AlertOctagon, Clock, Route, ShieldAlert, Wind } from "lucide-react";
import {
  formatDuration,
  formatMiles,
  getRiskBadgeClass,
  getRouteColor,
} from "../utils/formatters";

export default function RouteCard({ route, index, isSelected, onSelect }) {
  const rs = route.risk_summary || {};
  const isRecommended = route.recommendation_status === "recommended";
  const isUnsafe = route.recommendation_status === "unsafe" || rs.has_no_travel;
  const noWeather = !rs.forecast_available && rs.classified_miles === 0;
  const routeColor = getRouteColor(route.id, index);

  return (
    <button
      type="button"
      onClick={() => onSelect(route.id)}
      className={`w-full text-left rounded-xl border p-4 transition-all bg-white flex flex-col justify-between ${
        isSelected
          ? "border-teal-600 ring-2 ring-teal-600/20 shadow-md"
          : "border-slate-200 hover:border-slate-300 shadow-sm hover:shadow"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="w-3 h-3 rounded-full shrink-0 mt-1"
            style={{ backgroundColor: routeColor }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">{route.name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {rs.total_checkpoints || 0} checkpoints sampled
            </p>
          </div>
        </div>

        {isRecommended && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-teal-50 text-teal-700 border border-teal-200 shrink-0">
            <CheckCircle2 className="w-3 h-3" />
            Recommended
          </span>
        )}
        {isUnsafe && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-950 text-red-100 border border-red-900 shrink-0">
            <AlertOctagon className="w-3 h-3" />
            Unsafe
          </span>
        )}
        {!isRecommended && !isUnsafe && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
            Alternative
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 mt-3.5 text-xs">
        <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
          <div className="flex items-center gap-1 text-slate-500">
            <Route className="w-3.5 h-3.5" />
            <span>Distance</span>
          </div>
          <div className="font-bold text-slate-900 text-sm tabular-nums mt-0.5">
            {formatMiles(route.distance_miles)}
          </div>
        </div>

        <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-100">
          <div className="flex items-center gap-1 text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            <span>Travel Time</span>
          </div>
          <div className="font-bold text-slate-900 text-sm tabular-nums mt-0.5">
            {formatDuration(route.duration_minutes)}
          </div>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-[11px] text-slate-500">Severe</div>
          <div
            className={`font-semibold tabular-nums ${
              !noWeather && rs.severe_risk_miles > 0 ? "text-red-600" : "text-slate-800"
            }`}
          >
            {noWeather ? "N/A" : formatMiles(rs.severe_risk_miles)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">High Risk</div>
          <div
            className={`font-semibold tabular-nums ${
              !noWeather && rs.high_risk_miles > 0 ? "text-orange-600" : "text-slate-800"
            }`}
          >
            {noWeather ? "N/A" : formatMiles(rs.high_risk_miles)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500">Avg Risk</div>
          <div className="font-semibold tabular-nums text-slate-800">
            {rs.average_risk_score !== null && rs.average_risk_score !== undefined
              ? `${Number(rs.average_risk_score).toFixed(2)} / 5`
              : "N/A"}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getRiskBadgeClass(
            rs.max_risk_label
          )}`}
        >
          <ShieldAlert className="w-3 h-3" />
          Peak: {rs.max_risk_label || "Unknown"}
        </span>

        {rs.peak_wind_mph !== null && rs.peak_wind_mph !== undefined && (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
            <Wind className="w-3 h-3" />
            Max {rs.peak_wind_mph} mph
          </span>
        )}
      </div>
    </button>
  );
}
