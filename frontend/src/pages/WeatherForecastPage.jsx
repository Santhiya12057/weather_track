import React, { useEffect, useState } from "react";
import { CloudRainWind, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";
import ForecastSlider from "../components/ForecastSlider";
import RouteMap from "../components/RouteMap";
import { fetchPointForecast } from "../services/api";
import { formatLocalDateTime } from "../utils/formatters";

export default function WeatherForecastPage() {
  const {
    analysis,
    selectedRoute,
    setSelectedRouteId,
    forecastOffsetHours,
    sliderMode,
    showHeatmap,
    setShowHeatmap,
    sliderLoading,
    updateForecastSlice,
  } = useRouteAnalysis();

  const [pointForecast, setPointForecast] = useState(null);
  const [pointLoading, setPointLoading] = useState(false);

  useEffect(() => {
    const origin = analysis?.origin;
    if (!origin) return;
    let active = true;
    setPointLoading(true);
    fetchPointForecast(origin.lat, origin.lon, 48)
      .then((res) => {
        if (active) setPointForecast(res);
      })
      .catch(() => {
        if (active) setPointForecast(null);
      })
      .finally(() => {
        if (active) setPointLoading(false);
      });
    return () => {
      active = false;
    };
  }, [analysis?.origin?.lat, analysis?.origin?.lon]);

  if (!analysis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-sm">
        <CloudRainWind className="w-10 h-10 text-teal-600 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900">Weather Heatmap &amp; Forecast</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Run a route analysis first to unlock the corridor weather heatmap and interactive 0–48h forecast timeline.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-navy-900 text-white text-sm font-medium hover:bg-navy-800"
        >
          Plan a Route
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ForecastSlider
        offsetHours={forecastOffsetHours}
        sliderMode={sliderMode}
        selectedTimestampLocal={analysis.selected_forecast_timestamp_local}
        timezoneAbbr={analysis.origin_timezone_abbr}
        forecastWarning={analysis.forecast_warning}
        loading={sliderLoading}
        onChange={updateForecastSlice}
      />

      <RouteMap
        routes={analysis.routes}
        selectedRoute={selectedRoute}
        onSelectRoute={setSelectedRouteId}
        showHeatmap={showHeatmap}
        onToggleHeatmap={() => setShowHeatmap((v) => !v)}
        heightClass="h-[520px]"
      />

      {/* Origin 48-hour Hourly Forecast Table from GET /api/forecast/ */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              48-Hour Origin Hourly Forecast ({analysis.origin.display_name})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live Open-Meteo hourly series ({pointForecast?.timezone || analysis.origin_timezone})
            </p>
          </div>
          {pointLoading && <Loader2 className="w-4 h-4 animate-spin text-teal-600" />}
        </div>

        {pointForecast?.hourly?.length ? (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="py-2.5 px-4">Local Hour</th>
                  <th className="py-2.5 px-4">Temp (°F)</th>
                  <th className="py-2.5 px-4">Wind (mph)</th>
                  <th className="py-2.5 px-4">Rain (in/hr)</th>
                  <th className="py-2.5 px-4">Snow (in/hr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pointForecast.hourly.map((row) => (
                  <tr key={row.time} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-medium text-slate-800 tabular-nums">
                      {formatLocalDateTime(row.time)}
                    </td>
                    <td className="py-2 px-4 tabular-nums text-slate-700">
                      {row.temp_f !== null ? `${row.temp_f} °F` : "N/A"}
                    </td>
                    <td className="py-2 px-4 tabular-nums text-slate-700">
                      {row.wind_mph !== null ? `${row.wind_mph} mph` : "N/A"}
                    </td>
                    <td className="py-2 px-4 tabular-nums text-slate-700">
                      {row.rain_in_hr !== null ? `${row.rain_in_hr} in/hr` : "N/A"}
                    </td>
                    <td className="py-2 px-4 tabular-nums text-slate-700">
                      {row.snow_in_hr !== null ? `${row.snow_in_hr} in/hr` : "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 text-xs text-slate-500">
            {pointLoading ? "Loading 48-hour forecast..." : "Forecast table unavailable."}
          </div>
        )}
      </section>
    </div>
  );
}
