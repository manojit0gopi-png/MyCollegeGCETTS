import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ClipboardList,
  LogOut,
  MapPin,
  Trash2,
  Upload,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { apiRequest, uploadFiles } from '../api/client';
import { ComplaintDetailModal } from '../components/ComplaintDetailModal';
import {
  PriorityTag,
  StatusTag,
  formatDeadlineCountdown,
  formatRelativeDate,
} from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import type { Complaint } from '../types';

export function WorkerDashboard() {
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

  const [tab, setTab] = useState<'tasks' | 'notifications' | 'profile'>('tasks');
  const [tasks, setTasks] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'open' | 'completed'>('all');

  const fetchTasks = useCallback(async () => {
    try {
      const res = await apiRequest<{ complaints: Complaint[] }>('/api/complaints');
      setTasks(res.complaints);
    } catch {
      // handled in UI
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks, lastUpdateTick]);

  const stats = useMemo(() => {
    const total = tasks.length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const resolved = tasks.filter((t) =>
      ['Resolved', 'Closed'].includes(t.status)
    ).length;
    const overdue = tasks.filter((t) => t.isOverdue).length;
    return { total, inProgress, resolved, overdue };
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    if (filter === 'open') {
      return tasks.filter((t) => !['Resolved', 'Closed', 'Rejected'].includes(t.status));
    }
    if (filter === 'completed') {
      return tasks.filter((t) => ['Resolved', 'Closed'].includes(t.status));
    }
    return tasks;
  }, [tasks, filter]);

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <aside className="lg:w-64 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between">
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
            <span className="text-lg font-bold text-slate-900">MyCollegeGCETTS</span>
            <span className="text-xs font-mono text-slate-500">{user.campusId}</span>
          </div>

          <nav className="p-3 space-y-1 flex lg:flex-col overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                tab === 'tasks'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              <span>Assigned Tasks</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('notifications')}
              className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                tab === 'notifications'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bell className="w-4 h-4" />
                <span>Notifications</span>
              </span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-mono font-semibold rounded bg-blue-700 text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                tab === 'profile'
                  ? 'bg-blue-50 text-blue-800'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <UserIcon className="w-4 h-4" />
              <span>Worker Profile</span>
            </button>
          </nav>
        </div>

        <div className="p-3 border-t border-slate-200 hidden lg:block">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-lg"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <Wrench className="w-4 h-4 text-blue-700" />
            <span className="font-semibold text-slate-900">
              Maintenance Technician Workspace
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">{user.departmentName}</span>
          </div>
          <button
            type="button"
            onClick={logout}
            className="lg:hidden text-xs font-semibold text-red-700"
          >
            Logout
          </button>
        </div>

        <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
          {tab === 'tasks' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Assigned Tasks</div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-slate-900">
                    {stats.total}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">In Progress</div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-purple-700">
                    {stats.inProgress}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Submitted / Verified</div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-emerald-700">
                    {stats.resolved}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Overdue Tasks</div>
                  <div className="mt-2 text-3xl font-bold font-mono tabular-nums text-red-600">
                    {stats.overdue}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-slate-900">
                    Assigned Maintenance Work Orders
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['all', 'open', 'completed'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFilter(f)}
                        className={`px-3 py-1 text-xs font-medium rounded-md capitalize ${
                          filter === f
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {loading ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    Loading assigned tasks...
                  </div>
                ) : visibleTasks.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No tasks in this queue.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {visibleTasks.map((task) => (
                      <div
                        key={task.id}
                        className="p-5 hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-4"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-bold text-blue-700">
                              {task.id}
                            </span>
                            <span>·</span>
                            <span>{task.category}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {task.buildingName}, {task.floor}, {task.room}
                            </span>
                          </div>
                          <div className="text-base font-semibold text-slate-900">
                            {task.title}
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {task.description}
                          </p>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500">
                            SLA: {formatDeadlineCountdown(task.deadlineAt, task.status)} · Evidence files: {task.attachments.length}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <PriorityTag priority={task.priority} isOverdue={task.isOverdue} />
                          <StatusTag status={task.status} />
                          <button
                            type="button"
                            onClick={() => setSelectedComplaintId(task.id)}
                            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition-colors"
                          >
                            Update Work & Photos
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Worker Notifications ({unreadCount} unread)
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
                        {formatRelativeDate(n.createdAt)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-lg space-y-4 text-sm">
              <h2 className="text-base font-bold text-slate-900">
                Technician Profile
              </h2>
              <div className="flex items-center gap-4 pb-3 border-b border-slate-200">
                <div className="w-14 h-14 rounded-full overflow-hidden border border-slate-200 bg-blue-50 flex items-center justify-center font-bold text-blue-700 shrink-0">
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
                        try {
                          const up = await uploadFiles([file]);
                          const url = up.attachments[0]?.url;
                          if (url) await updateProfile({ avatarUrl: url });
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
                      onClick={() => updateProfile({ avatarUrl: null })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 text-slate-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Name</span>
                <span className="font-semibold text-slate-900">{user.name}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Worker ID</span>
                <span className="font-mono font-semibold text-slate-900">
                  {user.campusId}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Assigned Department</span>
                <span className="text-slate-800">{user.departmentName}</span>
              </div>
            </div>
          )}
        </div>
      </main>

      <ComplaintDetailModal
        complaintId={selectedComplaintId}
        currentUser={user}
        onClose={() => setSelectedComplaintId(null)}
        onUpdated={fetchTasks}
      />
    </div>
  );
}
