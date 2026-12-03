import { useEffect, useMemo, useState } from "react";
import { useLeads } from "../context/LeadContext";
import {
  pipelineStages,
  stageProbabilities,
  isClosedStage,
  formatCurrency,
  cn,
} from "../lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Legend,
  AreaChart,
  Area,
} from "recharts";
import { format, subDays, startOfMonth, differenceInDays } from "date-fns";

const COLORS = ["#026cfe", "#0ea5e9", "#8b5cf6", "#10b981", "#f59e0b", "#ec4899", "#14b8a6"];
const FUNNEL_ORDER = ["New Lead", "Contacted", "Discovery Done", "Proposal Sent", "Won ✅"];

function CustomTooltipCurrency({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 p-3 shadow-md rounded-lg">
        <p className="font-bold text-gray-900 dark:text-white text-xs mb-1">{label}</p>
        {payload.map((item, i) => (
          <p key={i} className="text-[#026cfe] dark:text-blue-400 font-semibold text-xs">
            {item.name ? `${item.name}: ` : ""}
            {formatCurrency(item.value)}
          </p>
        ))}
      </div>
    );
  }
  return null;
}

function CustomTooltipCount({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 p-3 shadow-md rounded-lg">
        <p className="font-bold text-gray-900 dark:text-white text-xs mb-1">
          {label || payload[0].name}
        </p>
        <p className="text-[#026cfe] dark:text-blue-400 font-semibold text-xs">
          Count: {payload[0].value}
        </p>
      </div>
    );
  }
  return null;
}

const RANGES = [
  { id: "all", label: "All Time" },
  { id: "90d", label: "Last 90d" },
  { id: "30d", label: "Last 30d" },
  { id: "month", label: "This Month" },
];

export default function Analytics() {
  const { leads, crmSettings, loading, error, fetchStageChangeActivities } = useLeads();
  const [range, setRange] = useState("all");
  const [stageEvents, setStageEvents] = useState([]);

  useEffect(() => {
    let active = true;
    fetchStageChangeActivities().then((rows) => {
      if (active) setStageEvents(rows || []);
    });
    return () => {
      active = false;
    };
  }, [fetchStageChangeActivities]);

  const scopedLeads = useMemo(() => {
    const now = new Date();
    let cutoff = null;
    if (range === "30d") cutoff = subDays(now, 30);
    else if (range === "90d") cutoff = subDays(now, 90);
    else if (range === "month") cutoff = startOfMonth(now);

    if (!cutoff) return leads;
    return leads.filter((l) => (l.created_at ? new Date(l.created_at) >= cutoff : true));
  }, [leads, range]);

  const {
    pipelineData,
    funnelData,
    serviceData,
    sourceData,
    revenueData,
    winLossData,
    lostReasonData,
    monthlyTrendData,
    kpis,
  } = useMemo(() => {
    const pData = pipelineStages.map((stage) => ({
      name: stage,
      count: scopedLeads.filter((l) => l.pipeline_stage === stage).length,
    }));

    // Stage-to-stage conversion funnel combining current stage depth + activity history
    const eventsByLead = new Map();
    stageEvents.forEach((ev) => {
      if (!eventsByLead.has(ev.lead_id)) eventsByLead.set(ev.lead_id, new Set());
      const set = eventsByLead.get(ev.lead_id);
      if (ev.metadata?.from) set.add(ev.metadata.from);
      if (ev.metadata?.to) set.add(ev.metadata.to);
    });

    const stageCounts = FUNNEL_ORDER.map((stage, stageIdx) => {
      let reached = 0;
      scopedLeads.forEach((lead) => {
        const currentIdx = FUNNEL_ORDER.indexOf(lead.pipeline_stage);
        const hist = eventsByLead.get(lead.id);
        const passedViaCurrent = currentIdx >= stageIdx;
        const passedViaHistory =
          hist &&
          Array.from(hist).some((s) => FUNNEL_ORDER.indexOf(s) >= stageIdx);
        if (stageIdx === 0 || passedViaCurrent || passedViaHistory) {
          reached += 1;
        }
      });
      return { stage, reached };
    });

    const topCount = stageCounts[0]?.reached || 0;
    const fData = stageCounts.map((item, idx) => {
      const prevCount = idx > 0 ? stageCounts[idx - 1].reached : item.reached;
      const stepRate = prevCount > 0 ? Math.round((item.reached / prevCount) * 100) : 0;
      const overallRate = topCount > 0 ? Math.round((item.reached / topCount) * 100) : 0;
      return {
        ...item,
        stepRate: idx === 0 ? 100 : stepRate,
        overallRate,
      };
    });

    const allServiceKeys = Array.from(
      new Set([...crmSettings.services, ...scopedLeads.map((l) => l.service_needed || "Other")])
    );

    const sData = allServiceKeys
      .map((service) => ({
        name: service,
        value: scopedLeads.filter((l) => (l.service_needed || "Other") === service).length,
      }))
      .filter((s) => s.value > 0);

    const rData = allServiceKeys
      .map((service) => {
        const serviceLeads = scopedLeads.filter((l) => (l.service_needed || "Other") === service);
        const totalValue = serviceLeads.reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);
        return { name: service, revenue: totalValue };
      })
      .filter((r) => r.revenue > 0);

    const sourceMap = new Map();
    scopedLeads.forEach((l) => {
      const src = l.lead_source || "Unspecified";
      sourceMap.set(src, (sourceMap.get(src) || 0) + 1);
    });
    const srcData = Array.from(sourceMap.entries()).map(([name, value]) => ({ name, value }));

    const wonLeads = scopedLeads.filter((l) => l.pipeline_stage === "Won ✅");
    const lostLeads = scopedLeads.filter((l) => l.pipeline_stage === "Lost ❌");
    const wlData = [
      { name: "Won", value: wonLeads.length },
      { name: "Lost", value: lostLeads.length },
    ].filter((w) => w.value > 0);

    const lostMap = new Map();
    lostLeads.forEach((l) => {
      const reason = l.lost_reason || "Not Specified";
      lostMap.set(reason, (lostMap.get(reason) || 0) + 1);
    });
    const lrData = Array.from(lostMap.entries()).map(([name, count]) => ({ name, count }));

    const monthBuckets = new Map();
    scopedLeads.forEach((l) => {
      if (!l.created_at) return;
      const d = new Date(l.created_at);
      const key = format(d, "yyyy-MM");
      const label = format(d, "MMM yy");
      if (!monthBuckets.has(key)) {
        monthBuckets.set(key, { key, month: label, leads: 0, wonRevenue: 0 });
      }
      const bucket = monthBuckets.get(key);
      bucket.leads += 1;
      if (l.pipeline_stage === "Won ✅") {
        bucket.wonRevenue += Number(l.deal_value) || 0;
      }
    });
    const trendData = Array.from(monthBuckets.values()).sort((a, b) => a.key.localeCompare(b.key));

    const wonRevenue = wonLeads.reduce((a, l) => a + (Number(l.deal_value) || 0), 0);
    const avgDeal = wonLeads.length ? wonRevenue / wonLeads.length : 0;
    const weightedForecast = scopedLeads
      .filter((l) => !isClosedStage(l.pipeline_stage))
      .reduce(
        (a, l) => a + (Number(l.deal_value) || 0) * (stageProbabilities[l.pipeline_stage] ?? 0.1),
        0
      );
    const resolved = wonLeads.length + lostLeads.length;
    const closeRate = resolved ? ((wonLeads.length / resolved) * 100).toFixed(1) : "0.0";

    const cycleDays = wonLeads
      .filter((l) => l.created_at && l.won_at)
      .map((l) => Math.max(0, differenceInDays(new Date(l.won_at), new Date(l.created_at))));
    const avgCycle = cycleDays.length
      ? `${Math.round(cycleDays.reduce((a, b) => a + b, 0) / cycleDays.length)}d`
      : "—";

    return {
      pipelineData: pData,
      funnelData: fData,
      serviceData: sData,
      sourceData: srcData,
      revenueData: rData,
      winLossData: wlData,
      lostReasonData: lrData,
      monthlyTrendData: trendData,
      kpis: { avgDeal, weightedForecast, closeRate, avgCycle },
    };
  }, [scopedLeads, stageEvents, crmSettings.services]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading analytics...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const cardClass =
    "bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 shadow-sm rounded-2xl p-6";

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
            Analytics Overview
          </h1>
          <p className="text-gray-500 dark:text-gray-400 font-medium mt-1 text-sm">
            Pipeline velocity, stage conversion funnel, lead sources, and win/loss diagnostics.
          </p>
        </div>

        <div className="inline-flex bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              onClick={() => setRange(r.id)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-bold transition-colors",
                range === r.id
                  ? "bg-[#026cfe] text-white"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={cardClass}>
          <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Weighted Forecast
          </div>
          <div className="text-2xl font-bold font-syne text-[#026cfe] dark:text-blue-400 mt-1">
            {formatCurrency(kpis.weightedForecast)}
          </div>
        </div>
        <div className={cardClass}>
          <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Resolved Win Rate
          </div>
          <div className="text-2xl font-bold font-syne text-emerald-600 dark:text-emerald-400 mt-1">
            {kpis.closeRate}%
          </div>
        </div>
        <div className={cardClass}>
          <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Avg Won Deal
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-1">
            {formatCurrency(kpis.avgDeal)}
          </div>
        </div>
        <div className={cardClass}>
          <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
            Avg Sales Cycle
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-1">
            {kpis.avgCycle}
          </div>
        </div>
      </div>

      {/* Stage-to-Stage Conversion Funnel */}
      <div className={cardClass}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white">
              Stage-to-Stage Conversion Funnel
            </h2>
            <p className="text-xs text-gray-400">
              Percentage of leads advancing through each pipeline milestone
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {funnelData.map((step, idx) => (
            <div key={step.stage} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-gray-800 dark:text-gray-200">{step.stage}</span>
                <div className="flex items-center gap-3">
                  <span className="text-gray-500 dark:text-gray-400">
                    {step.reached} lead(s) ({step.overallRate}% of total)
                  </span>
                  {idx > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-[#026cfe] dark:text-blue-300 font-bold">
                      {step.stepRate}% from prev
                    </span>
                  )}
                </div>
              </div>
              <div className="h-3 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(step.overallRate, step.reached > 0 ? 4 : 0)}%`,
                    backgroundColor: COLORS[idx % COLORS.length],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Monthly Revenue Trend */}
        <div className={cn(cardClass, "lg:col-span-2")}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Monthly Won Revenue Trend
          </h2>
          <div className="h-[260px] w-full">
            {monthlyTrendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                Not enough data to graph
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrendData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="month" stroke="#9ca3af" tick={{ fontSize: 12 }} />
                  <YAxis stroke="#9ca3af" tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltipCurrency />} />
                  <Area
                    type="monotone"
                    dataKey="wonRevenue"
                    name="Won Revenue"
                    stroke="#026cfe"
                    fill="#026cfe"
                    fillOpacity={0.18}
                    strokeWidth={2.5}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Service Demand Pie */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Leads by Service
          </h2>
          <div className="h-[290px] w-full">
            {serviceData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                Not enough data to graph
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={serviceData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={95}
                    dataKey="value"
                    innerRadius={55}
                    paddingAngle={4}
                  >
                    {serviceData.map((_, index) => (
                      <Cell key={`srv-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltipCount />} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Lead Source Distribution */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Lead Source Distribution
          </h2>
          <div className="h-[290px] w-full">
            {sourceData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                Not enough data to graph
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sourceData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={95}
                    dataKey="value"
                    innerRadius={55}
                    paddingAngle={4}
                  >
                    {sourceData.map((_, index) => (
                      <Cell key={`src-${index}`} fill={COLORS[(index + 2) % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltipCount />} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Pipeline Stages Bar */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Current Pipeline Distribution
          </h2>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineData} margin={{ top: 20, right: 20, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11 }}
                  stroke="#9ca3af"
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis allowDecimals={false} stroke="#9ca3af" axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(148,163,184,0.1)" }} content={<CustomTooltipCount />} />
                <Bar dataKey="count" fill="#026cfe" radius={[4, 4, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Revenue Potential by Service */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Revenue Potential by Service
          </h2>
          <div className="h-[290px] w-full">
            {revenueData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                Not enough data to graph
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={revenueData}
                  layout="vertical"
                  margin={{ top: 0, right: 20, left: 20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e5e7eb" />
                  <XAxis type="number" stroke="#9ca3af" axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke="#6b7280"
                    tick={{ fontSize: 11, fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    width={110}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148,163,184,0.1)" }}
                    content={<CustomTooltipCurrency />}
                  />
                  <Bar dataKey="revenue" name="Value" fill="#10b981" radius={[0, 4, 4, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Win / Loss Ratio */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Win / Loss Ratio
          </h2>
          <div className="h-[280px] w-full">
            {winLossData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                Resolve deals to see win/loss ratio
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={winLossData}
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {winLossData.map((entry, index) => (
                      <Cell
                        key={`wl-${index}`}
                        fill={entry.name === "Won" ? "#10b981" : "#f43f5e"}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltipCount />} />
                  <Legend verticalAlign="bottom" height={36} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Lost Reasons */}
        <div className={cardClass}>
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white mb-4">
            Lost Deal Reasons
          </h2>
          <div className="h-[280px] w-full">
            {lostReasonData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-gray-400 font-medium">
                No lost deal reasons recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={lostReasonData} margin={{ top: 15, right: 20, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#9ca3af" />
                  <YAxis allowDecimals={false} stroke="#9ca3af" />
                  <Tooltip content={<CustomTooltipCount />} />
                  <Bar dataKey="count" fill="#f43f5e" radius={[4, 4, 0, 0]} barSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
