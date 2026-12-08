import { Routes, Route, Navigate } from 'react-router-dom';
import HomePage from '../pages/HomePage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';
import SessionsPage from '../pages/SessionsPage.jsx';
import SecurityPage from '../pages/SecurityPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import SyncQueuePage from '../pages/SyncQueuePage.jsx';
import ActivityPage from '../pages/ActivityPage.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import SignupPage from '../features/auth/pages/SignupPage.jsx';
import VerifyOTPPage from '../features/auth/pages/VerifyOTPPage.jsx';
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage.jsx';
import DevicesPage from '../features/devices/pages/DevicesPage.jsx';
import FoldersPage from '../features/folders/pages/FoldersPage.jsx';
import FilesPage from '../features/files/pages/FilesPage.jsx';
import RecoveryPage from '../features/recovery/pages/RecoveryPage.jsx';
import SharedPage from '../features/sharing/pages/SharedPage.jsx';
import PublicSharePage from '../features/sharing/pages/PublicSharePage.jsx';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import PublicOnlyRoute from '../components/PublicOnlyRoute.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <PublicOnlyRoute>
            <HomePage />
          </PublicOnlyRoute>
        }
      />

      <Route
        element={
          <PublicOnlyRoute>
            <AuthLayout />
          </PublicOnlyRoute>
        }
      >
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-otp" element={<VerifyOTPPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      <Route path="/s/:token" element={<PublicSharePage />} />

      <Route
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/folders" element={<FoldersPage />} />
        <Route path="/folders/:folderId/files" element={<FilesPage />} />
        <Route path="/shared" element={<SharedPage />} />
        <Route path="/recovery" element={<RecoveryPage />} />
        <Route path="/sync-queue" element={<SyncQueuePage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/sessions" element={<SessionsPage />} />
        <Route path="/security" element={<SecurityPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}