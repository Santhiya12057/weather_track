import React from "react";
import { Navigation, MapPin } from "lucide-react";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";
import RouteForm from "../components/RouteForm";
import RouteCard from "../components/RouteCard";
import LoadingState from "../components/LoadingState";
import ErrorMessage from "../components/ErrorMessage";
import {
  formatDuration,
  formatLocalDateTime,
  formatMiles,
  getRiskBadgeClass,
} from "../utils/formatters";

export default function RoutePlannerPage() {
  const {
    analysis,
    selectedRoute,
    setSelectedRouteId,
    loading,
    error,
    setError,
  } = useRouteAnalysis();

  return (
    <div className="space-y-6">
      <RouteForm />
      <ErrorMessage error={error} onDismiss={() => setError(null)} />
      {loading && <LoadingState />}

      {!loading && analysis && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {analysis.routes.map((route, idx) => (
              <RouteCard
                key={route.id}
                route={route}
                index={idx}
                isSelected={route.id === selectedRoute?.id}
                onSelect={setSelectedRouteId}
              />
            ))}
          </div>

          {selectedRoute && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {/* Checkpoint Manifest */}
              <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Checkpoint Weather &amp; Risk Manifest — {selectedRoute.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Every checkpoint sampled at {analysis.sampling_interval}-mile intervals along the route geometry.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Distance</th>
                        <th className="py-2.5 px-3">Local ETA</th>
                        <th className="py-2.5 px-3">Wind</th>
                        <th className="py-2.5 px-3">Rain</th>
                        <th className="py-2.5 px-3">Snow</th>
                        <th className="py-2.5 px-3">Weather Risk</th>
                        <th className="py-2.5 px-3">Final Risk</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedRoute.checkpoints.map((cp) => (
                        <tr key={cp.checkpoint_number} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {cp.checkpoint_number}
                            {cp.is_origin ? " (A)" : cp.is_destination ? " (B)" : ""}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">
                            {formatMiles(cp.distance_from_origin_miles)}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">
                            {formatLocalDateTime(
                              cp.local_arrival_time || cp.estimated_arrival_iso,
                              cp.timezone_abbr
                            )}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">
                            {cp.weather?.weather_available ? `${cp.weather.wind_mph} mph` : "N/A"}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">
                            {cp.weather?.weather_available ? `${cp.weather.rain_in_hr} in/hr` : "N/A"}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-slate-700">
                            {cp.weather?.weather_available ? `${cp.weather.snow_in_hr} in/hr` : "N/A"}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {cp.risk?.weather_risk_label || "Unknown"}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRiskBadgeClass(
                                cp.risk?.final_risk_label
                              )}`}
                            >
                              {cp.risk?.final_risk_label || "Unknown"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Turn-by-Turn Instructions */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-teal-600" />
                    Turn-by-Turn Directions
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {formatMiles(selectedRoute.distance_miles)} • {formatDuration(selectedRoute.duration_minutes)}
                  </p>
                </div>

                <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-100">
                  {selectedRoute.steps?.length ? (
                    selectedRoute.steps.map((step, i) => (
                      <div key={i} className="p-3 text-xs flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 font-semibold flex items-center justify-center shrink-0 text-[10px]">
                          {i + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-slate-800 font-medium">{step.instruction}</div>
                          <div className="text-slate-500 mt-0.5 tabular-nums">
                            {formatMiles(step.distance_miles)} • {formatDuration(step.duration_minutes)}
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-500">
                      <MapPin className="w-5 h-5 mx-auto text-slate-400 mb-2" />
                      Turn-by-turn steps unavailable for this segment.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
