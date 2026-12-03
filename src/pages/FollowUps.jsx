import { useState, useMemo } from "react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  isBefore,
  isToday,
  startOfToday,
  parseISO,
  format,
  addDays,
  differenceInCalendarDays,
} from "date-fns";
import {
  stageColors,
  pipelineStages,
  isClosedStage,
  formatCurrency,
  formatWhatsAppUrl,
  getRecommendedWhatsappTemplate,
  getNextMondayIso,
  interpolateTemplate,
  calculateLeadScore,
  cn,
} from "../lib/utils";
import {
  CalendarClock,
  AlertCircle,
  Clock,
  MessageCircle,
  CalendarPlus,
  CheckCircle2,
  ListChecks,
  Phone,
  Mail,
  Zap,
  Search,
  ChevronDown,
  Flame,
  AlertTriangle,
  Check,
} from "lucide-react";
import LeadDetailPanel from "../components/LeadDetailPanel";
import FollowUpSprintModal from "../components/FollowUpSprintModal";
import ScheduleTaskModal from "../components/ScheduleTaskModal";
import LostReasonModal from "../components/LostReasonModal";

export default function FollowUps() {
  const {
    leads,
    tasks,
    crmSettings,
    schemaStatus,
    loading,
    error,
    completeFollowUpTask,
    recordFollowUpOutcome,
    rescheduleFollowUp,
    completedTodayCount,
    logActivity,
  } = useLeads();
  const toast = useToast();

  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [isSprintOpen, setIsSprintOpen] = useState(false);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [pendingLostLead, setPendingLostLead] = useState(null);

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("All");
  const [sortBy, setSortBy] = useState("urgency"); // 'urgency' | 'value' | 'score'

  // Active popover state: { id: string, type: 'wa' | 'outcome' | 'reschedule' } | null
  const [openMenu, setOpenMenu] = useState(null);

  const { overdue, todayLeads, upcoming, sprintQueue, stats } = useMemo(() => {
    const today = startOfToday();
    const q = search.trim().toLowerCase();
    const categories = { overdue: [], todayLeads: [], upcoming: [] };

    leads.forEach((lead) => {
      if (!lead.follow_up_date || isClosedStage(lead.pipeline_stage)) return;
      if (stageFilter !== "All" && lead.pipeline_stage !== stageFilter) return;
      if (q) {
        const match =
          lead.name?.toLowerCase().includes(q) ||
          lead.company_name?.toLowerCase().includes(q) ||
          lead.phone_number?.toLowerCase().includes(q) ||
          lead.service_needed?.toLowerCase().includes(q) ||
          lead.notes?.toLowerCase().includes(q);
        if (!match) return;
      }

      const date = parseISO(lead.follow_up_date);
      if (isBefore(date, today)) categories.overdue.push(lead);
      else if (isToday(date)) categories.todayLeads.push(lead);
      else categories.upcoming.push(lead);
    });

    const sortFn = (a, b) => {
      if (sortBy === "value") {
        return (Number(b.deal_value) || 0) - (Number(a.deal_value) || 0);
      }
      if (sortBy === "score") {
        return calculateLeadScore(b) - calculateLeadScore(a);
      }
      return new Date(a.follow_up_date) - new Date(b.follow_up_date);
    };

    categories.overdue.sort(sortFn);
    categories.todayLeads.sort(sortFn);
    categories.upcoming.sort(sortFn);

    const sumVal = (arr) => arr.reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);

    const queue = [...categories.overdue, ...categories.todayLeads].sort(
      (a, b) => (Number(b.deal_value) || 0) - (Number(a.deal_value) || 0)
    );

    return {
      ...categories,
      sprintQueue: queue,
      stats: {
        overdueValue: sumVal(categories.overdue),
        todayValue: sumVal(categories.todayLeads),
        upcomingValue: sumVal(categories.upcoming),
      },
    };
  }, [leads, search, stageFilter, sortBy]);

  const openTasks = useMemo(() => {
    const leadMap = new Map(leads.map((l) => [l.id, l]));
    return tasks
      .filter((t) => !t.completed_at && leadMap.has(t.lead_id))
      .map((t) => ({ ...t, lead: leadMap.get(t.lead_id) }));
  }, [tasks, leads]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading follow-ups...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const today = startOfToday();

  const toggleMenu = (e, id, type) => {
    e.stopPropagation();
    setOpenMenu((prev) => (prev?.id === id && prev?.type === type ? null : { id, type }));
  };

  const handleQuickReschedule = async (e, lead, targetDate) => {
    e.stopPropagation();
    setOpenMenu(null);
    const res = await rescheduleFollowUp(lead.id, targetDate);
    if (res.success) toast.success(`Rescheduled ${lead.name} to ${targetDate}`);
    else toast.error(res.error || "Failed to reschedule");
  };

  const handleOutcome = async (e, lead, { outcome, days = 2, nextStage = null, channel = "call" }) => {
    e.stopPropagation();
    setOpenMenu(null);
    if (nextStage === "Lost ❌") {
      setPendingLostLead(lead);
      return;
    }
    const nextDate =
      nextStage === "Won ✅"
        ? null
        : format(addDays(startOfToday(), days), "yyyy-MM-dd");

    const res = await recordFollowUpOutcome({
      leadId: lead.id,
      outcome,
      channel,
      nextFollowUpDate: nextDate,
      nextStage,
    });

    if (res.success) {
      toast.success(
        nextStage
          ? `${lead.name} moved to ${nextStage}`
          : `Logged "${outcome}" · Next: ${nextDate}`
      );
    } else {
      toast.error(res.error || "Could not log outcome");
    }
  };

  const getUrgencyBadge = (dateStr) => {
    const d = parseISO(dateStr);
    const diff = differenceInCalendarDays(d, today);
    if (diff < 0) {
      return {
        text: `${Math.abs(diff)}d overdue`,
        cls: "bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30",
      };
    }
    if (diff === 0) {
      return {
        text: "Due Today",
        cls: "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30",
      };
    }
    return {
      text: `In ${diff}d (${format(d, "MMM dd")})`,
      cls: "bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30",
    };
  };

  const renderColumn = (
    title,
    items,
    totalVal,
    icon,
    colorClass,
    borderClass,
    emptyMsg,
    headerBgClass
  ) => (
    <div
      className={`rounded-2xl border ${borderClass} bg-gray-50/60 dark:bg-slate-900/70 shadow-sm flex flex-col min-h-[340px]`}
    >
      {/* Column Header */}
      <div
        className={cn(
          "px-4 py-3.5 border-b flex items-center justify-between gap-2 rounded-t-2xl",
          borderClass,
          headerBgClass
        )}
      >
        <div className="flex items-center gap-2">
          {icon}
          <h2 className={`text-base font-bold font-syne ${colorClass}`}>
            {title} ({items.length})
          </h2>
        </div>
        <span className="text-xs font-bold text-gray-700 dark:text-gray-200 bg-white/80 dark:bg-slate-800/80 px-2.5 py-0.5 rounded-full border border-gray-200/70 dark:border-white/10">
          {formatCurrency(totalVal)}
        </span>
      </div>

      {/* Column Cards */}
      <div className="p-3 space-y-3 flex-1">
        {items.length === 0 ? (
          <div className="h-full min-h-[220px] flex items-center justify-center p-6 text-center text-xs text-gray-400 font-medium border-2 border-dashed border-gray-200 dark:border-white/10 rounded-xl bg-white/60 dark:bg-white/[0.02]">
            {emptyMsg}
          </div>
        ) : (
          items.map((lead) => {
            const recommendedTpl = getRecommendedWhatsappTemplate(
              lead,
              crmSettings.whatsappTemplates
            );
            const recommendedText = interpolateTemplate(recommendedTpl.text, lead);
            const urgency = getUrgencyBadge(lead.follow_up_date);
            const score = calculateLeadScore(lead);
            const attempts = Number(lead.followup_attempts) || 0;
            const snoozes = Number(lead.snooze_count) || 0;

            return (
              <div
                key={lead.id}
                onClick={() => {
                  setOpenMenu(null);
                  setSelectedLeadId(lead.id);
                }}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 hover:border-[#026cfe] rounded-xl p-4 shadow-sm cursor-pointer transition-all space-y-3 group relative"
              >
                {/* Title + Deal Value */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-gray-900 dark:text-white text-base group-hover:text-[#026cfe] transition truncate">
                      {lead.name}
                    </div>
                    {lead.company_name && (
                      <div className="text-xs text-gray-400 truncate">{lead.company_name}</div>
                    )}
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-500/15 text-[#026cfe] dark:text-blue-300">
                    {formatCurrency(lead.deal_value)}
                  </span>
                </div>

                {/* Badges */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[11px] font-bold border",
                      stageColors[lead.pipeline_stage] || stageColors["New Lead"]
                    )}
                  >
                    {lead.pipeline_stage}
                  </span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[11px] font-bold border",
                      urgency.cls
                    )}
                  >
                    {urgency.text}
                  </span>
                  {score > 60 && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300">
                      <Flame size={10} /> {score}
                    </span>
                  )}
                  {attempts > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300">
                      Touch #{attempts}
                    </span>
                  )}
                  {snoozes >= 2 && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400">
                      <AlertTriangle size={10} /> {snoozes}x
                    </span>
                  )}
                </div>

                {/* Service / Phone / Note */}
                <div className="space-y-1">
                  <div className="text-xs text-gray-500 dark:text-gray-400 font-medium flex flex-wrap items-center gap-1.5">
                    <span className="bg-gray-100 dark:bg-white/10 px-2 py-0.5 rounded">
                      {lead.service_needed}
                    </span>
                    {lead.phone_number && <span>{lead.phone_number}</span>}
                  </div>
                  {lead.notes && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 italic">
                      &ldquo;{lead.notes.split("\n")[0]}&rdquo;
                    </p>
                  )}
                </div>

                {/* Actions Footer */}
                <div
                  className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-gray-100 dark:border-white/10"
                  onClick={(e) => e.stopPropagation()}
                >
                  {lead.phone_number && (
                    <a
                      href={`tel:${lead.phone_number}`}
                      onClick={() =>
                        logActivity(lead.id, "call", `Called ${lead.phone_number}`)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 rounded-lg hover:bg-blue-100 transition"
                    >
                      <Phone size={12} /> Call
                    </a>
                  )}

                  {lead.phone_number && (
                    <div className="relative inline-flex">
                      <a
                        href={formatWhatsAppUrl(lead.phone_number, recommendedText)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() =>
                          logActivity(
                            lead.id,
                            "whatsapp",
                            `Sent WhatsApp (${recommendedTpl.label})`
                          )
                        }
                        className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1.5 text-[11px] font-bold text-[#16a34a] dark:text-[#25D366] bg-[#25D366]/15 rounded-l-lg hover:bg-[#25D366]/25 transition"
                        title={`Recommended: ${recommendedTpl.label}`}
                      >
                        <MessageCircle size={12} /> WA
                      </a>
                      <button
                        type="button"
                        onClick={(e) => toggleMenu(e, lead.id, "wa")}
                        className="px-1 py-1.5 text-[#16a34a] dark:text-[#25D366] bg-[#25D366]/15 hover:bg-[#25D366]/25 rounded-r-lg border-l border-[#25D366]/20"
                        title="Choose WhatsApp template"
                      >
                        <ChevronDown size={12} />
                      </button>

                      {openMenu?.id === lead.id && openMenu?.type === "wa" && (
                        <div className="absolute left-0 top-8 z-40 w-60 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl shadow-xl p-2 space-y-1">
                          <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                            WhatsApp Templates
                          </div>
                          {crmSettings.whatsappTemplates.map((tpl) => {
                            const msg = interpolateTemplate(tpl.text, lead);
                            const isRec = tpl.id === recommendedTpl.id;
                            return (
                              <a
                                key={tpl.id}
                                href={formatWhatsAppUrl(lead.phone_number, msg)}
                                target="_blank"
                                rel="noreferrer"
                                onClick={() => {
                                  setOpenMenu(null);
                                  logActivity(lead.id, "whatsapp", `Sent WhatsApp (${tpl.label})`);
                                }}
                                className="block px-2.5 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs text-gray-700 dark:text-gray-200"
                              >
                                <div className="font-bold flex items-center justify-between">
                                  <span>{tpl.label}</span>
                                  {isRec && (
                                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
                                      Best
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-gray-400 truncate">{msg}</div>
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {lead.email && (
                    <a
                      href={`mailto:${lead.email}`}
                      onClick={() =>
                        logActivity(lead.id, "email", `Opened email to ${lead.email}`)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-500/15 rounded-lg hover:bg-purple-100 transition"
                    >
                      <Mail size={12} />
                    </a>
                  )}

                  {/* Log Outcome Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => toggleMenu(e, lead.id, "outcome")}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition shadow-sm"
                    >
                      <Check size={12} /> Outcome <ChevronDown size={11} />
                    </button>

                    {openMenu?.id === lead.id && openMenu?.type === "outcome" && (
                      <div className="absolute left-0 sm:right-0 sm:left-auto top-8 z-40 w-56 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl shadow-xl p-2 space-y-1">
                        <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Complete &amp; Next Step
                        </div>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOutcome(e, lead, { outcome: "No Answer", days: 2 })
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                        >
                          No Answer → +2d
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOutcome(e, lead, {
                              outcome: "WhatsApp / Follow-up Sent",
                              days: 2,
                              channel: "whatsapp",
                            })
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                        >
                          Message Sent → +2d
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOutcome(e, lead, {
                              outcome: "Spoke — Interested",
                              days: 3,
                            })
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-blue-600 dark:text-blue-400"
                        >
                          Spoke (Interested) → +3d
                        </button>
                        {lead.pipeline_stage !== "Proposal Sent" && (
                          <button
                            type="button"
                            onClick={(e) =>
                              handleOutcome(e, lead, {
                                outcome: "Sent Proposal",
                                days: 2,
                                nextStage: "Proposal Sent",
                              })
                            }
                            className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-purple-600 dark:text-purple-400"
                          >
                            Move to Proposal Sent → +2d
                          </button>
                        )}
                        <div className="border-t border-gray-100 dark:border-white/10 my-1" />
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOutcome(e, lead, {
                              outcome: "Deal Won",
                              nextStage: "Won ✅",
                            })
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-500/10 text-xs font-bold text-emerald-600 dark:text-emerald-400"
                        >
                          Mark Won ✅
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleOutcome(e, lead, {
                              outcome: "Deal Lost",
                              nextStage: "Lost ❌",
                            })
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-xs font-bold text-red-600 dark:text-red-400"
                        >
                          Mark Lost ❌
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Snooze Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={(e) => toggleMenu(e, lead.id, "reschedule")}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-bold text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 rounded-lg transition"
                    >
                      <CalendarPlus size={12} /> Snooze
                    </button>

                    {openMenu?.id === lead.id && openMenu?.type === "reschedule" && (
                      <div className="absolute right-0 top-8 z-40 w-52 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl shadow-xl p-2 space-y-1">
                        <button
                          type="button"
                          onClick={(e) =>
                            handleQuickReschedule(
                              e,
                              lead,
                              format(addDays(today, 1), "yyyy-MM-dd")
                            )
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                        >
                          Tomorrow (+1d)
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleQuickReschedule(
                              e,
                              lead,
                              format(addDays(today, 3), "yyyy-MM-dd")
                            )
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                        >
                          In 3 Days (+3d)
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleQuickReschedule(e, lead, getNextMondayIso(today))
                          }
                          className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs font-semibold text-gray-700 dark:text-gray-200"
                        >
                          Next Monday
                        </button>
                        <div className="pt-1 border-t border-gray-100 dark:border-white/10 px-1">
                          <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                            Custom Date
                          </label>
                          <input
                            type="date"
                            value={lead.follow_up_date || ""}
                            onChange={(e) => {
                              if (e.target.value) handleQuickReschedule(e, lead, e.target.value);
                            }}
                            className="w-full bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1 text-xs text-gray-800 dark:text-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div
      className="space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
            Follow-ups Queue
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1 font-medium text-sm">
            Overdue, Due Today, and Upcoming leads side by side.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsScheduleOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white text-sm font-bold hover:border-[#026cfe] transition-colors"
          >
            <CalendarPlus size={16} /> Schedule Task
          </button>
          <button
            type="button"
            disabled={sprintQueue.length === 0}
            onClick={() => setIsSprintOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#026cfe] hover:bg-[#0256cc] text-white text-sm font-bold shadow-md shadow-[#026cfe]/20 disabled:opacity-50"
          >
            <Zap size={16} /> Focus Sprint ({sprintQueue.length})
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900/90 border border-red-200/80 dark:border-red-500/20 rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
            Overdue At Risk
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-1">
            {overdue.length}{" "}
            <span className="text-sm font-semibold text-red-600 dark:text-red-400">
              ({formatCurrency(stats.overdueValue)})
            </span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-amber-200/80 dark:border-amber-500/20 rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Due Today
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-1">
            {todayLeads.length}{" "}
            <span className="text-sm font-semibold text-amber-600 dark:text-amber-400">
              ({formatCurrency(stats.todayValue)})
            </span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-blue-200/80 dark:border-blue-500/20 rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-[#026cfe] dark:text-blue-400">
            Upcoming
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-1">
            {upcoming.length}{" "}
            <span className="text-sm font-semibold text-[#026cfe] dark:text-blue-400">
              ({formatCurrency(stats.upcomingValue)})
            </span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-500/20 rounded-2xl p-4">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Completed Today
          </div>
          <div className="text-2xl font-bold font-syne text-emerald-600 dark:text-emerald-400 mt-1">
            {completedTodayCount}
          </div>
        </div>
      </div>

      {/* Filters & Sort Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter follow-ups by name, service, phone, or notes..."
            className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-white"
          />
        </div>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white"
        >
          <option value="All">All Active Stages</option>
          {pipelineStages
            .filter((s) => !isClosedStage(s))
            .map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-sm text-gray-900 dark:text-white"
        >
          <option value="urgency">Sort: Most Urgent</option>
          <option value="value">Sort: Highest Value (₹)</option>
          <option value="score">Sort: Highest Score</option>
        </select>
      </div>

      {/* Scheduled Tasks Section */}
      {schemaStatus.tasksTable && openTasks.length > 0 && (
        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-500/30 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 border-b border-indigo-200 dark:border-indigo-500/30 flex items-center gap-2 bg-indigo-50 dark:bg-indigo-500/10">
            <ListChecks className="text-indigo-600 dark:text-indigo-400" size={20} />
            <h2 className="text-lg font-bold font-syne text-indigo-700 dark:text-indigo-300">
              Scheduled Tasks ({openTasks.length})
            </h2>
          </div>
          <ul className="divide-y divide-gray-100 dark:divide-white/10">
            {openTasks.map((task) => (
              <li
                key={task.id}
                onClick={() => setSelectedLeadId(task.lead_id)}
                className="p-4 hover:bg-gray-50 dark:hover:bg-white/5 cursor-pointer flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-semibold text-gray-900 dark:text-white text-sm">
                    {task.title}{" "}
                    <span className="text-xs text-gray-400 font-normal">
                      — {task.lead?.name}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {task.task_type.toUpperCase()} ·{" "}
                    {format(new Date(task.due_at), "MMM dd, hh:mm a")}
                  </div>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    const r = await completeFollowUpTask(task.id);
                    if (r.success) toast.success("Task completed");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100 flex items-center gap-1"
                >
                  <CheckCircle2 size={14} /> Complete
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Three-Column Follow-up Board */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {renderColumn(
          "Overdue",
          overdue,
          stats.overdueValue,
          <AlertCircle className="text-red-600 dark:text-red-400" size={19} />,
          "text-red-700 dark:text-red-300",
          "border-red-200 dark:border-red-500/30",
          "Great job! No overdue follow-ups.",
          "bg-red-50 dark:bg-red-500/10"
        )}

        {renderColumn(
          "Due Today",
          todayLeads,
          stats.todayValue,
          <Clock className="text-amber-600 dark:text-amber-400" size={19} />,
          "text-amber-700 dark:text-amber-300",
          "border-amber-200 dark:border-amber-500/30",
          "No follow-ups scheduled for today.",
          "bg-amber-50 dark:bg-amber-500/10"
        )}

        {renderColumn(
          "Upcoming",
          upcoming,
          stats.upcomingValue,
          <CalendarClock className="text-[#026cfe] dark:text-blue-400" size={19} />,
          "text-[#026cfe] dark:text-blue-300",
          "border-blue-200 dark:border-blue-500/30",
          "No upcoming follow-ups scheduled.",
          "bg-blue-50 dark:bg-blue-500/10"
        )}
      </div>

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />

      <FollowUpSprintModal
        isOpen={isSprintOpen}
        onClose={() => setIsSprintOpen(false)}
        queue={sprintQueue}
      />

      <ScheduleTaskModal isOpen={isScheduleOpen} onClose={() => setIsScheduleOpen(false)} />

      <LostReasonModal
        isOpen={!!pendingLostLead}
        leadName={pendingLostLead?.name || ""}
        onCancel={() => setPendingLostLead(null)}
        onConfirm={async (reason) => {
          const lead = pendingLostLead;
          setPendingLostLead(null);
          if (!lead) return;
          const res = await recordFollowUpOutcome({
            leadId: lead.id,
            outcome: "Deal Lost",
            channel: "note",
            nextFollowUpDate: null,
            nextStage: "Lost ❌",
            lostReason: reason,
          });
          if (res.success) toast.info(`Marked "${lead.name}" as Lost`);
          else toast.error(res.error || "Failed to update");
        }}
      />
    </div>
  );
}
