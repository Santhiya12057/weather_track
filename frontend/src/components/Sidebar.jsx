import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Navigation,
  BarChart3,
  CloudRainWind,
  Info,
  Truck,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/planner", label: "Route Planner", icon: Navigation },
  { to: "/analysis", label: "Route Analysis", icon: BarChart3 },
  { to: "/forecast", label: "Weather Forecast", icon: CloudRainWind },
  { to: "/about", label: "Safety Rules", icon: Info },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-navy-900 text-slate-100 flex flex-col border-r border-slate-800 transform transition-transform duration-200 ease-out lg:translate-x-0 lg:static lg:inset-auto ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center shadow-sm">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white leading-none">
                RouteWise
              </div>
              <div className="text-[11px] text-teal-300 font-medium mt-1 leading-none">
                Fleet Dispatch
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-navy-800"
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
          <span>RouteWise Console</span>
          <span className="text-teal-400 font-semibold">Live</span>
        </div>
      </aside>
    </>
  );
}
