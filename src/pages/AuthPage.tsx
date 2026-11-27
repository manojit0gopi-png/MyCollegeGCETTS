import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Info,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { Department, UserRole } from '../types';

interface AuthPageProps {
  onBackToLanding: () => void;
}

const REGISTRATION_ROLES: Array<{
  role: UserRole;
  label: string;
  emailLabel: string;
  emailPlaceholder: string;
  deptLabel: string;
  deptPlaceholder: string;
}> = [
  {
    role: 'student',
    label: 'Student',
    emailLabel: 'Student Email',
    emailPlaceholder: 'student@campuscare.edu',
    deptLabel: 'Academic Program',
    deptPlaceholder: 'e.g., B.Tech Computer Science',
  },
  {
    role: 'teacher',
    label: 'Teacher',
    emailLabel: 'Teacher Email',
    emailPlaceholder: 'faculty@campuscare.edu',
    deptLabel: 'Academic Department',
    deptPlaceholder: 'e.g., Electronics & Communication',
  },
  {
    role: 'staff',
    label: 'Staff',
    emailLabel: 'Staff Email',
    emailPlaceholder: 'staff@campuscare.edu',
    deptLabel: 'Office / Unit',
    deptPlaceholder: 'e.g., Academic Administration',
  },
  {
    role: 'worker',
    label: 'Worker',
    emailLabel: 'Worker Email',
    emailPlaceholder: 'worker@campuscare.edu',
    deptLabel: 'Maintenance Department',
    deptPlaceholder: 'Select maintenance department',
  },
  {
    role: 'admin',
    label: 'Admin',
    emailLabel: 'Admin Email',
    emailPlaceholder: 'admin@campuscare.edu',
    deptLabel: 'Administrative Office',
    deptPlaceholder: 'e.g., Campus Administration',
  },
];

export function AuthPage({ onBackToLanding }: AuthPageProps) {
  const { login, register, health } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');

  // Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register state
  const [regRole, setRegRole] = useState<UserRole>('student');
  const [regEmail, setRegEmail] = useState('');
  const [regName, setRegName] = useState('');
  const [regDeptId, setRegDeptId] = useState('');
  const [regDept, setRegDept] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);

  // Reset state
  const [resetCampusId, setResetCampusId] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetPassword, setResetPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(identifier, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    apiRequest<{ departments: Department[] }>('/api/locations')
      .then((res) => {
        if (res.departments?.length) {
          setDepartments(res.departments);
          setRegDeptId((prev) => prev || res.departments[0].id);
        }
      })
      .catch(() => {
        // ignore if server unavailable
      });
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await register({
        email: regEmail,
        name: regName,
        password: regPassword,
        role: regRole,
        departmentId: regRole === 'worker' && regDeptId ? regDeptId : undefined,
        departmentName: regRole === 'worker' ? undefined : regDept,
        phone: regPhone,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          campusId: resetCampusId,
          email: resetEmail,
          newPassword: resetPassword,
        }),
      });
      setSuccessMsg(res.message);
      setMode('login');
      setIdentifier(resetCampusId);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to MyCollegeGCETTS Overview</span>
          </button>
          <div className="text-lg font-bold text-slate-900">MyCollegeGCETTS</div>
        </div>

        {/* Honest Development / Demo Mode Disclosure */}
        <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
          <div className="text-xs text-blue-900 leading-relaxed">
            <strong>Local Express Server Mode (Firebase Unavailable):</strong>{' '}
            Firebase cloud provisioning was declined for this environment, so MyCollegeGCETTS is operating on its persistent local Express API server with real bcrypt password hashing, JWT RBAC, local file uploads, SSE notifications, and server-side SLA escalation.
            {health && !health.geminiConfigured && (
              <span>
                {' '}
                Configure <code className="font-mono">GEMINI_API_KEY</code> in Settings &gt; Secrets to enable live Gemini AI triage.
              </span>
            )}
          </div>
        </div>

        <div>
          {/* Main Auth Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Account Registration
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                  mode === 'reset'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Reset Password
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {successMsg && (
              <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {successMsg}
              </div>
            )}

            {mode === 'login' && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Sign in to MyCollegeGCETTS
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Use your Campus ID (e.g., STU-2026-101) or institutional email.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student / Staff ID or Email
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="STU-2026-101 or name@campuscare.edu"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{busy ? 'Signing In...' : 'Sign In'}</span>
                </button>
              </form>
            )}

            {mode === 'register' && (() => {
              const activeRoleMeta =
                REGISTRATION_ROLES.find((r) => r.role === regRole) ||
                REGISTRATION_ROLES[0];
              return (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">
                      Account Registration
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                      Register a Student, Teacher, Staff, Maintenance Worker, or Administrator account for MyCollegeGCETTS.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Account Role
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {REGISTRATION_ROLES.map((item) => (
                        <button
                          key={item.role}
                          type="button"
                          onClick={() => setRegRole(item.role)}
                          className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-colors ${
                            regRole === item.role
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {activeRoleMeta.emailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder={activeRoleMeta.emailPlaceholder}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        {activeRoleMeta.deptLabel}
                      </label>
                      {regRole === 'worker' && departments.length > 0 ? (
                        <select
                          value={regDeptId}
                          onChange={(e) => setRegDeptId(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {departments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={regDept}
                          onChange={(e) => setRegDept(e.target.value)}
                          placeholder={activeRoleMeta.deptPlaceholder}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="text"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+1-555-0100"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password (8+ characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {busy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <UserPlus className="w-4 h-4" />
                    )}
                    <span>Create {activeRoleMeta.label} Account</span>
                  </button>
                </form>
              );
            })()}

            {mode === 'reset' && (
              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Reset Account Password
                  </h1>
                  <p className="text-xs text-slate-500 mt-1">
                    Verify your Campus ID and registered email to set a new password.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Campus ID
                  </label>
                  <input
                    type="text"
                    required
                    value={resetCampusId}
                    onChange={(e) => setResetCampusId(e.target.value)}
                    placeholder="STU-2026-101"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Registered Email
                  </label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="aarav.sharma@campuscare.edu"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Password (8+ characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={resetPassword}
                    onChange={(e) => setResetPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>Reset Password</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
