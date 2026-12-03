import { useMemo, useState } from "react";
import { useLeads } from "../context/LeadContext";
import {
  format,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  isSameMonth,
  isSameDay,
  isBefore,
  isToday,
  startOfToday,
  addDays,
  parseISO,
} from "date-fns";
import { ChevronLeft, ChevronRight, Clock, Plus } from "lucide-react";
import LeadDetailPanel from "../components/LeadDetailPanel";
import LeadModal from "../components/LeadModal";
import { isClosedStage, cn } from "../lib/utils";

export default function CalendarView() {
  const { leads, loading, error } = useLeads();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState("month"); // 'month' | 'week'
  const [showClosed, setShowClosed] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [createForDate, setCreateForDate] = useState("");

  const leadsByDate = useMemo(() => {
    return leads.reduce((acc, lead) => {
      if (!lead.follow_up_date) return acc;
      if (!showClosed && isClosedStage(lead.pipeline_stage)) return acc;
      const dateKey = format(parseISO(lead.follow_up_date), "yyyy-MM-dd");
      if (!acc[dateKey]) acc[dateKey] = [];
      acc[dateKey].push(lead);
      return acc;
    }, {});
  }, [leads, showClosed]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading calendar...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const handleNext = () =>
    setCurrentDate((d) => (viewMode === "month" ? addMonths(d, 1) : addWeeks(d, 1)));
  const handlePrev = () =>
    setCurrentDate((d) => (viewMode === "month" ? subMonths(d, 1) : subWeeks(d, 1)));

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate =
    viewMode === "month" ? startOfWeek(monthStart) : startOfWeek(currentDate);
  const endDate = viewMode === "month" ? endOfWeek(monthEnd) : endOfWeek(currentDate);
  const todayStart = startOfToday();

  const renderDays = () => {
    const days = [];
    const weekStart = startOfWeek(currentDate);
    for (let i = 0; i < 7; i++) {
      days.push(
        <div
          className="text-center font-bold text-xs text-gray-500 dark:text-gray-400 uppercase tracking-widest py-3 border-b border-gray-100 dark:border-white/10"
          key={i}
        >
          {format(addDays(weekStart, i), "EEE")}
        </div>
      );
    }
    return <div className="grid grid-cols-7 bg-white dark:bg-slate-900">{days}</div>;
  };

  const renderCells = () => {
    const rows = [];
    let days = [];
    let day = startDate;

    while (day <= endDate) {
      for (let i = 0; i < 7; i++) {
        const formattedDate = format(day, "d");
        const dateKey = format(day, "yyyy-MM-dd");
        const dayLeads = leadsByDate[dateKey] || [];
        const isCurrentMonth = viewMode === "week" || isSameMonth(day, monthStart);
        const isTodayCell = isSameDay(day, new Date());

        days.push(
          <div
            key={dateKey}
            onClick={() => setCreateForDate(dateKey)}
            className={cn(
              "p-2 border-r border-b border-gray-100 dark:border-white/10 transition-colors cursor-pointer group",
              viewMode === "week" ? "min-h-[280px]" : "min-h-[115px]",
              !isCurrentMonth
                ? "bg-gray-50/50 dark:bg-white/[0.02] text-gray-300 dark:text-gray-600"
                : isTodayCell
                ? "bg-blue-50/50 dark:bg-blue-500/10 text-[#026cfe]"
                : "bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-white/5 text-gray-700 dark:text-gray-200"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="opacity-0 group-hover:opacity-100 text-[10px] font-bold text-[#026cfe] flex items-center gap-0.5 transition-opacity">
                <Plus size={11} /> Add
              </span>
              <span
                className={cn(
                  "text-xs font-semibold",
                  isTodayCell &&
                    "bg-[#026cfe] text-white w-6 h-6 rounded-full flex items-center justify-center font-bold"
                )}
              >
                {formattedDate}
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {dayLeads.map((lead) => {
                const d = parseISO(lead.follow_up_date);
                const overdue = !isClosedStage(lead.pipeline_stage) && isBefore(d, todayStart);
                const dueToday = !isClosedStage(lead.pipeline_stage) && isToday(d);
                return (
                  <div
                    key={lead.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLeadId(lead.id);
                    }}
                    className={cn(
                      "border text-xs px-2 py-1 rounded-lg shadow-sm cursor-pointer transition-all truncate flex items-center gap-1.5 font-medium",
                      overdue
                        ? "bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300"
                        : dueToday
                        ? "bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300"
                        : "bg-white dark:bg-slate-800 border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200 hover:border-[#026cfe]"
                    )}
                  >
                    <Clock size={10} className="shrink-0 opacity-70" />
                    <span className="truncate">{lead.name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );
        day = addDays(day, 1);
      }
      rows.push(
        <div className="grid grid-cols-7" key={`row-${format(day, "yyyy-MM-dd")}`}>
          {days}
        </div>
      );
      days = [];
    }
    return <div className="bg-white dark:bg-slate-900 border-l border-t border-gray-100 dark:border-white/10">{rows}</div>;
  };

  return (
    <div className="h-full flex flex-col space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
            Calendar
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-1">
            Click any date to schedule a new lead follow-up.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-bold text-gray-600 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showClosed}
              onChange={(e) => setShowClosed(e.target.checked)}
              className="rounded"
            />
            Show Won/Lost
          </label>

          <div className="inline-flex bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl p-1">
            {["month", "week"].map((m) => (
              <button
                key={m}
                onClick={() => setViewMode(m)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-bold capitalize transition-colors",
                  viewMode === m
                    ? "bg-[#026cfe] text-white"
                    : "text-gray-500 dark:text-gray-400"
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 shadow-sm rounded-xl p-1">
            <button
              onClick={handlePrev}
              className="p-2 hover:bg-gray-50 dark:hover:bg-white/5 rounded-lg transition-colors text-gray-600 dark:text-gray-300"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="font-bold font-syne text-sm text-gray-900 dark:text-white min-w-[130px] text-center">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <button
              onClick={handleNext}
              className="p-2 hover:bg-gray-50 dark:hover:bg-white/5 rounded-lg transition-colors text-gray-600 dark:text-gray-300"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 shadow-sm rounded-2xl overflow-hidden flex flex-col">
        {renderDays()}
        <div className="flex-1 overflow-y-auto custom-scrollbar">{renderCells()}</div>
      </div>

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />

      <LeadModal
        isOpen={!!createForDate}
        onClose={() => setCreateForDate("")}
        defaultFollowUpDate={createForDate}
      />
    </div>
  );
}
