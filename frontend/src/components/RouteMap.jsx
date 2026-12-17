import React, { useEffect, useMemo } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";
import { Layers, Maximize2 } from "lucide-react";
import CheckpointPopup from "./CheckpointPopup";
import WeatherHeatmap from "./WeatherHeatmap";
import { getRiskColor, getRouteColor } from "../utils/formatters";

function createEndpointIcon(label, bgClass) {
  return L.divIcon({
    className: "",
    html: `<div style="background:${bgClass};color:#fff;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;border:2px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,0.35);">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

const originIcon = createEndpointIcon("A", "#0b162c");
const destIcon = createEndpointIcon("B", "#0d9488");

function FitBoundsController({ routes, selectedRoute }) {
  const map = useMap();

  const bounds = useMemo(() => {
    const targetRoutes = selectedRoute ? [selectedRoute] : routes;
    const pts = [];
    targetRoutes?.forEach((r) => {
      const coords = r.geometry?.coordinates || [];
      coords.forEach(([lon, lat]) => pts.push([lat, lon]));
    });
    if (pts.length < 2) return null;
    return L.latLngBounds(pts);
  }, [routes, selectedRoute]);

  useEffect(() => {
    if (bounds) {
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 12 });
    }
  }, [map, bounds]);

  return null;
}

const LEGEND_ITEMS = [
  { label: "Low", color: "#16a34a" },
  { label: "Moderate", color: "#eab308" },
  { label: "High", color: "#f97316" },
  { label: "Severe", color: "#dc2626" },
  { label: "No Travel", color: "#7f1d1d" },
];

export default function RouteMap({
  routes = [],
  selectedRoute,
  onSelectRoute,
  showHeatmap = true,
  onToggleHeatmap,
  heightClass = "h-[460px] lg:h-[520px]",
}) {
  const defaultCenter = [39.8283, -98.5795];
  const originCoord = selectedRoute?.start_coords || routes[0]?.start_coords;
  const destCoord = selectedRoute?.end_coords || routes[0]?.end_coords;

  const handleFitAll = () => {
    // Triggered via key or FitBoundsController on selectedRoute; button kept cleanly in legend bar
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Corridor &amp; Weather Risk Map
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {onToggleHeatmap && (
            <button
              type="button"
              onClick={onToggleHeatmap}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                showHeatmap
                  ? "bg-teal-50 text-teal-800 border-teal-200"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Weather Heatmap: {showHeatmap ? "ON" : "OFF"}</span>
            </button>
          )}
        </div>
      </div>

      <div className={`relative w-full ${heightClass}`}>
        <MapContainer
          center={originCoord ? [originCoord.lat, originCoord.lon] : defaultCenter}
          zoom={originCoord ? 7 : 4}
          scrollWheelZoom={true}
          className="w-full h-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <FitBoundsController routes={routes} selectedRoute={selectedRoute} />

          {/* Unselected alternative routes rendered first */}
          {routes
            .filter((r) => r.id !== selectedRoute?.id)
            .map((route, idx) => {
              const positions = (route.geometry?.coordinates || []).map(([lon, lat]) => [lat, lon]);
              if (positions.length < 2) return null;
              return (
                <Polyline
                  key={route.id}
                  positions={positions}
                  pathOptions={{
                    color: getRouteColor(route.id, idx),
                    weight: 4,
                    opacity: 0.45,
                    dashArray: "6 6",
                  }}
                  eventHandlers={{
                    click: () => onSelectRoute?.(route.id),
                  }}
                />
              );
            })}

          {/* Selected route base line + weather heatmap corridor */}
          {selectedRoute && (
            <>
              {!showHeatmap && (
                <Polyline
                  positions={(selectedRoute.geometry?.coordinates || []).map(([lon, lat]) => [
                    lat,
                    lon,
                  ])}
                  pathOptions={{
                    color: getRouteColor(selectedRoute.id),
                    weight: 6,
                    opacity: 0.9,
                  }}
                />
              )}

              <WeatherHeatmap route={selectedRoute} enabled={showHeatmap} />

              {/* Checkpoint markers along selected route */}
              {selectedRoute.checkpoints?.map((cp) => {
                const riskLabel = cp.risk?.final_risk_label || "Unknown";
                const color = getRiskColor(riskLabel);
                return (
                  <CircleMarker
                    key={`cp-${selectedRoute.id}-${cp.checkpoint_number}`}
                    center={[cp.lat, cp.lon]}
                    radius={cp.is_origin || cp.is_destination ? 7 : 6}
                    pathOptions={{
                      color: "#ffffff",
                      weight: 2,
                      fillColor: color,
                      fillOpacity: 1,
                    }}
                  >
                    <Popup>
                      <CheckpointPopup checkpoint={cp} />
                    </Popup>
                  </CircleMarker>
                );
              })}
            </>
          )}

          {originCoord && (
            <Marker position={[originCoord.lat, originCoord.lon]} icon={originIcon}>
              <Popup>
                <div className="p-2.5 text-xs">
                  <div className="font-bold text-slate-900">Origin (A)</div>
                  <div className="text-slate-600 mt-0.5">
                    {originCoord.lat.toFixed(4)}, {originCoord.lon.toFixed(4)}
                  </div>
                </div>
              </Popup>
            </Marker>
          )}

          {destCoord && (
            <Marker position={[destCoord.lat, destCoord.lon]} icon={destIcon}>
              <Popup>
                <div className="p-2.5 text-xs">
                  <div className="font-bold text-slate-900">Destination (B)</div>
                  <div className="text-slate-600 mt-0.5">
                    {destCoord.lat.toFixed(4)}, {destCoord.lon.toFixed(4)}
                  </div>
                </div>
              </Popup>
            </Marker>
          )}
        </MapContainer>
      </div>

      {/* Risk & Route Legend Bar */}
      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-600">Risk Severity:</span>
          {LEGEND_ITEMS.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5 text-slate-700">
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {routes.map((r, idx) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRoute?.(r.id)}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium transition-colors ${
                r.id === selectedRoute?.id
                  ? "bg-white border-teal-500 text-slate-900 shadow-sm"
                  : "bg-transparent border-transparent text-slate-600 hover:bg-white"
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: getRouteColor(r.id, idx) }}
              />
              <span>{r.name.split(" (")[0]}</span>
            </button>
          ))}
          {selectedRoute && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Maximize2 className="w-3 h-3" />
              Auto-fitted
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
