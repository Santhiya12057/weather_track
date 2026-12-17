import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeRoutes,
  extractApiError,
  fetchConfig,
  fetchForecastSlice,
  fetchHealth,
} from "../services/api";
import { getDefaultDepartureInputs } from "../utils/formatters";

const RouteAnalysisContext = createContext(null);

export function RouteAnalysisProvider({ children }) {
  const defaults = useMemo(() => getDefaultDepartureInputs(), []);

  const [formState, setFormState] = useState({
    origin: "",
    destination: "",
    originCoords: null,
    destinationCoords: null,
    departureDate: defaults.date,
    departureTime: defaults.time,
    loadWeight: "35000",
    samplingInterval: 25,
  });

  const [analysis, setAnalysis] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [forecastOffsetHours, setForecastOffsetHours] = useState(0);
  const [sliderMode, setSliderMode] = useState("departure_offset");
  const [showHeatmap, setShowHeatmap] = useState(true);

  const [loading, setLoading] = useState(false);
  const [sliderLoading, setSliderLoading] = useState(false);
  const [error, setError] = useState(null);
  const [backendStatus, setBackendStatus] = useState({
    checked: false,
    online: true,
    orsConfigured: true,
  });

  const sliderTimerRef = useRef(null);
  const lastSubmittedPayloadRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchHealth(), fetchConfig()])
      .then(([health]) => {
        if (!active) return;
        setBackendStatus({
          checked: true,
          online: health?.status === "ok",
          orsConfigured: Boolean(health?.ors_configured),
        });
      })
      .catch(() => {
        if (!active) return;
        setBackendStatus({
          checked: true,
          online: false,
          orsConfigured: false,
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const submitAnalysis = useCallback(async (overrideForm = null) => {
    const activeForm = overrideForm || formState;
    const departureDatetime = `${activeForm.departureDate}T${activeForm.departureTime}:00`;
    const payload = {
      origin: activeForm.origin.trim(),
      destination: activeForm.destination.trim(),
      departure_datetime: departureDatetime,
      load_weight: Number(activeForm.loadWeight),
      sampling_interval: Number(activeForm.samplingInterval),
      forecast_offset_hours: 0,
      slider_mode: sliderMode,
      origin_coords: activeForm.originCoords || null,
      destination_coords: activeForm.destinationCoords || null,
    };

    lastSubmittedPayloadRef.current = payload;
    setLoading(true);
    setError(null);
    setForecastOffsetHours(0);

    try {
      const result = await analyzeRoutes(payload);
      setAnalysis(result);
      const defaultSelected =
        result.recommended_route_id || result.routes?.[0]?.id || null;
      setSelectedRouteId(defaultSelected);
      setBackendStatus((prev) => ({ ...prev, online: true, orsConfigured: true }));
      return result;
    } catch (err) {
      const parsed = extractApiError(err);
      setError(parsed);
      if (parsed.code === "missing_credentials" || parsed.code === "invalid_ors_credentials") {
        setBackendStatus((prev) => ({ ...prev, orsConfigured: false }));
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [formState, sliderMode]);

  const updateForecastSlice = useCallback(
    (newOffset, newMode = sliderMode) => {
      setForecastOffsetHours(newOffset);
      setSliderMode(newMode);

      if (!analysis?.analysis_id) return;

      if (sliderTimerRef.current) {
        clearTimeout(sliderTimerRef.current);
      }

      sliderTimerRef.current = setTimeout(async () => {
        setSliderLoading(true);
        try {
          const updated = await fetchForecastSlice({
            analysis_id: analysis.analysis_id,
            forecast_offset_hours: newOffset,
            slider_mode: newMode,
          });
          setAnalysis(updated);
          setSelectedRouteId((prevId) => {
            if (updated.routes?.some((r) => r.id === prevId)) return prevId;
            return updated.recommended_route_id || updated.routes?.[0]?.id || null;
          });
          setError(null);
        } catch (err) {
          const parsed = extractApiError(err);
          // If backend cache expired, fall back transparently to /routes/analyze/
          if (parsed.code === "analysis_expired" && lastSubmittedPayloadRef.current) {
            try {
              const refreshed = await analyzeRoutes({
                ...lastSubmittedPayloadRef.current,
                forecast_offset_hours: newOffset,
                slider_mode: newMode,
              });
              setAnalysis(refreshed);
              setError(null);
            } catch (reErr) {
              setError(extractApiError(reErr));
            }
          } else {
            setError(parsed);
          }
        } finally {
          setSliderLoading(false);
        }
      }, 140);
    },
    [analysis?.analysis_id, sliderMode]
  );

  const selectedRoute = useMemo(() => {
    if (!analysis?.routes?.length) return null;
    return (
      analysis.routes.find((r) => r.id === selectedRouteId) ||
      analysis.routes.find((r) => r.id === analysis.recommended_route_id) ||
      analysis.routes[0]
    );
  }, [analysis, selectedRouteId]);

  const value = {
    formState,
    setFormState,
    analysis,
    selectedRoute,
    selectedRouteId,
    setSelectedRouteId,
    forecastOffsetHours,
    sliderMode,
    showHeatmap,
    setShowHeatmap,
    loading,
    sliderLoading,
    error,
    setError,
    backendStatus,
    submitAnalysis,
    updateForecastSlice,
  };

  return React.createElement(
    RouteAnalysisContext.Provider,
    { value },
    children
  );
}

export function useRouteAnalysis() {
  const ctx = useContext(RouteAnalysisContext);
  if (!ctx) {
    throw new Error("useRouteAnalysis must be used inside RouteAnalysisProvider");
  }
  return ctx;
}
