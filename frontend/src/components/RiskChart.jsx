import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { getRiskColor } from "../utils/formatters";

export default function RiskChart({ selectedRoute, routes = [] }) {
  const checkpointSeries = useMemo(() => {
    if (!selectedRoute?.checkpoints?.length) return [];
    return selectedRoute.checkpoints.map((cp) => ({
      mile: `${Math.round(cp.distance_from_origin_miles)} mi`,
      distance: cp.distance_from_origin_miles,
      checkpoint: `#${cp.checkpoint_number}`,
      wind_mph: cp.weather?.weather_available ? cp.weather.wind_mph : null,
      rain_in_hr: cp.weather?.weather_available ? cp.weather.rain_in_hr : null,
      snow_in_hr: cp.weather?.weather_available ? cp.weather.snow_in_hr : null,
      risk_score: cp.risk?.final_risk_score ?? null,
      risk_label: cp.risk?.final_risk_label || "Unknown",
    }));
  }, [selectedRoute]);

  const routeRiskMilesData = useMemo(() => {
    return routes.map((r) => {
      const rs = r.risk_summary || {};
      return {
        name: r.name.split(" (")[0],
        Low: rs.low_risk_miles || 0,
        Moderate: rs.moderate_risk_miles || 0,
        High: rs.high_risk_miles || 0,
        Severe: rs.severe_risk_miles || 0,
        "No Travel": rs.no_travel_miles || 0,
      };
    });
  }, [routes]);

  const checkpointDistribution = useMemo(() => {
    if (!selectedRoute?.checkpoints?.length) return [];
    const counts = {
      Low: 0,
      Moderate: 0,
      High: 0,
      Severe: 0,
      "No Travel": 0,
    };
    selectedRoute.checkpoints.forEach((cp) => {
      const label = cp.risk?.final_risk_label;
      if (label && Object.prototype.hasOwnProperty.call(counts, label)) {
        counts[label] += 1;
      }
    });
    return Object.entries(counts).map(([category, count]) => ({
      category,
      count,
      fill: getRiskColor(category),
    }));
  }, [selectedRoute]);

  if (!selectedRoute) return null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Wind Speed Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Wind Speed — {selectedRoute.name.split(" (")[0]} (mph)
          </h3>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={checkpointSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="mile" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} unit=" mph" />
              <Tooltip
                formatter={(v) => (v !== null ? [`${v} mph`, "Wind Speed"] : ["Unavailable", "Wind Speed"])}
              />
              <Area
                type="monotone"
                dataKey="wind_mph"
                stroke="#0284c7"
                fill="#bae6fd"
                strokeWidth={2}
                connectNulls={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Rainfall & Snowfall Charts */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Precipitation &amp; Snowfall (in/hr)
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="h-52">
            <div className="text-[11px] font-semibold text-slate-600 mb-1">Rainfall (in/hr)</div>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={checkpointSeries} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="checkpoint" tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip
                  formatter={(v) => (v !== null ? [`${v} in/hr`, "Rainfall"] : ["Unavailable", "Rainfall"])}
                />
                <Bar dataKey="rain_in_hr" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="h-52">
            <div className="text-[11px] font-semibold text-slate-600 mb-1">Snowfall (in/hr)</div>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={checkpointSeries} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="checkpoint" tick={{ fontSize: 10, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} />
                <Tooltip
                  formatter={(v) => (v !== null ? [`${v} in/hr`, "Snowfall"] : ["Unavailable", "Snowfall"])}
                />
                <Bar dataKey="snow_in_hr" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Distance Covered by Risk Category Across Routes */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900">Risk Miles by Route</h3>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={routeRiskMilesData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 11, fill: "#64748b" }} unit=" mi" />
              <Tooltip />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="Low" stackId="a" fill="#16a34a" />
              <Bar dataKey="Moderate" stackId="a" fill="#eab308" />
              <Bar dataKey="High" stackId="a" fill="#f97316" />
              <Bar dataKey="Severe" stackId="a" fill="#dc2626" />
              <Bar dataKey="No Travel" stackId="a" fill="#7f1d1d" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Checkpoint Risk Distribution */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Checkpoint Risk Breakdown ({selectedRoute.name.split(" (")[0]})
          </h3>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={checkpointDistribution} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="category" tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
              <Tooltip formatter={(v) => [`${v} checkpoints`, "Count"]} />
              <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                {checkpointDistribution.map((entry) => (
                  <Cell key={entry.category} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
