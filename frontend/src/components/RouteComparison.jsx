import React from "react";
import { CheckCircle2, AlertOctagon } from "lucide-react";
import {
  formatDuration,
  formatMiles,
  getRiskBadgeClass,
  getRouteColor,
} from "../utils/formatters";

export default function RouteComparison({ routes = [], selectedRouteId, onSelectRoute }) {
  if (!routes.length) return null;

  return (
    <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-slate-900">Route Comparison</h2>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
              <th className="py-3 px-4">Route</th>
              <th className="py-3 px-4">Distance</th>
              <th className="py-3 px-4">Travel Time</th>
              <th className="py-3 px-4">High-Risk Miles</th>
              <th className="py-3 px-4">Severe Miles</th>
              <th className="py-3 px-4">No-Travel Miles</th>
              <th className="py-3 px-4">Average Risk</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {routes.map((route, idx) => {
              const rs = route.risk_summary || {};
              const noWeather = !rs.forecast_available && rs.classified_miles === 0;
              const isSelected = route.id === selectedRouteId;
              const isRecommended = route.recommendation_status === "recommended";
              const isUnsafe = route.recommendation_status === "unsafe" || rs.has_no_travel;

              return (
                <tr
                  key={route.id}
                  onClick={() => onSelectRoute?.(route.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? "bg-teal-50/60" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-3.5 px-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: getRouteColor(route.id, idx) }}
                      />
                      <span>{route.name}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums text-slate-700">
                    {formatMiles(route.distance_miles)}
                  </td>
                  <td className="py-3.5 px-4 tabular-nums text-slate-700">
                    {formatDuration(route.duration_minutes)}
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <span className={!noWeather && rs.high_risk_miles > 0 ? "text-orange-600 font-semibold" : "text-slate-700"}>
                      {noWeather ? "N/A" : formatMiles(rs.high_risk_miles)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <span className={!noWeather && rs.severe_risk_miles > 0 ? "text-red-600 font-semibold" : "text-slate-700"}>
                      {noWeather ? "N/A" : formatMiles(rs.severe_risk_miles)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <span className={!noWeather && rs.no_travel_miles > 0 ? "text-red-800 font-bold" : "text-slate-700"}>
                      {noWeather ? "N/A" : formatMiles(rs.no_travel_miles)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold border ${getRiskBadgeClass(
                        rs.max_risk_label
                      )}`}
                    >
                      {rs.average_risk_score !== null && rs.average_risk_score !== undefined
                        ? Number(rs.average_risk_score).toFixed(2)
                        : "N/A"}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    {isRecommended ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Recommended
                      </span>
                    ) : isUnsafe ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-950 text-red-100">
                        <AlertOctagon className="w-3.5 h-3.5" />
                        Unsafe (No Travel)
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                        Safe Alternative
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
