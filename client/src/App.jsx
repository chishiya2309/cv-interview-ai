import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { SystemStatusBanner } from './components/SystemStatusBanner.jsx';
import { ToastViewport } from './components/ToastViewport.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { WorkspacesPage } from './pages/WorkspacesPage.jsx';
import { WorkspaceDetailPage } from './pages/WorkspaceDetailPage.jsx';
import { CvDraftEditorPage } from './pages/CvDraftEditorPage.jsx';
import { CvReportPage } from './pages/CvReportPage.jsx';
import { CvComparePage } from './pages/CvComparePage.jsx';
import { InterviewRoomPage } from './pages/InterviewRoomPage.jsx';
import { InterviewScorecardPage } from './pages/InterviewScorecardPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { CandidateDashboardPage } from './pages/CandidateDashboardPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <div className="min-h-[100dvh] bg-[#FAFAFA] text-[#09090B]">
            <Navbar />
            <SystemStatusBanner />
            <ToastViewport />
            <ErrorBoundary>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CandidateDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspaces"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <WorkspacesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspaces/:workspaceId"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <WorkspaceDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/workspaces/:workspaceId/compare"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CvComparePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cvs/:cvId/draft"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CvDraftEditorPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cvs/:cvId/report"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <CvReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/interviews/:sessionId"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <InterviewRoomPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/interviews/:sessionId/scorecard"
              element={
                <ProtectedRoute allowedRoles={['candidate']}>
                  <InterviewScorecardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['candidate', 'admin']}>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
            </ErrorBoundary>
          </div>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
