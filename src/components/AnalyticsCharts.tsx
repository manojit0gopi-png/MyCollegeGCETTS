import type { AnalyticsSummary } from '../types';

export function AnalyticsCharts({ analytics }: { analytics: AnalyticsSummary }) {
  const maxCat = Math.max(1, ...analytics.byCategory.map((c) => c.count));
  const maxBuilding = Math.max(1, ...analytics.byBuilding.map((b) => b.count));
  const maxTrend = Math.max(
    1,
    ...analytics.monthlyTrends.flatMap((m) => [m.submitted, m.resolved])
  );

  // Build SVG points for monthly trends
  const chartW = 520;
  const chartH = 180;
  const padX = 36;
  const padY = 20;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;
  const stepX =
    analytics.monthlyTrends.length > 1
      ? plotW / (analytics.monthlyTrends.length - 1)
      : plotW;

  const submittedPoints = analytics.monthlyTrends
    .map((m, idx) => {
      const x = padX + idx * stepX;
      const y = padY + plotH - (m.submitted / maxTrend) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  const resolvedPoints = analytics.monthlyTrends
    .map((m, idx) => {
      const x = padX + idx * stepX;
      const y = padY + plotH - (m.resolved / maxTrend) * plotH;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* Top 2 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Complaints by Category */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Complaints by Category
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              Total: {analytics.total}
            </span>
          </div>
          <div className="space-y-2.5">
            {analytics.byCategory.slice(0, 8).map((item) => (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate pr-2">
                    {item.category}
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 font-semibold">
                    {item.count}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${(item.count / maxCat) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Complaints by Building */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Complaints by Building
            </h3>
            <span className="text-xs text-slate-500">
              Blue: Total · Red: Overdue
            </span>
          </div>
          <div className="space-y-3">
            {analytics.byBuilding.map((b) => (
              <div key={b.building} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate pr-2">
                    {b.building}
                  </span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {b.count} total
                    {b.overdue > 0 && (
                      <span className="text-red-600 font-semibold">
                        {' '}
                        ({b.overdue} overdue)
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                  <div
                    className="h-full bg-indigo-600"
                    style={{
                      width: `${((b.count - b.overdue) / maxBuilding) * 100}%`,
                    }}
                  />
                  {b.overdue > 0 && (
                    <div
                      className="h-full bg-red-600"
                      style={{ width: `${(b.overdue / maxBuilding) * 100}%` }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Monthly Trend + Resolution Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Monthly Complaint Trends (6 Months)
            </h3>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-blue-700 inline-block" />
                Submitted
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                Resolved
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48 overflow-visible">
            {[0, 0.5, 1].map((ratio) => {
              const y = padY + plotH - ratio * plotH;
              const val = Math.round(ratio * maxTrend);
              return (
                <g key={ratio}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartW - padX}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748B"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {submittedPoints && (
              <polyline
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={submittedPoints}
              />
            )}
            {resolvedPoints && (
              <polyline
                fill="none"
                stroke="#16A34A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={resolvedPoints}
              />
            )}

            {analytics.monthlyTrends.map((m, idx) => {
              const x = padX + idx * stepX;
              const ySub = padY + plotH - (m.submitted / maxTrend) * plotH;
              const yRes = padY + plotH - (m.resolved / maxTrend) * plotH;
              return (
                <g key={m.month}>
                  <circle cx={x} cy={ySub} r="4" fill="#1D4ED8" stroke="#fff" strokeWidth="1.5" />
                  <circle cx={x} cy={yRes} r="4" fill="#16A34A" stroke="#fff" strokeWidth="1.5" />
                  <text
                    x={x}
                    y={chartH - 2}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748B"
                  >
                    {m.month}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Resolution Time & Hotspots */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Resolution Velocity
            </h3>
            <div className="mt-3 p-4 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Average Resolution Time</div>
              <div className="text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {analytics.avgResolutionHours}h
              </div>
              <div className="text-xs text-slate-600 mt-1 tabular-nums">
                {analytics.resolvedCount + analytics.closedCount} of {analytics.total}{' '}
                complaints resolved
              </div>
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Most Problematic Locations
            </div>
            <div className="space-y-2">
              {analytics.topLocations.slice(0, 4).map((loc) => (
                <div
                  key={`${loc.building}-${loc.location}`}
                  className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-medium text-slate-800 truncate">
                      {loc.building}
                    </div>
                    <div className="text-slate-500 truncate">{loc.location}</div>
                  </div>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                    {loc.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Department Performance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Department-Wise Performance
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-5">Department</th>
                <th className="py-2.5 px-4 text-right">Assigned</th>
                <th className="py-2.5 px-4 text-right">Resolved / Closed</th>
                <th className="py-2.5 px-4 text-right">Completion Rate</th>
                <th className="py-2.5 px-5 text-right">Avg Resolution Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.departmentPerformance.map((dept) => {
                const rate =
                  dept.total > 0 ? Math.round((dept.resolved / dept.total) * 100) : 0;
                return (
                  <tr key={dept.department} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-medium text-slate-900">
                      {dept.department}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {dept.total}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                      {dept.resolved}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                      {rate}%
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700">
                      {dept.avgHours > 0 ? `${dept.avgHours}h` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
