import React from "react";
import { Menu, Calendar, CloudSun, ShieldAlert, ShieldCheck, UserCircle2, Truck, LogOut } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";
import { getRiskBadgeClass } from "../utils/formatters";

export default function Header({ onOpenSidebar }) {
  const { user, signOut } = useAuth();
  const { analysis, selectedRoute, backendStatus } = useRouteAnalysis();

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  const weatherBadgeLabel = analysis
    ? analysis.all_routes_unsafe
      ? "No Travel"
      : selectedRoute?.risk_summary?.max_risk_label || "Evaluated"
    : "Standby";

  const badgeStyle = analysis
    ? analysis.all_routes_unsafe
      ? getRiskBadgeClass("No Travel")
      : getRiskBadgeClass(selectedRoute?.risk_summary?.max_risk_label)
    : "bg-slate-100 text-slate-700 border-slate-200";

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 lg:hidden">
          <div className="w-8 h-8 rounded-lg bg-navy-900 flex items-center justify-center text-white">
            <Truck className="w-4 h-4" />
          </div>
        </div>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">RouteWise</h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate">
            Weather-Aware Truck Routing
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 sm:gap-3.5">
        <div className="hidden md:flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-500" />
          <span>{todayLabel}</span>
        </div>

        <div
          className={`flex items-center gap-1.5 text-xs font-semibold border rounded-lg px-2.5 py-1.5 ${badgeStyle}`}
        >
          {analysis?.all_routes_unsafe ? (
            <ShieldAlert className="w-3.5 h-3.5" />
          ) : analysis ? (
            <ShieldCheck className="w-3.5 h-3.5" />
          ) : (
            <CloudSun className="w-3.5 h-3.5" />
          )}
          <span>{weatherBadgeLabel}</span>
        </div>

        {backendStatus.checked && !backendStatus.online && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200">
            API Offline
          </span>
        )}

        <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
          <UserCircle2 className="w-7 h-7 text-navy-800 shrink-0" />
          <div className="hidden sm:block leading-tight">
            <div className="text-xs font-semibold text-slate-900">{user?.name || "Dispatcher"}</div>
            <div className="text-[11px] text-slate-500">{user?.role || "Fleet Operations"}</div>
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Sign out"
            className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
