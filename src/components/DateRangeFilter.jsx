import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { cn, resolveDatePreset, resolveMonthRange } from "../lib/utils";

const DATE_FIELDS = [
  { id: "created_at", label: "Added" },
  { id: "follow_up_date", label: "Follow-up" },
  { id: "closed_at", label: "Closed" },
];

const PRESETS = [
  { id: "all", label: "All Time" },
  { id: "today", label: "Today" },
  { id: "week", label: "This Week" },
  { id: "month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "90d", label: "Last 90 Days" },
];

export default function DateRangeFilter({
  dateField,
  startDate,
  endDate,
  preset,
  onChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [monthValue, setMonthValue] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [isOpen]);

  const hasFilter = Boolean(startDate || endDate);
  const fieldLabel = DATE_FIELDS.find((f) => f.id === dateField)?.label || "Added";

  const getSummaryLabel = () => {
    if (!hasFilter) return "All Dates";
    const activePreset = PRESETS.find((p) => p.id === preset && p.id !== "all");
    if (activePreset) return `${fieldLabel}: ${activePreset.label}`;
    if (monthValue && preset === "custom_month") {
      return `${fieldLabel}: ${format(parseISO(`${monthValue}-01`), "MMM yyyy")}`;
    }
    const fmt = (s) => (s ? format(parseISO(s), "MMM d") : "...");
    return `${fieldLabel}: ${fmt(startDate)} – ${fmt(endDate)}`;
  };

  const handlePresetClick = (presetId) => {
    const range = resolveDatePreset(presetId);
    setMonthValue("");
    onChange({
      dateField,
      preset: presetId,
      startDate: range.startDate,
      endDate: range.endDate,
    });
    if (presetId === "all") setIsOpen(false);
  };

  const handleMonthPick = (val) => {
    setMonthValue(val);
    if (!val) {
      handlePresetClick("all");
      return;
    }
    const range = resolveMonthRange(val);
    onChange({
      dateField,
      preset: "custom_month",
      startDate: range.startDate,
      endDate: range.endDate,
    });
  };

  const handleReset = () => {
    setMonthValue("");
    onChange({
      dateField: "created_at",
      preset: "all",
      startDate: "",
      endDate: "",
    });
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className={cn(
          "w-full flex items-center justify-between gap-2 border shadow-sm rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
          hasFilter
            ? "bg-[#026cfe]/10 dark:bg-blue-500/15 border-[#026cfe]/40 text-[#026cfe] dark:text-blue-300 font-semibold"
            : "bg-white dark:bg-slate-900 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 hover:border-gray-300 dark:hover:border-white/20"
        )}
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Calendar size={16} className={hasFilter ? "text-[#026cfe] dark:text-blue-400" : "text-gray-400"} />
          <span className="truncate">{getSummaryLabel()}</span>
        </span>
        {hasFilter ? (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              handleReset();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.stopPropagation();
                handleReset();
              }
            }}
            className="p-0.5 rounded hover:bg-[#026cfe]/20"
            title="Clear date filter"
          >
            <X size={14} />
          </span>
        ) : (
          <ChevronDown size={15} className="text-gray-400 shrink-0" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-12 z-40 w-80 bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 space-y-4 animate-in fade-in zoom-in-95 duration-150">
          {/* Date Field Toggle */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Filter By Date Field
            </div>
            <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-white/5 p-1 rounded-xl">
              {DATE_FIELDS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      dateField: f.id,
                      preset,
                      startDate,
                      endDate,
                    })
                  }
                  className={cn(
                    "py-1.5 rounded-lg text-xs font-bold transition-colors",
                    dateField === f.id
                      ? "bg-white dark:bg-slate-800 text-[#026cfe] dark:text-blue-400 shadow-sm"
                      : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Quick Presets
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.map((p) => {
                const isSelected = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePresetClick(p.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-semibold text-left border transition-colors",
                      isSelected
                        ? "bg-[#026cfe] text-white border-[#026cfe]"
                        : "bg-gray-50 dark:bg-white/5 text-gray-700 dark:text-gray-200 border-gray-200/70 dark:border-white/10 hover:border-[#026cfe]/50"
                    )}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Jump to Specific Month */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
              Jump to Specific Month
            </label>
            <input
              type="month"
              value={monthValue}
              onChange={(e) => handleMonthPick(e.target.value)}
              className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
            />
          </div>

          {/* Custom Date Range */}
          <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-white/10">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400">
              Custom Range
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-gray-400 block mb-0.5">From</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setMonthValue("");
                    onChange({
                      dateField,
                      preset: "custom",
                      startDate: e.target.value,
                      endDate,
                    });
                  }}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="text-[11px] text-gray-400 block mb-0.5">To</label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setMonthValue("");
                    onChange({
                      dateField,
                      preset: "custom",
                      startDate,
                      endDate: e.target.value,
                    });
                  }}
                  className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-gray-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-white/10">
            <button
              type="button"
              onClick={handleReset}
              className="text-xs font-bold text-gray-500 hover:text-gray-900 dark:hover:text-white"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-1.5 rounded-lg bg-[#026cfe] hover:bg-[#0256cc] text-white text-xs font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
