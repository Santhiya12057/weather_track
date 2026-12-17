import React from "react";
import { Loader2, Route, CloudSun, ShieldCheck } from "lucide-react";

export default function LoadingState({ message = "Analyzing corridors and hourly weather forecasts..." }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
      <div className="flex flex-col items-center justify-center text-center max-w-md mx-auto">
        <div className="w-12 h-12 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 mb-4">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">{message}</h3>
        <p className="text-sm text-slate-500 mt-1.5">
          Geocoding locations, requesting OpenRouteService truck alternatives, interpolating checkpoints, and matching Open-Meteo hourly forecasts.
        </p>

        <div className="grid grid-cols-3 gap-3 w-full mt-6 text-xs text-slate-600">
          <div className="flex items-center justify-center gap-1.5 bg-slate-50 rounded-lg py-2 px-2.5 border border-slate-100">
            <Route className="w-3.5 h-3.5 text-teal-600" />
            <span>3 Routes</span>
          </div>
          <div className="flex items-center justify-center gap-1.5 bg-slate-50 rounded-lg py-2 px-2.5 border border-slate-100">
            <CloudSun className="w-3.5 h-3.5 text-teal-600" />
            <span>ETA Weather</span>
          </div>
          <div className="flex items-center justify-center gap-1.5 bg-slate-50 rounded-lg py-2 px-2.5 border border-slate-100">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Load Rules</span>
          </div>
        </div>
      </div>
    </div>
  );
}
