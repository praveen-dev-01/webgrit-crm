import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  LayoutDashboard,
  Users,
  Kanban,
  Calendar,
  CalendarClock,
  BarChart,
  Briefcase,
  Settings,
  Trash2,
  ArrowRight,
  X,
} from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { formatCurrency, stageColors, cn } from "../lib/utils";

const quickPages = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/leads", label: "All Leads", icon: Users },
  { path: "/pipeline", label: "Pipeline Board", icon: Kanban },
  { path: "/calendar", label: "Calendar", icon: Calendar },
  { path: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { path: "/clients", label: "Won Clients & Retainers", icon: Briefcase },
  { path: "/analytics", label: "Analytics", icon: BarChart },
  { path: "/trash", label: "Recycle Bin (Trash)", icon: Trash2 },
  { path: "/settings", label: "CRM Settings", icon: Settings },
];

export default function CommandPalette({ isOpen, onClose, onSelectLead }) {
  const { leads } = useLeads();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (isOpen) onClose();
        else onSelectLead?.("__OPEN_PALETTE__");
      } else if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, onSelectLead]);

  const trimmed = query.trim().toLowerCase();

  const matchedLeads = useMemo(() => {
    if (!trimmed) return leads.slice(0, 5);
    return leads
      .filter((l) => {
        return (
          l.name?.toLowerCase().includes(trimmed) ||
          l.phone_number?.toLowerCase().includes(trimmed) ||
          l.email?.toLowerCase().includes(trimmed) ||
          l.company_name?.toLowerCase().includes(trimmed) ||
          l.service_needed?.toLowerCase().includes(trimmed) ||
          l.notes?.toLowerCase().includes(trimmed)
        );
      })
      .slice(0, 8);
  }, [leads, trimmed]);

  const matchedPages = useMemo(() => {
    if (!trimmed) return quickPages.slice(0, 5);
    return quickPages.filter((p) => p.label.toLowerCase().includes(trimmed));
  }, [trimmed]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] p-4 bg-gray-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-100 dark:border-white/10">
          <Search size={18} className="text-gray-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search leads by name, phone, email, company, or jump to a page..."
            className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 custom-scrollbar">
          {matchedLeads.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Leads ({matchedLeads.length})
              </div>
              <div className="space-y-1">
                {matchedLeads.map((lead) => (
                  <button
                    key={lead.id}
                    onClick={() => {
                      onSelectLead(lead.id);
                      setQuery("");
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-blue-50 dark:hover:bg-white/5 text-left transition-colors group"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-gray-900 dark:text-white group-hover:text-[#026cfe] truncate">
                        {lead.name}
                        {lead.company_name ? (
                          <span className="text-xs text-gray-400 font-normal ml-2">
                            · {lead.company_name}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {lead.service_needed} {lead.phone_number ? `· ${lead.phone_number}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-full text-[11px] font-bold border",
                          stageColors[lead.pipeline_stage] || stageColors["New Lead"]
                        )}
                      >
                        {lead.pipeline_stage}
                      </span>
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        {formatCurrency(lead.deal_value)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {matchedPages.length > 0 && (
            <div>
              <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Navigation
              </div>
              <div className="space-y-1">
                {matchedPages.map((page) => {
                  const Icon = page.icon;
                  return (
                    <button
                      key={page.path}
                      onClick={() => {
                        navigate(page.path);
                        setQuery("");
                        onClose();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-left transition-colors text-sm font-medium text-gray-700 dark:text-gray-200"
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon size={16} className="text-gray-400" />
                        {page.label}
                      </span>
                      <ArrowRight size={14} className="text-gray-400" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {matchedLeads.length === 0 && matchedPages.length === 0 && (
            <div className="py-10 text-center text-sm text-gray-400">
              No matching leads or pages found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
