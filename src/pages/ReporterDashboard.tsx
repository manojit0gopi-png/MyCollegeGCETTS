import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  CheckCheck,
  FilePlus2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Trash2,
  Upload,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { apiRequest, uploadFiles } from '../api/client';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import { ComplaintForm } from '../components/ComplaintForm';
import type { MapLocationItem } from '../components/CampusMap';
import {
  PriorityTag,
  StatusTag,
  formatDeadlineCountdown,
  formatRelativeDate,
} from '../components/StatusBadge';
import { USER_ROLE_LABELS } from '../constants';
import { useAuth } from '../context/AuthContext';
import type { Complaint, QRCodeRecord } from '../types';

type ReporterTab =
  | 'dashboard'
  | 'report'
  | 'my-complaints'
  | 'campus-issues'
  | 'assigned-tasks'
  | 'track'
  | 'notifications'
  | 'profile';

interface ReporterDashboardProps {
  initialLocationId?: string | null;
  onClearInitialLocation?: () => void;
}

export function ReporterDashboard({
  initialLocationId,
  onClearInitialLocation,
}: ReporterDashboardProps) {
  const {
    user,
    notifications,
    unreadCount,
    lastUpdateTick,
    logout,
    updateProfile,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [tab, setTab] = useState<ReporterTab>(
    initialLocationId ? 'report' : 'dashboard'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [locations, setLocations] = useState<MapLocationItem[]>([]);
  const [qrCodes, setQrCodes] = useState<QRCodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);

  const [trackQuery, setTrackQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');

  const fetchData = useCallback(async () => {
    try {
      const [compRes, locRes] = await Promise.all([
        apiRequest<{ complaints: Complaint[] }>('/api/complaints'),
        apiRequest<{ locations: MapLocationItem[]; qrCodes: QRCodeRecord[] }>(
          '/api/locations'
        ),
      ]);
      setComplaints(compRes.complaints);
      setLocations(locRes.locations);
      setQrCodes(locRes.qrCodes);
    } catch {
      // handled in UI
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, lastUpdateTick]);

  useEffect(() => {
    if (initialLocationId) {
      setTab('report');
    }
  }, [initialLocationId]);

  const myComplaints = useMemo(
    () => complaints.filter((c) => Boolean(c.isMine)),
    [complaints]
  );

  const assignedTasks = useMemo(
    () => complaints.filter((c) => c.assignedWorkerId === user?.id),
    [complaints, user?.id]
  );

  const generalCampusIssues = useMemo(
    () => complaints.filter((c) => !c.isSensitive && !c.isConfidential),
    [complaints]
  );

  const stats = useMemo(() => {
    const total = myComplaints.length;
    const pending = myComplaints.filter((c) =>
      ['Submitted', 'Under Review', 'Assigned', 'Reopened'].includes(c.status)
    ).length;
    const inProgress = myComplaints.filter((c) => c.status === 'In Progress').length;
    const resolved = myComplaints.filter((c) =>
      ['Resolved', 'Closed'].includes(c.status)
    ).length;
    return { total, pending, inProgress, resolved };
  }, [myComplaints]);

  const filteredMyComplaints = useMemo(() => {
    return myComplaints.filter(
      (c) => statusFilter === 'All' || c.status === statusFilter
    );
  }, [myComplaints, statusFilter]);

  const trackedComplaint = useMemo(() => {
    const q = trackQuery.trim().toUpperCase();
    if (!q) return null;
    return complaints.find((c) => c.id.toUpperCase() === q) || null;
  }, [complaints, trackQuery]);

  if (!user) return null;

  const navItems: Array<{
    id: ReporterTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'report', label: 'Report a Problem', icon: FilePlus2 },
    { id: 'my-complaints', label: 'My Complaints', icon: History },
    ...(user.role === 'teacher'
      ? [{ id: 'campus-issues' as ReporterTab, label: 'Campus Issues', icon: Building2 }]
      : []),
    ...(user.role === 'worker'
      ? [
          {
            id: 'assigned-tasks' as ReporterTab,
            label: 'Assigned Tasks',
            icon: Wrench,
            badge:
              assignedTasks.filter((t) => !['Resolved', 'Closed', 'Rejected'].includes(t.status))
                .length || undefined,
          },
        ]
      : []),
    { id: 'track', label: 'Track Complaint', icon: Search },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? unreadCount : undefined,
    },
    { id: 'profile', label: 'Profile', icon: UserIcon },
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
              <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded-md bg-blue-700 text-white tabular-nums">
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
          <span className="text-xs font-mono text-slate-500">{user.campusId}</span>
        </div>

        {renderNav()}

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          className="p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-lg"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-bold text-slate-900">MyCollegeGCETTS</span>
        <button
          type="button"
          onClick={() => setTab('notifications')}
          aria-label="Open notifications"
          className="relative p-2 -mr-2 text-slate-700 hover:bg-slate-100 rounded-lg"
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-blue-700 text-white text-[10px] font-mono flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-bold text-slate-900">MyCollegeGCETTS</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 rounded-lg hover:bg-slate-100"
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

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 min-w-0">
        {/* Desktop Top Context Bar */}
        <div className="hidden lg:flex h-16 bg-white border-b border-slate-200 px-8 items-center justify-between">
          <div className="text-sm text-slate-600">
            <span className="font-medium text-slate-900">
              {USER_ROLE_LABELS[user.role]} Portal
            </span>
            <span className="mx-2 text-slate-300">/</span>
            <span>{navItems.find((i) => i.id === tab)?.label}</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setTab('report')}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Submit New Complaint</span>
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
          {tab === 'dashboard' && (
            <>
              {/* Welcome Banner */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    Welcome back, {user.name}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    {USER_ROLE_LABELS[user.role]} ·{' '}
                    <span className="font-mono">{user.campusId}</span> ·{' '}
                    {user.departmentName || 'Campus Member'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('report')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
                >
                  <FilePlus2 className="w-4 h-4" />
                  <span>Submit New Complaint</span>
                </button>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Total Complaints Submitted
                  </div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
                    {stats.total}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Pending Review / Assigned
                  </div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-amber-600">
                    {stats.pending}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    In Progress
                  </div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-purple-700">
                    {stats.inProgress}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs font-medium text-slate-500">
                    Resolved & Closed
                  </div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-700">
                    {stats.resolved}
                  </div>
                </div>
              </div>

              {/* Recent Activity + Notifications Split */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recent Complaint Activity
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('my-complaints')}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      View All
                    </button>
                  </div>

                  {loading ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      Loading complaints...
                    </div>
                  ) : myComplaints.length === 0 ? (
                    <div className="p-8 text-center space-y-3">
                      <p className="text-sm text-slate-600">
                        You have not submitted any complaints yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('report')}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white"
                      >
                        Report First Issue
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {myComplaints.slice(0, 5).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedComplaintId(c.id)}
                          className="w-full text-left px-5 py-4 hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono font-semibold text-blue-700">
                                {c.id}
                              </span>
                              <span>·</span>
                              <span>{c.category}</span>
                              <span>·</span>
                              <span>
                                {c.buildingName} ({c.room})
                              </span>
                            </div>
                            <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                              {c.title}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <PriorityTag priority={c.priority} isOverdue={c.isOverdue} />
                            <StatusTag status={c.status} />
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Notification Center Preview */}
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Notifications ({unreadCount} unread)
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('notifications')}
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      Open Center
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 flex-1">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-xs text-slate-500 text-center">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 4).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.read) markNotificationRead(n.id);
                            setSelectedComplaintId(n.complaintId);
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors ${
                            !n.read ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {n.title}
                            </span>
                            {!n.read && (
                              <span className="text-[10px] font-semibold text-blue-700">
                                New
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                          <div className="text-[11px] font-mono text-slate-400 mt-1">
                            {formatRelativeDate(n.createdAt)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'report' && (
            <ComplaintForm
              locations={locations}
              qrCodes={qrCodes}
              initialLocationId={initialLocationId}
              onSubmitted={() => {
                onClearInitialLocation?.();
                fetchData();
              }}
              onTrackComplaint={(id) => {
                setTrackQuery(id);
                setTab('track');
              }}
            />
          )}

          {tab === 'my-complaints' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-bold text-slate-900">
                  My Submitted Complaints ({filteredMyComplaints.length})
                </h2>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="All">All Statuses</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Assigned">Assigned</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Resolved">Resolved</option>
                  <option value="Closed">Closed</option>
                  <option value="Reopened">Reopened</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              {filteredMyComplaints.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No complaints match this filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-5">Complaint ID</th>
                        <th className="py-3 px-4">Issue & Location</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-5 text-right">SLA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMyComplaints.map((c) => (
                        <tr
                          key={c.id}
                          onClick={() => setSelectedComplaintId(c.id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-5 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                            {c.id}
                          </td>
                          <td className="py-3.5 px-4 max-w-xs">
                            <div className="font-medium text-slate-900 truncate">
                              {c.title}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {c.buildingName} · {c.floor} · {c.room}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                            {c.category}
                          </td>
                          <td className="py-3.5 px-4">
                            <PriorityTag priority={c.priority} isOverdue={c.isOverdue} />
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusTag status={c.status} />
                          </td>
                          <td className="py-3.5 px-5 text-right font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                            {formatDeadlineCountdown(c.deadlineAt, c.status)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'campus-issues' && user.role === 'teacher' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">
                  Permitted General Campus Issues ({generalCampusIssues.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Non-confidential infrastructure, classroom, lab, and IT issues across campus. Confidential & sensitive reports are excluded.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {generalCampusIssues.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedComplaintId(c.id)}
                    className="w-full text-left px-5 py-4 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-blue-700">
                          {c.id}
                        </span>{' '}
                        · {c.category} · {c.buildingName} ({c.room})
                      </div>
                      <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                        {c.title}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityTag priority={c.priority} isOverdue={c.isOverdue} />
                      <StatusTag status={c.status} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'assigned-tasks' && user.role === 'worker' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900">
                  Administration-Assigned Tasks ({assignedTasks.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Maintenance work orders assigned to you by Campus Administration.
                </p>
              </div>
              {assignedTasks.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No maintenance tasks are currently assigned to you.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {assignedTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => setSelectedComplaintId(task.id)}
                      className="w-full text-left px-5 py-4 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-slate-500">
                          <span className="font-mono font-semibold text-blue-700">
                            {task.id}
                          </span>{' '}
                          · {task.category} · {task.buildingName} ({task.room})
                        </div>
                        <div className="text-sm font-semibold text-slate-900 mt-1 truncate">
                          {task.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <PriorityTag priority={task.priority} isOverdue={task.isOverdue} />
                        <StatusTag status={task.status} />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'track' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Track Complaint Progress
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Enter a Complaint ID (e.g., CC-2026-0001) to view its live status and timeline.
                </p>
              </div>

              <div className="flex gap-3">
                <input
                  type="text"
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="Enter Complaint ID (e.g., CC-2026-0001)"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              {trackQuery.trim() && !trackedComplaint && (
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  No accessible complaint found with ID <span className="font-mono font-semibold">{trackQuery.trim()}</span>.
                </div>
              )}

              {trackedComplaint && (
                <div className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-blue-700">
                        {trackedComplaint.id}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-1">
                        {trackedComplaint.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <PriorityTag
                        priority={trackedComplaint.priority}
                        isOverdue={trackedComplaint.isOverdue}
                      />
                      <StatusTag status={trackedComplaint.status} />
                    </div>
                  </div>
                  <p className="text-sm text-slate-700">{trackedComplaint.description}</p>
                  <button
                    type="button"
                    onClick={() => setSelectedComplaintId(trackedComplaint.id)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800"
                  >
                    Open Full Timeline & Evidence
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Notification Center ({unreadCount} unread)
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark All Read</span>
                  </button>
                )}
              </div>
              <div className="divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No notifications received yet.
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.read) markNotificationRead(n.id);
                        setSelectedComplaintId(n.complaintId);
                      }}
                      className={`px-5 py-4 cursor-pointer hover:bg-slate-50 flex items-start justify-between gap-4 ${
                        !n.read ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {n.title}
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                        <div className="text-[11px] font-mono text-slate-400 mt-1.5">
                          {formatRelativeDate(n.createdAt)} · {n.complaintId}
                        </div>
                      </div>
                      {!n.read && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-100 text-blue-800 shrink-0">
                          Unread
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-5">
              <h2 className="text-base font-bold text-slate-900">My Profile</h2>

              <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-slate-200">
                <div className="w-16 h-16 rounded-full overflow-hidden border border-slate-200 bg-blue-50 flex items-center justify-center text-lg font-bold text-blue-700 shrink-0">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user.name.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{avatarBusy ? 'Uploading...' : 'Change Picture'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={avatarBusy}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setAvatarBusy(true);
                          setAvatarError(null);
                          try {
                            const up = await uploadFiles([file]);
                            const url = up.attachments[0]?.url;
                            if (url) await updateProfile({ avatarUrl: url });
                          } catch (err) {
                            setAvatarError(
                              err instanceof Error ? err.message : 'Upload failed.'
                            );
                          } finally {
                            setAvatarBusy(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                    {user.avatarUrl && (
                      <button
                        type="button"
                        disabled={avatarBusy}
                        onClick={() => updateProfile({ avatarUrl: null })}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  {avatarError && (
                    <div className="text-xs text-red-600">{avatarError}</div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Full Name</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{user.name}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Campus ID</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {user.campusId}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Role</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {USER_ROLE_LABELS[user.role]}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Email</div>
                  <div className="text-slate-800 mt-0.5">{user.email}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Department / Program</div>
                  <div className="text-slate-800 mt-0.5">
                    {user.departmentName || '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Phone</div>
                  <div className="text-slate-800 mt-0.5">{user.phone || '—'}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <ComplaintDetailModal
        complaintId={selectedComplaintId}
        currentUser={user}
        onClose={() => setSelectedComplaintId(null)}
        onUpdated={fetchData}
      />
    </div>
  );
}
