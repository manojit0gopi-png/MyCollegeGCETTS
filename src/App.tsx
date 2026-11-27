import { useEffect, useState } from 'react';
import { apiRequest } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AdminDashboard } from './pages/AdminDashboard';
import { AuthPage } from './pages/AuthPage';
import { LandingPage } from './pages/LandingPage';
import { ReporterDashboard } from './pages/ReporterDashboard';

function AppShell() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<'landing' | 'auth'>('landing');
  const [campusImages, setCampusImages] = useState<{
    heroImageUrl: string;
    facilityImageUrl: string;
  }>({
    heroImageUrl: '/assets/aistudio/image_7a991933.png',
    facilityImageUrl: '/assets/aistudio/image_1cc27d78.png',
  });

  const [pendingLocationId, setPendingLocationId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('reportLocation');
    } catch {
      return null;
    }
  });

  useEffect(() => {
    apiRequest<{
      campusImages: { heroImageUrl: string; facilityImageUrl: string };
    }>('/api/campus-images')
      .then((res) => {
        if (res.campusImages) setCampusImages(res.campusImages);
      })
      .catch(() => {
        // fallback to defaults
      });
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">
          Loading MyCollegeGCETTS...
        </div>
      </div>
    );
  }

  // Authenticated Role-Based Dashboard Redirection
  if (user) {
    if (user.role === 'admin') {
      return <AdminDashboard />;
    }
    return (
      <ReporterDashboard
        initialLocationId={pendingLocationId}
        onClearInitialLocation={() => setPendingLocationId(null)}
      />
    );
  }

  if (view === 'auth' || pendingLocationId) {
    return (
      <AuthPage
        onBackToLanding={() => {
          setPendingLocationId(null);
          setView('landing');
        }}
      />
    );
  }

  return (
    <LandingPage
      campusImages={campusImages}
      onGetStarted={() => setView('auth')}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
