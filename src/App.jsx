import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import OneSignal from "react-onesignal";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { LeadProvider } from "./context/LeadContext";
import { ToastProvider } from "./context/ToastContext";
import ErrorBoundary from "./components/ErrorBoundary";
import MainLayout from "./layouts/MainLayout";
import Login from "./pages/Login";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const AllLeads = lazy(() => import("./pages/AllLeads"));
const Pipeline = lazy(() => import("./pages/Pipeline"));
const FollowUps = lazy(() => import("./pages/FollowUps"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Trash = lazy(() => import("./pages/Trash"));
const CalendarView = lazy(() => import("./pages/CalendarView"));
const Clients = lazy(() => import("./pages/Clients"));
const Settings = lazy(() => import("./pages/Settings"));

function PageLoader() {
  return (
    <div className="p-6 text-sm font-medium text-[#026cfe] animate-pulse">
      Loading view...
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;

  return children;
}

function App() {
  useEffect(() => {
    const initOneSignal = async () => {
      try {
        const appId = import.meta.env.VITE_ONESIGNAL_APP_ID || "YOUR_ONESIGNAL_APP_ID_HERE";
        if (appId && appId !== "YOUR_ONESIGNAL_APP_ID_HERE") {
          await OneSignal.init({
            appId,
            safari_web_id: "web.onesignal.auto.34f3144b-3497-4c5c-a43c-a5d9eb9bdd56",
            allowLocalhostAsSecureOrigin: true,
            notifyButton: {
              enable: true,
            },
          });
        }
      } catch (e) {
        console.error("OneSignal initialization failed", e);
      }
    };
    initOneSignal();
  }, []);

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <LeadProvider>
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<Login />} />

                  <Route
                    path="/"
                    element={
                      <ProtectedRoute>
                        <MainLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route index element={<Navigate to="/dashboard" replace />} />
                    <Route path="dashboard" element={<Dashboard />} />
                    <Route path="leads" element={<AllLeads />} />
                    <Route path="pipeline" element={<Pipeline />} />
                    <Route path="calendar" element={<CalendarView />} />
                    <Route path="follow-ups" element={<FollowUps />} />
                    <Route path="clients" element={<Clients />} />
                    <Route path="analytics" element={<Analytics />} />
                    <Route path="trash" element={<Trash />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </LeadProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
