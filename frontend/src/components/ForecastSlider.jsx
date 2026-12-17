import React from "react";
import { Clock, Flame, Loader2, AlertTriangle } from "lucide-react";
import { formatLocalDateTime } from "../utils/formatters";

const QUICK_OFFSETS = [0, 6, 12, 24, 36, 48];

export default function ForecastSlider({
  offsetHours,
  sliderMode,
  selectedTimestampLocal,
  timezoneAbbr,
  forecastWarning,
  loading,
  onChange,
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700">
            <Flame className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Forecast Timeline (0–48h)
          </h3>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs">
          <button
            type="button"
            onClick={() => onChange(offsetHours, "departure_offset")}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
              sliderMode === "departure_offset"
                ? "bg-white text-navy-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Departure +Xh (ETA)
          </button>
          <button
            type="button"
            onClick={() => onChange(offsetHours, "corridor_snapshot")}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
              sliderMode === "corridor_snapshot"
                ? "bg-white text-navy-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Corridor Snapshot
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex-1">
          <input
            type="range"
            min={0}
            max={48}
            step={1}
            value={offsetHours}
            aria-label="Forecast offset in hours (0 to 48)"
            onChange={(e) => onChange(Number(e.target.value), sliderMode)}
            className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-teal-600"
          />
          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5 tabular-nums">
            {QUICK_OFFSETS.map((hr) => (
              <button
                key={hr}
                type="button"
                onClick={() => onChange(hr, sliderMode)}
                className={`px-1.5 py-0.5 rounded transition-colors ${
                  offsetHours === hr
                    ? "bg-teal-600 text-white font-semibold"
                    : "hover:bg-slate-100 text-slate-600"
                }`}
              >
                +{hr}h
              </button>
            ))}
          </div>
        </div>

        <div className="sm:w-64 shrink-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-teal-600" />
              Offset: <strong className="text-slate-900 tabular-nums">+{offsetHours}h</strong>
            </span>
            {loading && <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin" />}
          </div>
          <div className="text-xs font-semibold text-slate-900 mt-1 tabular-nums">
            {selectedTimestampLocal
              ? formatLocalDateTime(selectedTimestampLocal, timezoneAbbr)
              : "Awaiting route calculation"}
          </div>
        </div>
      </div>

      {forecastWarning && (
        <div className="mt-3 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>{forecastWarning}</span>
        </div>
      )}
    </div>
  );
}
