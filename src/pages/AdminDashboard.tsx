import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BarChart3,
  Bell,
  CheckCheck,
  Clock,
  Download,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, uploadFiles } from '../api/client';
import { AnalyticsCharts } from '../components/AnalyticsCharts';
import { CampusMap, type MapLocationItem } from '../components/CampusMap';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import {
  PriorityTag,
  StatusTag,
  formatDeadlineCountdown,
  formatRelativeDate,
} from '../components/StatusBadge';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  LOCATION_TYPES,
  USER_ROLE_LABELS,
} from '../constants';
import { useAuth } from '../context/AuthContext';
import type {
  AnalyticsSummary,
  AuditLogEntry,
  Complaint,
  Department,
  LocationType,
  QRCodeRecord,
  SystemSettings,
  UserProfile,
  UserRole,
} from '../types';

type AdminTab =
  | 'complaints'
  | 'analytics'
  | 'locations'
  | 'users'
  | 'settings'
  | 'audit'
  | 'notifications';

export function AdminDashboard() {
  const {
    user,
    notifications,
    unreadCount,
    lastUpdateTick,
    logout,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();

  const [tab, setTab] = useState<AdminTab>('complaints');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [locations, setLocations] = useState<MapLocationItem[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Filters
  const [searchId, setSearchId] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [buildingFilter, setBuildingFilter] = useState('All');
  const [prioFilter, setPrioFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Location creation state
  const [locName, setLocName] = useState('');
  const [locType, setLocType] = useState<LocationType>('Classroom');
  const [locBuilding, setLocBuilding] = useState('Academic Block A');
  const [locFloor, setLocFloor] = useState('Floor 1');
  const [locRoom, setLocRoom] = useState('');
  const [locDesc, setLocDesc] = useState('');
  const [placedCoords, setPlacedCoords] = useState<{ mapX: number; mapY: number }>({
    mapX: 48,
    mapY: 45,
  });
  const [qrPreview, setQrPreview] = useState<{
    locationLabel: string;
    qrPayload: string;
    dataUrl: string;
  } | null>(null);

  // User provisioning state
  const [newCampusId, setNewCampusId] = useState('');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('CampusCare@2026');
  const [newRole, setNewRole] = useState<UserRole>('worker');
  const [newDeptId, setNewDeptId] = useState('');
  const [userFormError, setUserFormError] = useState<string | null>(null);

  // Settings form state
  const [highHours, setHighHours] = useState(24);
  const [medHours, setMedHours] = useState(72);
  const [lowHours, setLowHours] = useState(168);
  const [autoEsc, setAutoEsc] = useState(true);
  const [heroImageUrl, setHeroImageUrl] = useState(
    '/assets/aistudio/image_7a991933.png'
  );
  const [facilityImageUrl, setFacilityImageUrl] = useState(
    '/assets/aistudio/image_1cc27d78.png'
  );
  const [uploadingCampusPic, setUploadingCampusPic] = useState<
    'hero' | 'facility' | null
  >(null);

  const loadAll = useCallback(async () => {
    try {
      const [compRes, analRes, locRes, usrRes, setRes, audRes] = await Promise.all([
        apiRequest<{ complaints: Complaint[] }>('/api/complaints'),
        apiRequest<{ analytics: AnalyticsSummary }>('/api/admin/analytics'),
        apiRequest<{
          locations: MapLocationItem[];
          departments: Department[];
          qrCodes: QRCodeRecord[];
        }>('/api/locations'),
        apiRequest<{ users: UserProfile[] }>('/api/users'),
        apiRequest<{ settings: SystemSettings }>('/api/admin/settings'),
        apiRequest<{ auditLogs: AuditLogEntry[] }>('/api/admin/audit-logs'),
      ]);

      setComplaints(compRes.complaints);
      setAnalytics(analRes.analytics);
      setLocations(locRes.locations);
      setDepartments(locRes.departments);
      setQrCodes(locRes.qrCodes);
      setUsers(usrRes.users);
      setSettings(setRes.settings);
      setAuditLogs(audRes.auditLogs);

      setHighHours(setRes.settings.deadlines.High);
      setMedHours(setRes.settings.deadlines.Medium);
      setLowHours(setRes.settings.deadlines.Low);
      setAutoEsc(setRes.settings.autoEscalationEnabled);
      if (setRes.settings.campusImages) {
        setHeroImageUrl(setRes.settings.campusImages.heroImageUrl);
        setFacilityImageUrl(setRes.settings.campusImages.facilityImageUrl);
      }
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, lastUpdateTick]);

  const workers = useMemo(
    () => users.filter((u) => u.role === 'worker' && u.active),
    [users]
  );

  const buildings = useMemo(
    () => Array.from(new Set(complaints.map((c) => c.buildingName))),
    [complaints]
  );

  const filteredComplaints = useMemo(() => {
    const q = searchId.trim().toLowerCase();
    return complaints.filter((c) => {
      if (q && !c.id.toLowerCase().includes(q) && !c.title.toLowerCase().includes(q)) {
        return false;
      }
      if (catFilter !== 'All' && c.category !== catFilter) return false;
      if (buildingFilter !== 'All' && c.buildingName !== buildingFilter) return false;
      if (prioFilter !== 'All' && c.priority !== prioFilter) return false;
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (overdueOnly && !c.isOverdue) return false;
      return true;
    });
  }, [complaints, searchId, catFilter, buildingFilter, prioFilter, statusFilter, overdueOnly]);

  const handleRunEscalation = async () => {
    const res = await apiRequest<{ escalatedIds: string[] }>(
      '/api/admin/run-escalation',
      { method: 'POST' }
    );
    setStatusBanner(
      res.escalatedIds.length > 0
        ? `Escalation check complete: marked ${res.escalatedIds.join(', ')} overdue.`
        : 'Escalation check complete: all open complaints are within SLA deadlines.'
    );
    await loadAll();
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/locations', {
      method: 'POST',
      body: JSON.stringify({
        name: locName,
        type: locType,
        buildingName: locBuilding,
        floor: locFloor,
        roomCode: locRoom,
        mapX: placedCoords.mapX,
        mapY: placedCoords.mapY,
        description: locDesc,
      }),
    });
    setLocName('');
    setLocRoom('');
    setLocDesc('');
    setStatusBanner('Campus location and QR tag created.');
    await loadAll();
  };

  const handleDeleteLocation = async (id: string) => {
    await apiRequest(`/api/locations/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handlePreviewQR = async (locationId: string) => {
    const res = await apiRequest<{
      location: { name: string };
      qrPayload: string;
      dataUrl: string;
    }>(`/api/qr/${locationId}/image`);
    setQrPreview({
      locationLabel: res.location.name,
      qrPayload: res.qrPayload,
      dataUrl: res.dataUrl,
    });
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormError(null);
    try {
      await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          campusId: newCampusId,
          name: newName,
          email: newEmail,
          password: newPassword,
          role: newRole,
          departmentId: newDeptId || undefined,
        }),
      });
      setNewCampusId('');
      setNewName('');
      setNewEmail('');
      setStatusBanner('User account provisioned.');
      await loadAll();
    } catch (err) {
      setUserFormError(err instanceof Error ? err.message : 'Failed to create user.');
    }
  };

  const handleToggleUserActive = async (target: UserProfile) => {
    await apiRequest(`/api/users/${target.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !target.active }),
    });
    await loadAll();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        deadlines: { High: highHours, Medium: medHours, Low: lowHours },
        autoEscalationEnabled: autoEsc,
      }),
    });
    setStatusBanner('SLA deadlines & escalation settings saved.');
    await loadAll();
  };

  if (!user) return null;

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'complaints', label: 'Complaints', icon: LayoutDashboard },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'locations', label: 'Locations & QR Codes', icon: MapPin },
    { id: 'users', label: 'Users & Roles', icon: Users },
    { id: 'settings', label: 'SLA & Campus Pictures', icon: Clock },
    { id: 'audit', label: 'Audit Trail', icon: FileText },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
  ];

  const renderNav = () => (
    <nav className="flex-1 px-3 py-4 space-y-1">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors ${
              active
                ? 'bg-blue-50 text-blue-800'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </span>
            {item.badge !== undefined && (
              <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-blue-700 text-white">
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900">
            MyCollegeGCETTS
          </span>
          <span className="text-xs font-mono text-blue-700 font-semibold">
            ADMIN
          </span>
        </div>

        {renderNav()}

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="p-2 -ml-2 text-slate-700"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-bold text-slate-900">MyCollegeGCETTS Admin</span>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          className="relative p-2 -mr-2 text-slate-700"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-700 text-white text-[10px] font-mono flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-bold text-slate-900">MyCollegeGCETTS Admin</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNav()}
            <div className="p-3 border-t border-slate-200">
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Viewport */}
      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="hidden lg:flex h-16 bg-white border-b border-slate-200 px-8 items-center justify-between">
          <div className="text-sm text-slate-600">
            <span className="font-semibold text-slate-900">
              Main Administrator Console
            </span>
            <span className="mx-2 text-slate-300">/</span>
            <span>{navItems.find((i) => i.id === tab)?.label}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRunEscalation}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Run SLA Check</span>
            </button>
            <span className="text-xs font-medium text-slate-700">
              {user.name}
            </span>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          {statusBanner && (
            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <span>{statusBanner}</span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                className="text-blue-700 font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {analytics && analytics.overdueCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
              <div className="flex items-center gap-2.5 text-sm text-red-900">
                <AlertOctagon className="w-5 h-5 text-red-600 shrink-0" />
                <span>
                  <strong className="font-mono tabular-nums">
                    {analytics.overdueCount}
                  </strong>{' '}
                  {analytics.overdueCount === 1
                    ? 'complaint has exceeded its SLA deadline and requires immediate escalation.'
                    : 'complaints have exceeded their SLA deadlines and require immediate escalation.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab('complaints');
                  setOverdueOnly(true);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
              >
                Inspect Overdue Queue
              </button>
            </div>
          )}

          {tab === 'complaints' && (
            <>
              {/* 6 Admin KPI Cards */}
              {analytics && (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">Total</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                      {analytics.total}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">New</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-blue-700">
                      {analytics.newCount}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">Pending</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">
                      {analytics.pendingCount}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">In Progress</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-purple-700">
                      {analytics.inProgressCount}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">Resolved</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                      {analytics.resolvedCount + analytics.closedCount}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs text-slate-500">Overdue</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-red-600">
                      {analytics.overdueCount}
                    </div>
                  </div>
                </div>
              )}

              {/* Search & Multi-Filters */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                  <input
                    type="text"
                    value={searchId}
                    onChange={(e) => setSearchId(e.target.value)}
                    placeholder="Search ID (CC-2026-...) or title"
                    className="lg:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <select
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="All">All Categories</option>
                    {COMPLAINT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={buildingFilter}
                    onChange={(e) => setBuildingFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="All">All Buildings</option>
                    {buildings.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={prioFilter}
                    onChange={(e) => setPrioFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="All">All Priorities</option>
                    {COMPLAINT_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="All">All Statuses</option>
                    {COMPLAINT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overdueOnly}
                      onChange={(e) => setOverdueOnly(e.target.checked)}
                      className="rounded border-slate-300 text-red-600"
                    />
                    <span className="font-medium">Show Overdue Only</span>
                  </label>
                  <span className="font-mono tabular-nums text-slate-500">
                    Showing {filteredComplaints.length} of {complaints.length} complaints
                  </span>
                </div>
              </div>

              {/* Complaints Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {loading ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Loading all campus complaints...
                  </div>
                ) : complaints.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      No reports submitted yet. Reports submitted by students, teachers, staff, or workers will appear here automatically.
                    </p>
                    <button
                      type="button"
                      onClick={loadAll}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Reports</span>
                    </button>
                  </div>
                ) : filteredComplaints.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No complaints match your active filters.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="py-3 px-4">ID</th>
                          <th className="py-3 px-4">Title & Location</th>
                          <th className="py-3 px-4">Category</th>
                          <th className="py-3 px-4">Assigned</th>
                          <th className="py-3 px-4">Priority</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">SLA</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredComplaints.map((c) => (
                          <tr
                            key={c.id}
                            onClick={() => setSelectedComplaintId(c.id)}
                            className="hover:bg-slate-50 cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 px-4 font-mono text-xs font-bold text-blue-700 whitespace-nowrap">
                              {c.id}
                            </td>
                            <td className="py-3.5 px-4 max-w-sm">
                              <div className="font-semibold text-slate-900 truncate">
                                {c.title}
                              </div>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {c.buildingName} · {c.floor} · {c.room} ·{' '}
                                {c.reporterPublicLabel}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                              <div>{c.category}</div>
                              {c.isSensitive && (
                                <span className="text-[11px] font-semibold text-red-700">
                                  Restricted Access
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-700">
                              <div className="font-medium truncate max-w-[160px]">
                                {c.assignedDepartmentName || 'Unassigned'}
                              </div>
                              {c.assignedWorkerName && (
                                <div className="text-slate-500 truncate">
                                  {c.assignedWorkerName}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4">
                              <PriorityTag
                                priority={c.priority}
                                isOverdue={c.isOverdue}
                              />
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusTag status={c.status} />
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                              {formatDeadlineCountdown(c.deadlineAt, c.status)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'analytics' && analytics && (
            <AnalyticsCharts analytics={analytics} />
          )}

          {tab === 'locations' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7">
                  <CampusMap
                    locations={locations}
                    placementMode
                    placedCoords={placedCoords}
                    onPlaceCoords={setPlacedCoords}
                  />
                </div>

                <form
                  onSubmit={handleCreateLocation}
                  className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Plus className="w-4 h-4 text-blue-700" />
                    <span>Add Campus Location & Generate QR</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Click on the map to set marker coordinates (currently{' '}
                    <span className="font-mono">
                      {placedCoords.mapX}%, {placedCoords.mapY}%
                    </span>
                    ).
                  </p>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Location Display Name
                    </label>
                    <input
                      type="text"
                      required
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      placeholder="e.g., Robotics Wing · Lab 402"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Location Type
                      </label>
                      <select
                        value={locType}
                        onChange={(e) => setLocType(e.target.value as LocationType)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {LOCATION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Building
                      </label>
                      <input
                        type="text"
                        required
                        value={locBuilding}
                        onChange={(e) => setLocBuilding(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Floor
                      </label>
                      <input
                        type="text"
                        required
                        value={locFloor}
                        onChange={(e) => setLocFloor(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Room / Area Code
                      </label>
                      <input
                        type="text"
                        required
                        value={locRoom}
                        onChange={(e) => setLocRoom(e.target.value)}
                        placeholder="Lab 402"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
                  >
                    Create Location & QR Code
                  </button>
                </form>
              </div>

              {/* QR Directory */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">
                    Campus Locations & Printable QR Tags ({locations.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-5">Location</th>
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-4">Building / Floor / Room</th>
                        <th className="py-2.5 px-4 text-right">Scans</th>
                        <th className="py-2.5 px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {locations.map((loc) => {
                        const qr = qrCodes.find((q) => q.locationId === loc.id);
                        return (
                          <tr key={loc.id} className="hover:bg-slate-50">
                            <td className="py-3 px-5 font-medium text-slate-900">
                              {loc.name}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              {loc.type}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              {loc.buildingName} · {loc.floor} · {loc.roomCode}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700">
                              {qr?.scanCount ?? 0}
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handlePreviewQR(loc.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 mr-2"
                              >
                                <QrCode className="w-3.5 h-3.5" />
                                <span>QR Sticker</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLocation(loc.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                                aria-label={`Delete ${loc.name}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCreateUser}
                className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900">
                  Provision Campus Account
                </h3>
                {userFormError && (
                  <div className="p-2.5 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                    {userFormError}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Campus ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newCampusId}
                    onChange={(e) => setNewCampusId(e.target.value)}
                    placeholder="WRK-030 / FAC-310"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Role
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="student">Student</option>
                    <option value="teacher">Teacher / Faculty</option>
                    <option value="staff">College Staff</option>
                    <option value="worker">Maintenance Worker</option>
                    <option value="admin">Main Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Department (for Workers / Admins)
                  </label>
                  <select
                    value={newDeptId}
                    onChange={(e) => setNewDeptId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">None / General</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Initial Password
                  </label>
                  <input
                    type="text"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
                >
                  Create Account
                </button>
              </form>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-900">
                    Registered Campus Users ({users.length})
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Campus ID</th>
                        <th className="py-2.5 px-4">Name & Email</th>
                        <th className="py-2.5 px-4">Role</th>
                        <th className="py-2.5 px-4">Department</th>
                        <th className="py-2.5 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                            {u.campusId}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900">{u.name}</div>
                            <div className="text-xs text-slate-500">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-slate-700">
                            {USER_ROLE_LABELS[u.role]}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {u.departmentName || '—'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              className={`px-2.5 py-1 text-xs font-medium rounded border ${
                                u.active
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-300'
                              }`}
                            >
                              {u.active ? 'Active' : 'Suspended'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && settings && (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-5"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    SLA Deadlines & Automatic Escalation Policy
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Configure resolution timeframes in hours. The server scheduler runs every 30 seconds to mark overdue complaints and alert administrators.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      High Priority (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={highHours}
                      onChange={(e) => setHighHours(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Medium Priority (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={medHours}
                      onChange={(e) => setMedHours(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Low Priority (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={lowHours}
                      onChange={(e) => setLowHours(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoEsc}
                    onChange={(e) => setAutoEsc(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  <span>Enable automatic server-side overdue escalation</span>
                </label>

                <div className="text-xs font-mono text-slate-500">
                  Last scheduler run: {formatRelativeDate(settings.lastEscalationCheckAt)}
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
                >
                  Save SLA Policy & Run Check
                </button>
              </form>

              {/* Custom Campus Showcase Pictures Manager */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-4xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-blue-700" />
                      <span>Campus Showcase Pictures</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Upload your own college campus photos to replace the pictures shown on the MyCollegeGCETTS landing page.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiRequest<{
                        campusImages: { heroImageUrl: string; facilityImageUrl: string };
                      }>('/api/admin/campus-images', {
                        method: 'PATCH',
                        body: JSON.stringify({ resetToDefaults: true }),
                      });
                      setHeroImageUrl(res.campusImages.heroImageUrl);
                      setFacilityImageUrl(res.campusImages.facilityImageUrl);
                      setStatusBanner('Restored default campus showcase pictures.');
                      await loadAll();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset to Defaults</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Hero Image Slot */}
                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                    <div className="text-xs font-semibold text-slate-900">
                      Main Campus Hero Picture
                    </div>
                    <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 bg-slate-200">
                      <img
                        src={heroImageUrl}
                        alt="Campus hero preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingCampusPic === 'hero'
                          ? 'Uploading...'
                          : 'Upload Custom Campus Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingCampusPic !== null}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingCampusPic('hero');
                          try {
                            const up = await uploadFiles([file]);
                            const url = up.attachments[0]?.url;
                            if (url) {
                              await apiRequest('/api/admin/campus-images', {
                                method: 'PATCH',
                                body: JSON.stringify({ heroImageUrl: url }),
                              });
                              setHeroImageUrl(url);
                              setStatusBanner('Updated main campus hero picture.');
                              await loadAll();
                            }
                          } catch (err) {
                            setStatusBanner(
                              err instanceof Error ? err.message : 'Upload failed.'
                            );
                          } finally {
                            setUploadingCampusPic(null);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>

                  {/* Facility Image Slot */}
                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                    <div className="text-xs font-semibold text-slate-900">
                      Campus Lab & Facility Picture
                    </div>
                    <div className="aspect-video rounded-lg overflow-hidden border border-slate-200 bg-slate-200">
                      <img
                        src={facilityImageUrl}
                        alt="Campus facility preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingCampusPic === 'facility'
                          ? 'Uploading...'
                          : 'Upload Custom Facility Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingCampusPic !== null}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingCampusPic('facility');
                          try {
                            const up = await uploadFiles([file]);
                            const url = up.attachments[0]?.url;
                            if (url) {
                              await apiRequest('/api/admin/campus-images', {
                                method: 'PATCH',
                                body: JSON.stringify({ facilityImageUrl: url }),
                              });
                              setFacilityImageUrl(url);
                              setStatusBanner('Updated campus facility picture.');
                              await loadAll();
                            }
                          } catch (err) {
                            setStatusBanner(
                              err instanceof Error ? err.message : 'Upload failed.'
                            );
                          } finally {
                            setUploadingCampusPic(null);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'audit' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <h2 className="text-base font-bold text-slate-900">
                  Security & Administrative Audit Trail
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Actor</th>
                      <th className="py-2.5 px-4">Action</th>
                      <th className="py-2.5 px-4">Target</th>
                      <th className="py-2.5 px-4">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {formatRelativeDate(log.timestamp)}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-900 whitespace-nowrap">
                          {log.actorName} ({log.actorRole})
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-blue-700 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                          {log.targetId}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">
                          {log.details}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Administrator Notifications ({unreadCount} unread)
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark All Read</span>
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No notifications yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.read) markNotificationRead(n.id);
                        setSelectedComplaintId(n.complaintId);
                      }}
                      className={`px-5 py-4 cursor-pointer hover:bg-slate-50 ${
                        !n.read ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">
                        {n.title}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                      <div className="text-[11px] font-mono text-slate-400 mt-1">
                        {formatRelativeDate(n.createdAt)} · {n.complaintId}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Printable QR Sticker Preview Modal */}
      {qrPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-sm w-full p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">
                MyCollegeGCETTS Location QR
              </span>
              <button
                type="button"
                onClick={() => setQrPreview(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={qrPreview.dataUrl}
              alt={qrPreview.locationLabel}
              className="w-56 h-56 mx-auto border border-slate-200 rounded-lg"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {qrPreview.locationLabel}
              </div>
              <div className="text-[11px] font-mono text-slate-500 break-all mt-1">
                {qrPreview.qrPayload}
              </div>
            </div>
            <a
              href={qrPreview.dataUrl}
              download={`mycollegegcetts-qr.png`}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
            >
              <Download className="w-4 h-4" />
              <span>Download QR PNG</span>
            </a>
          </div>
        </div>
      )}

      <ComplaintDetailModal
        complaintId={selectedComplaintId}
        currentUser={user}
        departments={departments}
        workers={workers}
        onClose={() => setSelectedComplaintId(null)}
        onUpdated={loadAll}
      />
    </div>
  );
}
