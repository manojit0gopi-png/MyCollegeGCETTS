import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../api/client';
import type { NotificationItem, UserProfile, UserRole } from '../types';

interface HealthStatus {
  backendMode: string;
  firebaseConfigured: boolean;
  geminiConfigured: boolean;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  health: HealthStatus | null;
  notifications: NotificationItem[];
  unreadCount: number;
  liveConnected: boolean;
  lastUpdateTick: number;
  login: (identifier: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    campusId?: string;
    email: string;
    name: string;
    password: string;
    role?: UserRole;
    departmentId?: string;
    departmentName?: string;
    phone?: string;
  }) => Promise<UserProfile>;
  logout: () => void;
  updateProfile: (payload: {
    avatarUrl?: string | null;
    name?: string;
    phone?: string;
  }) => Promise<UserProfile>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [lastUpdateTick, setLastUpdateTick] = useState(0);

  const refreshNotifications = useCallback(async () => {
    if (!getStoredToken()) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>(
        '/api/notifications'
      );
      setNotifications(res.notifications);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const healthData = await apiRequest<HealthStatus>('/api/health');
        if (mounted) setHealth(healthData);
      } catch {
        // ignore
      }

      const token = getStoredToken();
      if (token) {
        try {
          const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
          if (mounted) {
            setUser(res.user);
            await refreshNotifications();
          }
        } catch {
          setStoredToken(null);
          if (mounted) setUser(null);
        }
      }
      if (mounted) setLoading(false);
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [refreshNotifications]);

  // Real-time SSE notifications & live complaint updates
  useEffect(() => {
    if (!user) {
      setLiveConnected(false);
      return;
    }
    const token = getStoredToken();
    if (!token) return;

    const es = new EventSource(
      `/api/notifications/stream?token=${encodeURIComponent(token)}`
    );

    es.addEventListener('connected', () => {
      setLiveConnected(true);
    });

    es.addEventListener('notification', (event) => {
      try {
        const incoming = JSON.parse(event.data) as NotificationItem;
        setNotifications((prev) => {
          if (prev.some((n) => n.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
      } catch {
        // ignore malformed event
      }
    });

    es.addEventListener('complaint_update', () => {
      setLastUpdateTick((t) => t + 1);
    });

    es.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      es.close();
      setLiveConnected(false);
    };
  }, [user]);

  const login = async (identifier: string, password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      }
    );
    setStoredToken(res.token);
    setUser(res.user);
    await refreshNotifications();
    return res.user;
  };

  const register = async (payload: {
    campusId?: string;
    email: string;
    name: string;
    password: string;
    role?: UserRole;
    departmentId?: string;
    departmentName?: string;
    phone?: string;
  }) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>(
      '/api/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    setStoredToken(res.token);
    setUser(res.user);
    await refreshNotifications();
    return res.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
    setLiveConnected(false);
  };

  const updateProfile = async (payload: {
    avatarUrl?: string | null;
    name?: string;
    phone?: string;
  }) => {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    setUser(res.user);
    return res.user;
  };

  const markNotificationRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const markAllNotificationsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        health,
        notifications,
        unreadCount,
        liveConnected,
        lastUpdateTick,
        login,
        register,
        logout,
        updateProfile,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
