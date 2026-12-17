import React, { useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Loader2 } from "lucide-react";
import ErrorBoundary from "./components/ErrorBoundary";
import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { RouteAnalysisProvider } from "./hooks/useRouteAnalysis";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import RoutePlannerPage from "./pages/RoutePlannerPage";
import RouteAnalysisPage from "./pages/RouteAnalysisPage";
import WeatherForecastPage from "./pages/WeatherForecastPage";
import About from "./pages/About";

function AppShell() {
  const { isAuthenticated, initializing } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (initializing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  return (
    <RouteAnalysisProvider>
      <div className="min-h-screen flex bg-slate-50 text-slate-900">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div className="flex-1 flex flex-col min-w-0">
          <Header onOpenSidebar={() => setSidebarOpen(true)} />

          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/planner" element={<RoutePlannerPage />} />
              <Route path="/analysis" element={<RouteAnalysisPage />} />
              <Route path="/forecast" element={<WeatherForecastPage />} />
              <Route path="/about" element={<About />} />
            </Routes>
          </main>
        </div>
      </div>
    </RouteAnalysisProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
