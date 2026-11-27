import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';

interface LandingPageProps {
  campusImages?: {
    heroImageUrl: string;
    facilityImageUrl: string;
  };
  onGetStarted: () => void;
}

export function LandingPage({
  campusImages,
  onGetStarted,
}: LandingPageProps) {
  const heroSrc =
    campusImages?.heroImageUrl ||
    '/assets/aistudio/image_7a991933.png';
  const facilitySrc =
    campusImages?.facilityImageUrl ||
    '/assets/aistudio/image_1cc27d78.png';
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MyCollegeGCETTS
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#workflow"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="#roles"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Roles
            </a>
            <a
              href="#privacy-ai"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Privacy & AI
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onGetStarted}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-blue-700">
                College Operations & Issue Resolution Platform
              </p>
              <h1
                className="mt-3 font-bold tracking-tight text-slate-900 text-balance leading-[1.12]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Transparent campus issue reporting, from classroom to repair.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                MyCollegeGCETTS empowers students, teachers, staff, and campus workers to report problems transparently, while Campus Administration triages, fixes, and resolves every issue on a single accountable workflow.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Sign In to Report Issues</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-200 relative">
                <img
                  src={heroSrc}
                  alt="College campus quadrangle and academic buildings"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column operational metrics strip below hero */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Complaint Categories
              </div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                10
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Electrical, IT, Lab, Safety & more
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                High-Priority SLA
              </div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                24h
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Configurable automatic escalation
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Access Roles
              </div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                5
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Student, Teacher, Staff, Worker, Admin
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="text-xs font-medium text-slate-500">
                Issue Reporting
              </div>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
                Sign-In
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Verified campus member access
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                01. End-to-End Resolution Accountability
              </h2>
              <p className="mt-3 text-slate-600 text-base">
                Every complaint receives a unique tracking ID, timestamped history, and deadline monitoring so nothing gets lost between departments.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-6">
              {[
                {
                  step: '01',
                  title: 'Submit with Evidence',
                  desc: 'Sign in to report problems with photos, video clips, and building or room details.',
                },
                {
                  step: '02',
                  title: 'AI-Assisted Triage',
                  desc: 'Gemini AI suggests category, priority, department routing, and duplicate matches for admin review.',
                },
                {
                  step: '03',
                  title: 'Administration Action & Fix',
                  desc: 'Administrators fix reported issues, coordinate campus teams, and upload completion photographs.',
                },
                {
                  step: '04',
                  title: 'Verify & Escalate',
                  desc: 'Reporters confirm closure or reopen unresolved fixes, while overdue tickets auto-escalate.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="p-6 rounded-xl border border-slate-200 bg-slate-50/50"
                >
                  <div className="font-mono text-sm font-bold text-blue-700 tabular-nums">
                    {item.step}
                  </div>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Roles Matrix */}
        <section id="roles" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
              02. Dedicated Workspaces for Every Campus Role
            </h2>
            <p className="mt-3 text-slate-600 text-base">
              Server-enforced role-based access control ensures every member sees only the tools and records permitted for their responsibility.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="p-6 bg-white border border-slate-200 rounded-xl">
              <Building2 className="w-5 h-5 text-blue-700" />
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Students, Teachers, Staff & Workers
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Submit electrical, plumbing, lab, IT, cleanliness, or safety reports; track real-time timelines; receive instant notifications; and confirm or reopen resolutions.
              </p>
            </div>

            <div className="p-6 bg-white border border-slate-200 rounded-xl">
              <Wrench className="w-5 h-5 text-purple-700" />
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Campus Administration Resolution
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Review incoming reports, prioritize repairs, fix problems with completion photos, coordinate departments, and update statuses transparently.
              </p>
            </div>

            <div className="p-6 bg-white border border-slate-200 rounded-xl">
              <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Governance, Analytics & SLA
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                Manage campus users, configure SLA deadlines, print location QR codes, inspect building analytics, and audit sensitive safety cases.
              </p>
            </div>
          </div>
        </section>

        {/* Privacy & AI Split */}
        <section id="privacy-ai" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5">
              <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={facilitySrc}
                  alt="University engineering laboratory and smart classroom"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 text-balance">
                  03. Privacy-First Safety Reporting & Responsible AI
                </h2>
                <p className="mt-3 text-slate-600 text-base leading-relaxed">
                  Sensitive reports such as ragging, harassment, or campus safety incidents are isolated with restricted permissions and never exposed to general dashboards or external AI models.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-blue-700" />
                    <span>Protected Identity Vault</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Anonymous submissions conceal reporter identity across standard views while keeping internal notification delivery intact.
                  </p>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Sparkles className="w-4 h-4 text-violet-700" />
                    <span>Human-Reviewed AI Triage</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Gemini recommends categories, departments, and duplicates without personal PII—and never auto-rejects safety or harassment complaints.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Automated server-side deadline checks flag overdue tasks before issues stall.
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="font-semibold text-slate-800">
            MyCollegeGCETTS · Smart College Complaint & Issue Management System
          </div>
          <div>
            Transparent Campus Maintenance, Safety & Accountability
          </div>
        </div>
      </footer>
    </div>
  );
}
