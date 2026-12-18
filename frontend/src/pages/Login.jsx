import React, { useState } from "react";
import { Truck, Lock, Mail, User, ArrowRight, ShieldCheck, Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register" && !name.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Email and password are required.");
      return;
    }
    if (mode === "register" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    const res =
      mode === "login"
        ? await signIn(email.trim(), password)
        : await signUp(name.trim(), email.trim(), password);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Authentication failed.");
    }
  };

  const handleDemoSignIn = async () => {
    setError("");
    setSubmitting(true);
    const res = await signIn("dispatch@routewise.io", "RouteWise2026!");
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Demo sign-in failed.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-5/12 bg-navy-900 text-white p-8 sm:p-12 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center shadow-sm">
            <Truck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight leading-none">RouteWise</div>
            <div className="text-xs text-teal-300 mt-1">Weather-Aware Truck Routing</div>
          </div>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white leading-snug">
            Safer freight dispatch through real-time corridor risk intelligence.
          </h1>
          <div className="mt-6 space-y-3 text-sm text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
              <span>Multi-corridor HGV route evaluation</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
              <span>ETA-matched wind, rain &amp; snow telemetry</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0" />
              <span>Load-adjusted safety thresholds &amp; 48h timeline</span>
            </div>
          </div>
        </div>

        <div className="text-xs text-slate-400">RouteWise Fleet Operations</div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-7 sm:p-8">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {mode === "login" ? "Sign in" : "Create account"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {mode === "login" ? "Access dispatch routing console" : "Register fleet dispatcher profile"}
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="dispatch@routewise.io"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimum 6 characters" : "••••••••"}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:bg-slate-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {mode === "login" && (
            <div className="mt-4 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={submitting}
                onClick={handleDemoSignIn}
                className="w-full py-2 px-4 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-semibold transition-colors"
              >
                Quick Sign In — Demo Dispatcher (dispatch@routewise.io)
              </button>
            </div>
          )}

          <div className="mt-5 text-center text-xs text-slate-500">
            {mode === "login" ? (
              <>
                New dispatcher?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setMode("register");
                  }}
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Create account
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setMode("login");
                  }}
                  className="font-semibold text-teal-700 hover:text-teal-800"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
