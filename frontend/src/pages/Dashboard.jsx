import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Info,
  KeyRound,
  Route,
  Clock,
  ShieldAlert,
  Activity,
  Compass,
} from "lucide-react";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";
import RouteForm from "../components/RouteForm";
import RouteCard from "../components/RouteCard";
import RouteComparison from "../components/RouteComparison";
import RouteMap from "../components/RouteMap";
import ForecastSlider from "../components/ForecastSlider";
import RiskChart from "../components/RiskChart";
import LoadingState from "../components/LoadingState";
import ErrorMessage from "../components/ErrorMessage";
import { formatDuration, formatMiles, formatWeight } from "../utils/formatters";

export default function Dashboard() {
  const {
    analysis,
    selectedRoute,
    selectedRouteId,
    setSelectedRouteId,
    forecastOffsetHours,
    sliderMode,
    showHeatmap,
    setShowHeatmap,
    loading,
    sliderLoading,
    error,
    setError,
    backendStatus,
    updateForecastSlice,
  } = useRouteAnalysis();

  const recommendedRoute = analysis?.routes?.find(
    (r) => r.id === analysis.recommended_route_id
  );
  const summaryTarget = recommendedRoute || selectedRoute;
  const summaryRisk = summaryTarget?.risk_summary || {};

  return (
    <div className="space-y-6">
      {backendStatus.checked && !backendStatus.orsConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-950 text-sm">
          <KeyRound className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">OpenRouteService API Key Not Configured</p>
            <p className="text-xs text-amber-800 mt-0.5">
              Set <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">ORS_API_KEY</code> in{" "}
              <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">backend/.env</code> to enable live
              three-alternative truck route generation.
            </p>
          </div>
        </div>
      )}

      <RouteForm />

      <ErrorMessage error={error} onDismiss={() => setError(null)} />

      {loading && <LoadingState />}

      {!loading && !analysis && (
        <section className="bg-white border border-slate-200 rounded-xl p-10 shadow-sm text-center">
          <div className="mx-auto w-11 h-11 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-3">
            <Compass className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Ready to Analyze</h2>
          <p className="text-xs text-slate-500 mt-1">
            Enter an origin and destination above to evaluate route alternatives and corridor weather risks.
          </p>
        </section>
      )}

      {!loading && analysis && (
        <>
          {/* Safety & Route Notices */}
          {analysis.all_routes_unsafe && (
            <div className="bg-red-950 text-red-50 border border-red-900 rounded-xl p-4 flex items-start gap-3 shadow-sm">
              <AlertOctagon className="w-5 h-5 text-red-300 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold">
                  {analysis.safety_warning ||
                    "No safe route is available under the current weather and load conditions."}
                </h3>
                <p className="text-xs text-red-200 mt-1">
                  All evaluated route alternatives contain No-Travel segments. Use the 0–48h forecast
                  slider below to identify a safer departure window or adjust dispatch load weight.
                </p>
              </div>
            </div>
          )}

          {!analysis.all_routes_unsafe && analysis.safety_warning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{analysis.safety_warning}</span>
            </div>
          )}

          {analysis.route_notice && (
            <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 flex items-start gap-2.5 text-sky-900 text-xs">
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              <span>{analysis.route_notice}</span>
            </div>
          )}

          {analysis.forecast_warning && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{analysis.forecast_warning}</span>
            </div>
          )}

          {/* Recommended Route Summary Banner + KPIs */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    analysis.all_routes_unsafe
                      ? "bg-red-100 text-red-700"
                      : "bg-teal-50 text-teal-700 border border-teal-200"
                  }`}
                >
                  {analysis.all_routes_unsafe ? (
                    <AlertOctagon className="w-5 h-5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                    {analysis.all_routes_unsafe ? "Dispatch Alert" : "Recommended Route Summary"}
                  </div>
                  <h2 className="text-base font-bold text-slate-900 mt-0.5">
                    {analysis.all_routes_unsafe
                      ? "No Safe Route Recommended"
                      : recommendedRoute?.name || "Recommended Corridor"}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">{analysis.recommendation_reason}</p>
                </div>
              </div>

              <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                <div>
                  Load: <strong className="text-slate-800">{formatWeight(analysis.load_weight)}</strong>
                </div>
                <div>
                  Sampling: <strong className="text-slate-800">{analysis.sampling_interval} mi</strong>
                </div>
              </div>
            </div>

            {summaryTarget && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-4">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Route className="w-3.5 h-3.5 text-teal-600" />
                    Selected Route
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-1 truncate">
                    {summaryTarget.name.split(" (")[0]}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Distance</div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                    {formatMiles(summaryTarget.distance_miles)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Travel Time
                  </div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                    {formatDuration(summaryTarget.duration_minutes)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
                    Severe Miles
                  </div>
                  <div className="text-sm font-bold text-red-600 tabular-nums mt-1">
                    {!summaryRisk.forecast_available && summaryRisk.classified_miles === 0
                      ? "N/A"
                      : formatMiles(summaryRisk.severe_risk_miles)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">High-Risk Miles</div>
                  <div className="text-sm font-bold text-orange-600 tabular-nums mt-1">
                    {!summaryRisk.forecast_available && summaryRisk.classified_miles === 0
                      ? "N/A"
                      : formatMiles(summaryRisk.high_risk_miles)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-teal-600" />
                    Avg Risk
                  </div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums mt-1">
                    {summaryRisk.average_risk_score !== null &&
                    summaryRisk.average_risk_score !== undefined
                      ? `${Number(summaryRisk.average_risk_score).toFixed(2)} / 5`
                      : "N/A"}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Route Alternative Cards */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Route Alternatives ({analysis.available_routes_count} of {analysis.requested_routes_count})
              </h2>
            </div>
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
          </section>

          {/* 0-48h Forecast Slider */}
          <ForecastSlider
            offsetHours={forecastOffsetHours}
            sliderMode={sliderMode}
            selectedTimestampLocal={analysis.selected_forecast_timestamp_local}
            timezoneAbbr={analysis.origin_timezone_abbr}
            forecastWarning={analysis.forecast_warning}
            loading={sliderLoading}
            onChange={updateForecastSlice}
          />

          {/* Interactive Leaflet Map + Weather Heatmap */}
          <RouteMap
            routes={analysis.routes}
            selectedRoute={selectedRoute}
            onSelectRoute={setSelectedRouteId}
            showHeatmap={showHeatmap}
            onToggleHeatmap={() => setShowHeatmap((v) => !v)}
          />

          {/* Route Comparison Matrix */}
          <RouteComparison
            routes={analysis.routes}
            selectedRouteId={selectedRoute?.id}
            onSelectRoute={setSelectedRouteId}
          />

          {/* Recharts Analytics */}
          <RiskChart selectedRoute={selectedRoute} routes={analysis.routes} />
        </>
      )}
    </div>
  );
}
