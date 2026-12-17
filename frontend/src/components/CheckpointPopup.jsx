import React from "react";
import { Wind, CloudRain, Snowflake, Clock, MapPin, ShieldAlert } from "lucide-react";
import { formatLocalDateTime, formatMiles, getRiskBadgeClass } from "../utils/formatters";

export default function CheckpointPopup({ checkpoint }) {
  const weather = checkpoint.weather || {};
  const risk = checkpoint.risk || {};
  const available = Boolean(weather.weather_available);

  return (
    <div className="p-3.5 text-xs text-slate-800 w-64">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
        <div>
          <div className="font-bold text-slate-900 text-sm">
            Checkpoint #{checkpoint.checkpoint_number}
            {checkpoint.is_origin ? " (Origin)" : checkpoint.is_destination ? " (Destination)" : ""}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {formatMiles(checkpoint.distance_from_origin_miles)} from origin
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${getRiskBadgeClass(
            risk.final_risk_label
          )}`}
        >
          {risk.final_risk_label || "Unknown"}
        </span>
      </div>

      <div className="mt-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-teal-600" />
            ETA
          </span>
          <span className="font-medium text-slate-900 tabular-nums">
            {formatLocalDateTime(
              checkpoint.local_arrival_time || checkpoint.estimated_arrival_iso,
              checkpoint.timezone_abbr
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 text-slate-600">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            Coordinates
          </span>
          <span className="font-mono text-[11px] text-slate-700">
            {checkpoint.lat.toFixed(4)}, {checkpoint.lon.toFixed(4)}
          </span>
        </div>
      </div>

      {available ? (
        <>
          <div className="grid grid-cols-3 gap-1.5 mt-3 pt-2.5 border-t border-slate-100 text-center">
            <div className="bg-slate-50 rounded-md p-1.5 border border-slate-100">
              <Wind className="w-3.5 h-3.5 text-sky-600 mx-auto" />
              <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                {weather.wind_mph}
              </div>
              <div className="text-[10px] text-slate-500">mph</div>
            </div>
            <div className="bg-slate-50 rounded-md p-1.5 border border-slate-100">
              <CloudRain className="w-3.5 h-3.5 text-blue-600 mx-auto" />
              <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                {weather.rain_in_hr}
              </div>
              <div className="text-[10px] text-slate-500">in/hr</div>
            </div>
            <div className="bg-slate-50 rounded-md p-1.5 border border-slate-100">
              <Snowflake className="w-3.5 h-3.5 text-indigo-500 mx-auto" />
              <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                {weather.snow_in_hr}
              </div>
              <div className="text-[10px] text-slate-500">in/hr</div>
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Weather Risk</span>
              <span className="font-semibold text-slate-800">{risk.weather_risk_label}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Load-Adjusted Risk</span>
              <span className="font-bold text-slate-900">{risk.final_risk_label}</span>
            </div>
            {risk.load_rule_triggered && (
              <div className="mt-1.5 p-1.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-1">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                <span>{risk.load_rule_triggered}</span>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="mt-3 p-2 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
          Forecast unavailable for this arrival hour: {weather.reason || "Outside forecast horizon."}
        </div>
      )}
    </div>
  );
}
