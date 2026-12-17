import React from "react";
import { AlertCircle, KeyRound, X } from "lucide-react";

export default function ErrorMessage({ error, onDismiss }) {
  if (!error) return null;

  const isCredentialError =
    error.code === "missing_credentials" || error.code === "invalid_ors_credentials";

  return (
    <div
      role="alert"
      className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-red-900 shadow-sm"
    >
      <div className="mt-0.5 shrink-0 text-red-600">
        {isCredentialError ? <KeyRound className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
      </div>
      <div className="flex-1 min-w-0 text-sm">
        <p className="font-semibold">
          {isCredentialError ? "OpenRouteService API Key Required" : "Route Analysis Error"}
        </p>
        <p className="mt-0.5 text-red-800">{error.message}</p>
        {isCredentialError && (
          <div className="mt-2 bg-white/80 border border-red-200 rounded-lg p-2.5 text-xs text-slate-700">
            Set <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">ORS_API_KEY</code> in{" "}
            <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">backend/.env</code> (copy from{" "}
            <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">backend/.env.example</code>) and restart the Django server.
          </div>
        )}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="text-red-500 hover:text-red-700 p-1 rounded-lg hover:bg-red-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
