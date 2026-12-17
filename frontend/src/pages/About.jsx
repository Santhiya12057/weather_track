import React from "react";
import { ShieldCheck, Wind, CloudRain, Snowflake, Scale, Compass } from "lucide-react";

export default function About() {
  return (
    <div className="space-y-6 max-w-5xl">
      <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-navy-900 text-white flex items-center justify-center">
            <Compass className="w-5 h-5 text-teal-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Safety &amp; Risk Methodology</h2>
            <p className="text-xs text-slate-500">Weather and Gross Load Evaluation Rules</p>
          </div>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          RouteWise evaluates truck corridors using heavy-goods-vehicle routing, arrival-time hourly
          weather telemetry, and gross load weight wind thresholds.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm mb-3">
            <Wind className="w-4 h-4 text-sky-600" />
            Wind Speed Thresholds
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li><strong className="text-emerald-700">Low:</strong> &lt; 25 mph</li>
            <li><strong className="text-yellow-700">Moderate:</strong> 25 to &lt; 35 mph</li>
            <li><strong className="text-orange-700">High:</strong> 35 to &lt; 45 mph</li>
            <li><strong className="text-red-700">Severe:</strong> 45 to &lt; 55 mph</li>
            <li><strong className="text-red-950">No Travel:</strong> ≥ 55 mph</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm mb-3">
            <CloudRain className="w-4 h-4 text-blue-600" />
            Rainfall Thresholds
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li><strong className="text-emerald-700">Low:</strong> &lt; 0.10 in/hr</li>
            <li><strong className="text-yellow-700">Moderate:</strong> 0.10 to &lt; 0.25 in/hr</li>
            <li><strong className="text-orange-700">High:</strong> 0.25 to &lt; 0.50 in/hr</li>
            <li><strong className="text-red-700">Severe:</strong> 0.50 to 1.00 in/hr</li>
            <li><strong className="text-red-950">No Travel:</strong> &gt; 1.00 in/hr</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm mb-3">
            <Snowflake className="w-4 h-4 text-indigo-600" />
            Snowfall Thresholds
          </div>
          <ul className="text-xs text-slate-600 space-y-1.5">
            <li><strong className="text-emerald-700">Low:</strong> &lt; 0.5 in/hr</li>
            <li><strong className="text-yellow-700">Moderate:</strong> 0.5 to &lt; 1.0 in/hr</li>
            <li><strong className="text-orange-700">High:</strong> 1.0 to &lt; 2.0 in/hr</li>
            <li><strong className="text-red-700">Severe:</strong> 2.0 to 3.0 in/hr</li>
            <li><strong className="text-red-950">No Travel:</strong> &gt; 3.0 in/hr</li>
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm mb-2.5">
            <Scale className="w-4 h-4 text-teal-600" />
            Load-Adjusted Risk Rules
          </div>
          <ul className="text-xs text-slate-600 space-y-2 leading-relaxed">
            <li>• Wind ≥ 55 mph results in <strong>No Travel</strong> regardless of load weight.</li>
            <li>• Wind 45–54 mph combined with load weight <strong>&gt; 30,000 lb</strong> escalates to <strong>No Travel</strong>.</li>
            <li>• Wind 35–44 mph combined with load weight <strong>&gt; 40,000 lb</strong> escalates to <strong>Severe</strong>.</li>
          </ul>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm mb-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            Recommendation Priority Order
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside">
            <li>Exclude any route with No-Travel segments if a safe route exists.</li>
            <li>Fewest Severe-risk miles.</li>
            <li>Fewest High-risk miles.</li>
            <li>Lowest distance-weighted average risk score.</li>
            <li>Shortest estimated travel duration.</li>
          </ol>
        </section>
      </div>
    </div>
  );
}
