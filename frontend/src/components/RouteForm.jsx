import React, { useEffect, useRef, useState } from "react";
import {
  MapPin,
  ArrowLeftRight,
  Calendar,
  Clock,
  Weight,
  Gauge,
  Navigation,
  Loader2,
} from "lucide-react";
import { searchLocations } from "../services/api";
import { useRouteAnalysis } from "../hooks/useRouteAnalysis";

function LocationAutocompleteInput({
  id,
  label,
  value,
  placeholder,
  onChangeText,
  onSelectSuggestion,
  error,
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const wrapperRef = useRef(null);
  const debounceRef = useRef(null);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const items = await searchLocations(q);
        setSuggestions(items);
        setOpen(items.length > 0);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value]);

  const handleSelect = (item) => {
    skipNextFetchRef.current = true;
    setOpen(false);
    setSuggestions([]);
    onSelectSuggestion(item);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChangeText(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className={`w-full pl-9 pr-8 py-2.5 text-sm bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 transition-colors ${
            error ? "border-red-400" : "border-slate-300"
          }`}
        />
        {searching && (
          <Loader2 className="w-4 h-4 text-teal-600 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}

      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100"
        >
          {suggestions.map((item, idx) => (
            <li key={`${item.place_id || idx}`}>
              <button
                type="button"
                onClick={() => handleSelect(item)}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-teal-50 hover:text-teal-900 flex items-start gap-2 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                <span className="line-clamp-2">{item.display_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PRESET_CORRIDORS = [
  { origin: "New York, NY", destination: "Washington, DC" },
  { origin: "Chicago, IL", destination: "St. Louis, MO" },
  { origin: "Denver, CO", destination: "Cheyenne, WY" },
];

export default function RouteForm({ compact = false }) {
  const { formState, setFormState, submitAnalysis, loading } = useRouteAnalysis();
  const [fieldErrors, setFieldErrors] = useState({});

  const updateField = (patch) => {
    setFormState((prev) => ({ ...prev, ...patch }));
  };

  const handleSwap = () => {
    setFieldErrors({});
    setFormState((prev) => ({
      ...prev,
      origin: prev.destination,
      destination: prev.origin,
      originCoords: prev.destinationCoords,
      destinationCoords: prev.originCoords,
    }));
  };

  const validate = () => {
    const errs = {};
    const origin = formState.origin.trim();
    const dest = formState.destination.trim();

    if (!origin) errs.origin = "Origin location is required.";
    if (!dest) errs.destination = "Destination location is required.";
    if (origin && dest && origin.toLowerCase() === dest.toLowerCase()) {
      errs.destination = "Destination must differ from origin.";
    }

    if (!formState.departureDate || !formState.departureTime) {
      errs.departureDate = "Valid departure date and time are required.";
    } else {
      const parsed = new Date(`${formState.departureDate}T${formState.departureTime}:00`);
      if (Number.isNaN(parsed.getTime())) {
        errs.departureDate = "Invalid departure date/time.";
      }
    }

    const weight = Number(formState.loadWeight);
    if (!formState.loadWeight || Number.isNaN(weight) || weight <= 0) {
      errs.loadWeight = "Enter a positive truck load weight (lb).";
    } else if (weight > 200000) {
      errs.loadWeight = "Weight cannot exceed 200,000 lb.";
    }

    if (![10, 25, 50].includes(Number(formState.samplingInterval))) {
      errs.samplingInterval = "Select 10, 25, or 50 miles.";
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    await submitAnalysis();
  };

  const applyPreset = (preset) => {
    setFieldErrors({});
    updateField({
      origin: preset.origin,
      destination: preset.destination,
      originCoords: null,
      destinationCoords: null,
    });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-semibold text-slate-900">Route Parameters</h2>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_CORRIDORS.map((p) => (
            <button
              key={`${p.origin}-${p.destination}`}
              type="button"
              onClick={() => applyPreset(p)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-md bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-800 border border-slate-200 transition-colors"
            >
              {p.origin.split(",")[0]} → {p.destination.split(",")[0]}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
          {/* Origin */}
          <div className="md:col-span-5">
            <LocationAutocompleteInput
              id="origin-input"
              label="Origin Location"
              value={formState.origin}
              placeholder="e.g. New York, NY"
              onChangeText={(text) => {
                setFieldErrors((prev) => ({ ...prev, origin: undefined }));
                updateField({ origin: text, originCoords: null });
              }}
              onSelectSuggestion={(item) => {
                setFieldErrors((prev) => ({ ...prev, origin: undefined }));
                updateField({
                  origin: item.display_name,
                  originCoords: {
                    lat: item.lat,
                    lon: item.lon,
                    display_name: item.display_name,
                  },
                });
              }}
              error={fieldErrors.origin}
            />
          </div>

          {/* Swap button */}
          <div className="md:col-span-1 flex md:justify-center md:pt-6">
            <button
              type="button"
              onClick={handleSwap}
              title="Swap origin and destination"
              aria-label="Swap origin and destination"
              className="w-full md:w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* Destination */}
          <div className="md:col-span-6">
            <LocationAutocompleteInput
              id="destination-input"
              label="Destination Location"
              value={formState.destination}
              placeholder="e.g. Washington, DC"
              onChangeText={(text) => {
                setFieldErrors((prev) => ({ ...prev, destination: undefined }));
                updateField({ destination: text, destinationCoords: null });
              }}
              onSelectSuggestion={(item) => {
                setFieldErrors((prev) => ({ ...prev, destination: undefined }));
                updateField({
                  destination: item.display_name,
                  destinationCoords: {
                    lat: item.lat,
                    lon: item.lon,
                    display_name: item.display_name,
                  },
                });
              }}
              error={fieldErrors.destination}
            />
          </div>

          {/* Departure Date */}
          <div className="md:col-span-3">
            <label htmlFor="departure-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Departure Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="departure-date"
                type="date"
                value={formState.departureDate}
                onChange={(e) => {
                  setFieldErrors((prev) => ({ ...prev, departureDate: undefined }));
                  updateField({ departureDate: e.target.value });
                }}
                className={`w-full pl-9 pr-2.5 py-2.5 text-sm bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 ${
                  fieldErrors.departureDate ? "border-red-400" : "border-slate-300"
                }`}
              />
            </div>
            {fieldErrors.departureDate && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors.departureDate}</p>
            )}
          </div>

          {/* Departure Time */}
          <div className="md:col-span-2">
            <label htmlFor="departure-time" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Departure Time
            </label>
            <div className="relative">
              <Clock className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="departure-time"
                type="time"
                value={formState.departureTime}
                onChange={(e) => {
                  setFieldErrors((prev) => ({ ...prev, departureDate: undefined }));
                  updateField({ departureTime: e.target.value });
                }}
                className="w-full pl-8 pr-2 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              />
            </div>
          </div>

          {/* Load Weight */}
          <div className="md:col-span-3">
            <label htmlFor="load-weight" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Load Weight (lb)
            </label>
            <div className="relative">
              <Weight className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="load-weight"
                type="number"
                min="1"
                step="500"
                value={formState.loadWeight}
                onChange={(e) => {
                  setFieldErrors((prev) => ({ ...prev, loadWeight: undefined }));
                  updateField({ loadWeight: e.target.value });
                }}
                placeholder="35000"
                className={`w-full pl-9 pr-10 py-2.5 text-sm tabular-nums bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 ${
                  fieldErrors.loadWeight ? "border-red-400" : "border-slate-300"
                }`}
              />
              <span className="text-xs font-medium text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                lb
              </span>
            </div>
            {fieldErrors.loadWeight && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors.loadWeight}</p>
            )}
          </div>

          {/* Sampling Interval */}
          <div className="md:col-span-2">
            <label htmlFor="sampling-interval" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Weather Interval
            </label>
            <div className="relative">
              <Gauge className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="sampling-interval"
                value={formState.samplingInterval}
                onChange={(e) => updateField({ samplingInterval: Number(e.target.value) })}
                className="w-full pl-8 pr-2 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
              >
                <option value={10}>10 miles</option>
                <option value={25}>25 miles</option>
                <option value={50}>50 miles</option>
              </select>
            </div>
          </div>

          {/* Submit */}
          <div className="md:col-span-2 md:pt-6">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-3 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:bg-slate-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-sm transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Navigation className="w-4 h-4 text-teal-400" />
                  <span>Calculate Routes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
