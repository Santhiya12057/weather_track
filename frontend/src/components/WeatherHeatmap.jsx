import React from "react";
import { CircleMarker, Polyline } from "react-leaflet";
import { getRiskColor } from "../utils/formatters";

export default function WeatherHeatmap({ route, enabled = true }) {
  if (!enabled || !route?.checkpoints?.length) return null;

  return (
    <>
      {route.checkpoints.map((cp) => {
        const seg = cp.segment_geometry;
        const riskLabel = cp.risk?.final_risk_label || "Unknown";
        const color = getRiskColor(riskLabel);
        const riskScore = cp.risk?.final_risk_score || 0;

        return (
          <React.Fragment key={`heat-${route.id}-${cp.checkpoint_number}`}>
            {Array.isArray(seg) && seg.length >= 2 && (
              <>
                {/* Wide translucent heat corridor glow */}
                <Polyline
                  positions={seg}
                  pathOptions={{
                    color,
                    weight: riskScore >= 4 ? 22 : riskScore >= 3 ? 18 : 14,
                    opacity: riskScore >= 3 ? 0.34 : 0.22,
                    lineCap: "round",
                    lineJoin: "round",
                    interactive: false,
                  }}
                />
                {/* Crisp risk-classified corridor segment */}
                <Polyline
                  positions={seg}
                  pathOptions={{
                    color,
                    weight: 5,
                    opacity: 0.92,
                    lineCap: "round",
                    lineJoin: "round",
                    interactive: false,
                  }}
                />
              </>
            )}

            {riskScore >= 2 && (
              <CircleMarker
                center={[cp.lat, cp.lon]}
                radius={riskScore >= 4 ? 18 : riskScore === 3 ? 14 : 11}
                pathOptions={{
                  color: "transparent",
                  fillColor: color,
                  fillOpacity: riskScore >= 4 ? 0.28 : 0.18,
                  interactive: false,
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}
