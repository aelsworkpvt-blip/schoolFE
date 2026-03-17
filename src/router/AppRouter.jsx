import { Box, CircularProgress } from "@mui/material";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { resolveOnboardingPath } from "../auth/onboarding";
import ProtectedRoute from "../components/common/ProtectedRoute";
import AdminLayout from "../components/layout/AdminLayout";
import LoginPage from "../pages/LoginPage";
import SignupPage from "../pages/SignupPage";
import ForgotPasswordPage from "../pages/ForgotPasswordPage";
import ResetPasswordPage from "../pages/ResetPasswordPage";
import DashboardPage from "../pages/DashboardPage";
import ClientsPage from "../pages/ClientsPage";
import ProgramsPage from "../pages/ProgramsPage";
import PaymentsPage from "../pages/PaymentsPage";
import AttendancePage from "../pages/AttendancePage";
import AttendanceScannerPage from "../pages/AttendanceScannerPage";
import AttendanceHistoryPage from "../pages/AttendanceHistoryPage";
import ReportsPage from "../pages/ReportsPage";
import RemindersPage from "../pages/RemindersPage";
import BillingPolicyPage from "../pages/BillingPolicyPage";
import GymProfilePage from "../pages/GymProfilePage";
import ModulePlaceholderPage from "../pages/ModulePlaceholderPage";
import TrainersPage from "../pages/TrainersPage";
import NotFoundPage from "../pages/NotFoundPage";

function AuthHomeRedirect() {
  const { onboarding, bootstrapping } = useAuth();

  if (bootstrapping) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return <Navigate to={resolveOnboardingPath(onboarding)} replace />;
}

function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        element={
          <ProtectedRoute>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<AuthHomeRedirect />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route
          path="/leads"
          element={
            <ModulePlaceholderPage
              title="Leads"
              subtitle="Track potential member enquiries and follow-ups from the sales pipeline."
            />
          }
        />
        <Route path="/clients" element={<ClientsPage />} />
        <Route path="/programs" element={<ProgramsPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/attendance" element={<AttendancePage />}>
          <Route index element={<Navigate to="scanner" replace />} />
          <Route path="scanner" element={<AttendanceScannerPage />} />
          <Route path="history" element={<AttendanceHistoryPage />} />
        </Route>
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/trainers" element={<TrainersPage />} />
        <Route
          path="/admins"
          element={
            <ModulePlaceholderPage
              title="Admins"
              subtitle="Manage admin users and access controls once user management is implemented."
            />
          }
        />
        <Route path="/gym-profile" element={<GymProfilePage />} />
        <Route path="/billing-policy" element={<BillingPolicyPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default AppRouter;
