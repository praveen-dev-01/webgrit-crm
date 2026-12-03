import { useMemo, useState } from "react";
import { useLeads } from "../context/LeadContext";
import { useAuth } from "../context/AuthContext";
import {
  formatCurrency,
  stageColors,
  pipelineStages,
  stageProbabilities,
  isClosedStage,
  cn,
} from "../lib/utils";
import {
  Users,
  TrendingUp,
  IndianRupee,
  Activity,
  Clock,
  AlertCircle,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { isToday, isBefore, startOfToday, parseISO, subDays, startOfMonth } from "date-fns";
import { Link } from "react-router-dom";
import LeadDetailPanel from "../components/LeadDetailPanel";

const RANGE_OPTIONS = [
  { id: "all", label: "All Time" },
  { id: "month", label: "This Month" },
  { id: "30d", label: "Last 30 Days" },
  { id: "7d", label: "Last 7 Days" },
];

export default function Dashboard() {
  const { leads, profiles, loading, error } = useLeads();
  const { user } = useAuth();
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [range, setRange] = useState("month");
  const [onlyMine, setOnlyMine] = useState(false);

  const userId = user?.id;

  const teamLeads = useMemo(() => {
    if (!onlyMine || !userId) return leads;
    return leads.filter((l) => l.assigned_to === userId);
  }, [leads, onlyMine, userId]);

  const scopedLeads = useMemo(() => {
    const now = new Date();
    let cutoff = null;
    if (range === "7d") cutoff = subDays(now, 7);
    else if (range === "30d") cutoff = subDays(now, 30);
    else if (range === "month") cutoff = startOfMonth(now);

    if (!cutoff) return teamLeads;
    return teamLeads.filter((l) => (l.created_at ? new Date(l.created_at) >= cutoff : true));
  }, [teamLeads, range]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading dashboard...</div>;
  if (error) {
    return (
      <div className="text-red-500 p-4 font-medium bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg">
        Error: {error}
      </div>
    );
  }

  const totalLeads = scopedLeads.length;
  const wonLeads = scopedLeads.filter((l) => l.pipeline_stage === "Won ✅");
  const wonClientsCount = wonLeads.length;
  const conversionRate = totalLeads ? ((wonClientsCount / totalLeads) * 100).toFixed(1) : 0;

  const revenueWon = wonLeads.reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);

  const openDeals = scopedLeads.filter((l) => !isClosedStage(l.pipeline_stage));
  const pipelineValue = openDeals.reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);

  // Fixed Forecast: Discovery Done + Proposal Sent (hot stages) + Weighted Forecast
  const potentialRevenue = scopedLeads
    .filter((l) => ["Discovery Done", "Proposal Sent"].includes(l.pipeline_stage))
    .reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);

  const weightedForecast = openDeals.reduce(
    (acc, l) =>
      acc + (Number(l.deal_value) || 0) * (stageProbabilities[l.pipeline_stage] ?? 0.1),
    0
  );

  // Exclude Won/Lost from actionable follow-ups (across all active leads, independent of created_at range)
  const today = startOfToday();
  const actionableLeads = teamLeads
    .filter((l) => {
      if (!l.follow_up_date || isClosedStage(l.pipeline_stage)) return false;
      const date = parseISO(l.follow_up_date);
      return isBefore(date, today) || isToday(date);
    })
    .sort((a, b) => new Date(a.follow_up_date) - new Date(b.follow_up_date));

  const recentLeads = scopedLeads.slice(0, 6);

  const stats = [
    {
      label: "Total Leads",
      value: totalLeads,
      sub: `${openDeals.length} open in pipeline`,
      icon: Users,
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-100 dark:bg-blue-500/15",
    },
    {
      label: "Won Clients",
      value: `${wonClientsCount} (${conversionRate}%)`,
      sub: "Overall win rate",
      icon: TrendingUp,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-100 dark:bg-emerald-500/15",
    },
    {
      label: "Revenue Won",
      value: formatCurrency(revenueWon),
      sub: "Closed deals total",
      icon: IndianRupee,
      color: "text-[#026cfe] dark:text-blue-400",
      bg: "bg-[#026cfe]/10 dark:bg-blue-500/15",
    },
    {
      label: "Open Pipeline",
      value: formatCurrency(pipelineValue),
      sub: `Weighted: ${formatCurrency(weightedForecast)}`,
      icon: Activity,
      color: "text-orange-600 dark:text-orange-400",
      bg: "bg-orange-100 dark:bg-orange-500/15",
    },
    {
      label: "Forecast (Hot)",
      value: formatCurrency(potentialRevenue),
      sub: "Discovery & Proposal",
      icon: Sparkles,
      color: "text-purple-600 dark:text-purple-400",
      bg: "bg-purple-100 dark:bg-purple-500/15",
    },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-syne tracking-tight text-gray-900 dark:text-white">
            Dashboard overview
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Real-time snapshot of your agency pipeline and follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profiles.length > 0 && (
            <button
              onClick={() => setOnlyMine((v) => !v)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors",
                onlyMine
                  ? "bg-[#026cfe] text-white border-[#026cfe]"
                  : "bg-white dark:bg-slate-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10"
              )}
            >
              {onlyMine ? "My Leads" : "All Team"}
            </button>
          )}
          <div className="inline-flex bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl p-1">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setRange(opt.id)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-bold transition-colors",
                  range === opt.id
                    ? "bg-[#026cfe] text-white"
                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((stat, i) => {
          const Icon = stat.icon;
          return (
            <div
              key={i}
              className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 shadow-sm p-5 rounded-2xl hover:border-gray-300 dark:hover:border-white/20 transition-colors"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className={`p-2.5 rounded-xl ${stat.bg} ${stat.color}`}>
                  <Icon size={20} />
                </div>
                <div className="text-gray-500 dark:text-gray-400 font-medium text-sm">
                  {stat.label}
                </div>
              </div>
              <div className="text-2xl font-bold text-gray-900 dark:text-white font-syne">
                {stat.value}
              </div>
              <div className="text-xs text-gray-400 dark:text-gray-500 mt-1 font-medium">
                {stat.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Stage Snapshot Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {pipelineStages.map((stage) => {
          const stageRows = scopedLeads.filter((l) => l.pipeline_stage === stage);
          const stageSum = stageRows.reduce((a, l) => a + (Number(l.deal_value) || 0), 0);
          return (
            <Link
              key={stage}
              to="/pipeline"
              className="bg-white dark:bg-slate-900/80 border border-gray-200 dark:border-white/10 rounded-xl p-3.5 hover:border-[#026cfe] transition-colors"
            >
              <div className="text-xs font-bold text-gray-500 dark:text-gray-400 truncate">
                {stage}
              </div>
              <div className="flex items-baseline justify-between mt-1.5">
                <span className="text-lg font-bold font-syne text-gray-900 dark:text-white">
                  {stageRows.length}
                </span>
                <span className="text-xs font-semibold text-[#026cfe] dark:text-blue-400">
                  {formatCurrency(stageSum)}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Action Needed */}
        <div className="lg:col-span-1 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-syne flex items-center gap-2 text-gray-900 dark:text-white">
              <AlertCircle className="text-amber-500" /> Action Needed ({actionableLeads.length})
            </h2>
            <Link
              to="/follow-ups"
              className="text-xs font-bold text-[#026cfe] hover:underline flex items-center gap-1"
            >
              View all <ArrowRight size={13} />
            </Link>
          </div>
          <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 shadow-sm rounded-2xl overflow-hidden">
            {actionableLeads.length === 0 ? (
              <div className="p-8 text-center text-gray-400 font-medium">
                All caught up! No active follow-ups due today.
              </div>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-white/10">
                {actionableLeads.slice(0, 8).map((lead) => {
                  const isPast = isBefore(parseISO(lead.follow_up_date), today);
                  return (
                    <li
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className="p-4 hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer transition flex items-start justify-between group"
                    >
                      <div>
                        <div className="font-semibold text-gray-900 dark:text-white group-hover:text-[#026cfe] transition-colors">
                          {lead.name}
                        </div>
                        <div className="text-xs font-semibold mt-1 flex items-center gap-1">
                          <Clock
                            size={13}
                            className={isPast ? "text-red-500" : "text-amber-500"}
                          />
                          <span className={isPast ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}>
                            {isPast ? `Overdue (${lead.follow_up_date})` : "Due Today"}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-medium bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 px-2 py-1 rounded">
                        {lead.service_needed}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Recent Leads Table */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold font-syne text-gray-900 dark:text-white">
              Recent Leads
            </h2>
            <Link
              to="/leads"
              className="text-xs font-bold text-[#026cfe] hover:underline flex items-center gap-1"
            >
              All leads <ArrowRight size={13} />
            </Link>
          </div>
          <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 shadow-sm rounded-2xl overflow-hidden overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-gray-50 dark:bg-white/5 text-gray-500 dark:text-gray-400 text-xs border-b border-gray-200 dark:border-white/10">
                  <th className="p-4 font-bold uppercase tracking-wider">Client</th>
                  <th className="p-4 font-bold uppercase tracking-wider">Service</th>
                  <th className="p-4 font-bold uppercase tracking-wider">Stage</th>
                  <th className="p-4 font-bold uppercase tracking-wider">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/10">
                {recentLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className="hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer transition"
                  >
                    <td className="p-4">
                      <div className="font-semibold text-gray-900 dark:text-white">{lead.name}</div>
                      {lead.company_name && (
                        <div className="text-xs text-gray-400">{lead.company_name}</div>
                      )}
                    </td>
                    <td className="p-4 text-gray-600 dark:text-gray-300 text-sm">
                      {lead.service_needed}
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          stageColors[lead.pipeline_stage] || stageColors["New Lead"]
                        }`}
                      >
                        {lead.pipeline_stage}
                      </span>
                    </td>
                    <td className="p-4 text-gray-900 dark:text-white font-semibold">
                      {formatCurrency(lead.deal_value)}
                    </td>
                  </tr>
                ))}
                {recentLeads.length === 0 && (
                  <tr>
                    <td colSpan="4" className="p-12 text-center text-gray-400 font-medium">
                      No leads found in this period. Click &quot;Add Lead&quot; to get started.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />
    </div>
  );
}
