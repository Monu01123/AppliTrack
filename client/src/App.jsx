// src/App.jsx
import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { JobDrawerOutlet } from "./components/JobDrawer";

// Create QueryClient instance with sensible default caching properties
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes fresh data
      refetchOnWindowFocus: false,
    },
  },
});

// Lazy load pages for automatic route-level code splitting
const AuthPage        = lazy(() => import("./pages/AuthPage").then((m)        => ({ default: m.AuthPage })));
const DashboardPage   = lazy(() => import("./pages/DashboardPage").then((m)   => ({ default: m.DashboardPage })));
const LandingPage     = lazy(() => import("./pages/LandingPage").then((m)     => ({ default: m.LandingPage })));
const AnalyticsPage   = lazy(() => import("./pages/AnalyticsPage").then((m)   => ({ default: m.AnalyticsPage })));
const RemindersPage   = lazy(() => import("./pages/RemindersPage").then((m)   => ({ default: m.RemindersPage })));
const ResumesPage     = lazy(() => import("./pages/ResumesPage").then((m)     => ({ default: m.ResumesPage })));
const AutofillProfilePage = lazy(() => import("./pages/AutofillProfilePage").then((m) => ({ default: m.AutofillProfilePage })));
const PublicProfilePage = lazy(() => import("./pages/PublicProfilePage").then((m) => ({ default: m.PublicProfilePage })));
const ApplicationsPage  = lazy(() => import("./pages/ApplicationsPage").then((m)  => ({ default: m.ApplicationsPage })));
const AdminPage         = lazy(() => import("./pages/AdminPage").then((m)         => ({ default: m.AdminPage })));
const TodayPage = lazy(() => import("./pages/TodayPage").then((m) => ({ default: m.TodayPage })));
const InterviewCalendarPage = lazy(() => import("./pages/InterviewCalendarPage").then((m) => ({ default: m.InterviewCalendarPage })));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="cork-spinner" />
  </div>
);

function RouteFrame({ children }) {
  const { pathname } = useLocation();
  return <div key={pathname} className="hireiq-route-frame">{children}</div>;
}

function HomePage() {
  const { user } = useAuth();
  return user ? <DashboardPage /> : <LandingPage />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <GoogleOAuthProvider clientId="222026984237-3cjjgs9mtegcf8fjo2rlb5vfkqsmc7no.apps.googleusercontent.com">
        <AuthProvider>
          <BrowserRouter>
          <ErrorBoundary>
          {/* Top-nav layout: navbar stacks on top, content fills below */}
          <div className="min-h-screen flex flex-col" style={{ background: "var(--wall)" }}>
            <Navbar />
            <main className="flex-1 min-w-0">
              <Suspense fallback={<PageLoader />}>
                <RouteFrame>
                <Routes>
                  <Route path="/auth" element={<AuthPage />} />
                  <Route path="/p/:slugOrId" element={<PublicProfilePage />} />
                  <Route path="/hireiq-secret-admin" element={<AdminPage />} />
                  <Route path="/today" element={<ProtectedRoute><TodayPage /></ProtectedRoute>} />
                  <Route path="/calendar" element={<ProtectedRoute><InterviewCalendarPage /></ProtectedRoute>} />
                  <Route path="/" element={<HomePage />} />
                  <Route
                    path="/applications"
                    element={
                      <ProtectedRoute>
                        <ApplicationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute>
                        <AnalyticsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/reminders"
                    element={
                      <ProtectedRoute>
                        <RemindersPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/resumes"
                    element={
                      <ProtectedRoute>
                        <ResumesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/autofill-profile"
                    element={
                      <ProtectedRoute>
                        <AutofillProfilePage />
                      </ProtectedRoute>
                    }
                  />
                </Routes>
                </RouteFrame>
                <JobDrawerOutlet />
              </Suspense>
            </main>
          </div>
        </ErrorBoundary>
        </BrowserRouter>
      </AuthProvider>
      </GoogleOAuthProvider>
    </QueryClientProvider>
  );
}

export default App;
