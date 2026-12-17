import React from "react";
import { BarChart3 } from "lucide-react";
import { Link } from "react-router-dom";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";
import RouteComparison from "../components/RouteComparison";
import RiskChart from "../components/RiskChart";
import RouteCard from "../components/RouteCard";

export default function RouteAnalysisPage() {
  const { analysis, selectedRoute, setSelectedRouteId } = useRouteAnalysis();

  if (!analysis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-sm">
        <BarChart3 className="w-10 h-10 text-teal-600 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900">No Route Analysis Loaded</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Calculate routes from Overview or Route Planner first to inspect detailed wind, precipitation, and risk-mile analytics.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center px-4 py-2 rounded-lg bg-navy-900 text-white text-sm font-medium hover:bg-navy-800"
        >
          Go to Route Overview
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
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

      <RouteComparison
        routes={analysis.routes}
        selectedRouteId={selectedRoute?.id}
        onSelectRoute={setSelectedRouteId}
      />

      <RiskChart selectedRoute={selectedRoute} routes={analysis.routes} />
    </div>
  );
}
