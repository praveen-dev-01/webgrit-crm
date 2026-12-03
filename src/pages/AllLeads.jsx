import { useState, useMemo } from "react";
import { useLeads } from "../context/LeadContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  Download,
  Upload,
  Search,
  Filter,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  formatCurrency,
  pipelineStages,
  stageColors,
  calculateLeadScore,
  sanitizeCsvCell,
  isClosedStage,
  cn,
} from "../lib/utils";
import { format, parseISO, isToday, isBefore, startOfToday } from "date-fns";
import { Link } from "react-router-dom";
import LeadDetailPanel from "../components/LeadDetailPanel";
import CsvImportModal from "../components/CsvImportModal";
import DateRangeFilter from "../components/DateRangeFilter";

const PAGE_SIZE = 20;

export default function AllLeads() {
  const { leads, profiles, crmSettings, loading, error, bulkUpdateLeads } = useLeads();
  const { user } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("All");
  const [serviceFilter, setServiceFilter] = useState("All");
  const [sourceFilter, setSourceFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState({
    dateField: "created_at",
    preset: "all",
    startDate: "",
    endDate: "",
  });
  const [onlyMine, setOnlyMine] = useState(false);

  const [sortBy, setSortBy] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStage, setBulkStage] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [isImportOpen, setIsImportOpen] = useState(false);

  const userId = user?.id;

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = leads.filter((lead) => {
      const matchSearch =
        !q ||
        lead.name?.toLowerCase().includes(q) ||
        (lead.phone_number || "").toLowerCase().includes(q) ||
        (lead.email || "").toLowerCase().includes(q) ||
        (lead.company_name || "").toLowerCase().includes(q) ||
        (lead.service_needed || "").toLowerCase().includes(q) ||
        (lead.notes || "").toLowerCase().includes(q);

      const matchStage = stageFilter === "All" || lead.pipeline_stage === stageFilter;
      const matchService = serviceFilter === "All" || lead.service_needed === serviceFilter;
      const matchSource = sourceFilter === "All" || (lead.lead_source || "Other") === sourceFilter;
      const matchMine = !onlyMine || !userId || lead.assigned_to === userId;

      let matchDate = true;
      if (dateFilter.startDate || dateFilter.endDate) {
        let rawDate = "";
        if (dateFilter.dateField === "follow_up_date") {
          rawDate = lead.follow_up_date || "";
        } else if (dateFilter.dateField === "closed_at") {
          rawDate = lead.won_at || lead.lost_at || "";
        } else {
          rawDate = lead.created_at || "";
        }
        const leadDateStr = rawDate ? rawDate.substring(0, 10) : "";
        if (!leadDateStr) {
          matchDate = false;
        } else {
          if (dateFilter.startDate && leadDateStr < dateFilter.startDate) matchDate = false;
          if (dateFilter.endDate && leadDateStr > dateFilter.endDate) matchDate = false;
        }
      }

      return matchSearch && matchStage && matchService && matchSource && matchMine && matchDate;
    });

    list.sort((a, b) => {
      let va;
      let vb;
      if (sortBy === "deal_value") {
        va = Number(a.deal_value) || 0;
        vb = Number(b.deal_value) || 0;
      } else if (sortBy === "score") {
        va = calculateLeadScore(a);
        vb = calculateLeadScore(b);
      } else if (sortBy === "name") {
        va = (a.name || "").toLowerCase();
        vb = (b.name || "").toLowerCase();
      } else if (sortBy === "follow_up_date") {
        va = a.follow_up_date || "9999-12-31";
        vb = b.follow_up_date || "9999-12-31";
      } else {
        va = a.created_at || "";
        vb = b.created_at || "";
      }

      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

    return list;
  }, [
    leads,
    search,
    stageFilter,
    serviceFilter,
    sourceFilter,
    onlyMine,
    userId,
    dateFilter,
    sortBy,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedLeads = filteredLeads.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (col) => {
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const resetFilters = () => {
    setSearch("");
    setStageFilter("All");
    setServiceFilter("All");
    setSourceFilter("All");
    setDateFilter({ dateField: "created_at", preset: "all", startDate: "", endDate: "" });
    setOnlyMine(false);
    setPage(1);
  };

  const handleExportCSV = (subset = filteredLeads) => {
    if (subset.length === 0) return;

    const headers = [
      "Name",
      "Company",
      "Phone",
      "Email",
      "Service",
      "Source",
      "Stage",
      "Priority",
      "Deal Value",
      "Follow-up Date",
      "Created At",
      "Notes",
    ];
    const csvContent = [
      headers.join(","),
      ...subset.map((l) =>
        [
          sanitizeCsvCell(l.name),
          sanitizeCsvCell(l.company_name || ""),
          sanitizeCsvCell(l.phone_number || ""),
          sanitizeCsvCell(l.email || ""),
          sanitizeCsvCell(l.service_needed),
          sanitizeCsvCell(l.lead_source || ""),
          sanitizeCsvCell(l.pipeline_stage),
          sanitizeCsvCell(l.priority || ""),
          l.deal_value || 0,
          sanitizeCsvCell(l.follow_up_date || ""),
          sanitizeCsvCell(l.created_at ? l.created_at.substring(0, 10) : ""),
          sanitizeCsvCell(l.notes || ""),
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `leads_export_${format(new Date(), "yyyy-MM-dd")}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`Exported ${subset.length} lead(s)`);
  };

  const toggleSelectAllPage = () => {
    const pageIds = pagedLeads.map((l) => l.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (e, id) => {
    e.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkStage = async (stage) => {
    if (!stage || selectedIds.length === 0) return;
    const res = await bulkUpdateLeads(selectedIds, { pipeline_stage: stage });
    if (res.success) {
      toast.success(`Updated ${selectedIds.length} lead(s) to ${stage}`);
      setSelectedIds([]);
      setBulkStage("");
    } else {
      toast.error(res.error || "Bulk update failed");
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const ok = await toast.confirm({
      title: "Move Selected Leads to Trash?",
      message: `Move ${selectedIds.length} selected lead(s) to Trash?`,
      confirmText: "Move to Trash",
      danger: true,
    });
    if (!ok) return;
    const res = await bulkUpdateLeads(selectedIds, { is_deleted: true });
    if (res.success) {
      toast.success(`Moved ${selectedIds.length} lead(s) to Trash`);
      setSelectedIds([]);
    } else {
      toast.error(res.error || "Bulk delete failed");
    }
  };

  const getFollowUpStatus = (lead) => {
    if (!lead.follow_up_date) {
      return { color: "text-gray-400", text: "Unscheduled" };
    }
    if (isClosedStage(lead.pipeline_stage)) {
      return {
        color: "text-gray-400 line-through",
        text: format(parseISO(lead.follow_up_date), "MMM dd, yyyy"),
      };
    }
    const date = parseISO(lead.follow_up_date);
    const today = startOfToday();
    if (isBefore(date, today)) {
      return {
        color: "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 px-2 py-0.5 rounded font-bold",
        text: format(date, "MMM dd, yyyy"),
      };
    }
    if (isToday(date)) {
      return {
        color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15 px-2 py-0.5 rounded font-bold",
        text: "Today",
      };
    }
    return {
      color: "text-gray-600 dark:text-gray-300 font-medium",
      text: format(date, "MMM dd, yyyy"),
    };
  };

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading leads...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const controlClass =
    "bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 shadow-sm rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#026cfe]";

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
          All Leads ({filteredLeads.length})
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/trash"
            className="flex items-center justify-center bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-300 hover:text-red-500 w-10 h-10 rounded-lg transition-colors"
            title="View Trash"
          >
            <Trash2 size={18} />
          </Link>
          <button
            onClick={() => setIsImportOpen(true)}
            className="flex items-center gap-2 bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-white/5 border border-gray-200 dark:border-white/10 shadow-sm text-gray-700 dark:text-gray-200 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors"
          >
            <Upload size={16} /> Import CSV
          </button>
          <button
            onClick={() => handleExportCSV(filteredLeads)}
            className="flex items-center gap-2 bg-white dark:bg-slate-900 hover:bg-gray-50 dark:hover:bg-white/5 border border-gray-200 dark:border-white/10 shadow-sm text-gray-700 dark:text-gray-200 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors"
          >
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={17} />
          <input
            type="text"
            placeholder="Search name, company, phone, email, notes..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={cn(controlClass, "w-full pl-9 placeholder:text-gray-400")}
          />
        </div>

        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <select
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setPage(1);
            }}
            className={cn(controlClass, "w-full pl-9 cursor-pointer")}
          >
            <option value="All">All Stages</option>
            {pipelineStages.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <select
          value={serviceFilter}
          onChange={(e) => {
            setServiceFilter(e.target.value);
            setPage(1);
          }}
          className={cn(controlClass, "cursor-pointer")}
        >
          <option value="All">All Services</option>
          {crmSettings.services.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          className={cn(controlClass, "cursor-pointer")}
        >
          <option value="All">All Sources</option>
          {crmSettings.sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <DateRangeFilter
          dateField={dateFilter.dateField}
          startDate={dateFilter.startDate}
          endDate={dateFilter.endDate}
          preset={dateFilter.preset}
          onChange={(next) => {
            setDateFilter(next);
            setPage(1);
          }}
        />
      </div>

      {profiles.length > 0 && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setOnlyMine((v) => !v)}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors",
              onlyMine
                ? "bg-[#026cfe] text-white border-[#026cfe]"
                : "bg-white dark:bg-slate-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-white/10"
            )}
          >
            {onlyMine ? "Showing: My Assigned Leads" : "Showing: All Team Leads"}
          </button>
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#026cfe]/10 dark:bg-blue-500/15 border border-[#026cfe]/30 px-4 py-3 rounded-xl">
          <span className="text-sm font-bold text-[#026cfe] dark:text-blue-300">
            {selectedIds.length} lead(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkStage}
              onChange={(e) => handleBulkStage(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold text-gray-800 dark:text-white"
            >
              <option value="">Move to stage...</option>
              {pipelineStages.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              onClick={() =>
                handleExportCSV(filteredLeads.filter((l) => selectedIds.includes(l.id)))
              }
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200"
            >
              Export Selected
            </button>
            <button
              onClick={handleBulkDelete}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700"
            >
              Move to Trash
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Leads Table */}
      <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto min-h-[380px]">
          <table className="w-full text-left border-collapse whitespace-nowrap min-w-[920px]">
            <thead>
              <tr className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="p-4 w-10">
                  <input
                    type="checkbox"
                    checked={
                      pagedLeads.length > 0 &&
                      pagedLeads.every((l) => selectedIds.includes(l.id))
                    }
                    onChange={toggleSelectAllPage}
                    className="rounded cursor-pointer"
                  />
                </th>
                <th className="p-4">
                  <button
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white"
                  >
                    Name & Contact <ArrowUpDown size={13} />
                  </button>
                </th>
                <th className="p-4">Service & Source</th>
                <th className="p-4">Stage</th>
                <th className="p-4">
                  <button
                    onClick={() => toggleSort("score")}
                    className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white"
                  >
                    Score <ArrowUpDown size={13} />
                  </button>
                </th>
                <th className="p-4">
                  <button
                    onClick={() => toggleSort("deal_value")}
                    className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white"
                  >
                    Deal Value <ArrowUpDown size={13} />
                  </button>
                </th>
                <th className="p-4">
                  <button
                    onClick={() => toggleSort("follow_up_date")}
                    className="inline-flex items-center gap-1 hover:text-gray-900 dark:hover:text-white"
                  >
                    Follow-up <ArrowUpDown size={13} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/10">
              {pagedLeads.map((lead) => {
                const followUp = getFollowUpStatus(lead);
                const score = calculateLeadScore(lead);
                const isChecked = selectedIds.includes(lead.id);
                return (
                  <tr
                    key={lead.id}
                    onClick={() => setSelectedLeadId(lead.id)}
                    className={cn(
                      "hover:bg-blue-50/50 dark:hover:bg-white/5 cursor-pointer transition-colors group",
                      isChecked && "bg-blue-50/40 dark:bg-blue-500/10"
                    )}
                  >
                    <td className="p-4" onClick={(e) => toggleSelectOne(e, lead.id)}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="rounded cursor-pointer"
                      />
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-gray-900 dark:text-white text-sm group-hover:text-[#026cfe] transition-colors">
                        {lead.name}
                        {lead.company_name && (
                          <span className="text-xs font-normal text-gray-400 ml-1.5">
                            · {lead.company_name}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                        {lead.phone_number || "-"}
                        {lead.email ? ` · ${lead.email}` : ""}
                        {lead.created_at
                          ? ` · Added ${format(new Date(lead.created_at), "MMM dd, yyyy")}`
                          : ""}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        {lead.service_needed}
                      </div>
                      <div className="text-xs text-gray-400">{lead.lead_source || "Other"}</div>
                    </td>
                    <td className="p-4">
                      <span
                        className={cn(
                          "px-2.5 py-1 rounded-full text-xs font-bold border inline-flex items-center",
                          stageColors[lead.pipeline_stage] || stageColors["New Lead"]
                        )}
                      >
                        {lead.pipeline_stage}
                      </span>
                    </td>
                    <td className="p-4 text-xs font-bold text-gray-700 dark:text-gray-300">
                      {score}
                    </td>
                    <td className="p-4 text-gray-900 dark:text-white font-semibold text-sm">
                      {formatCurrency(lead.deal_value)}
                    </td>
                    <td className="p-4">
                      <span className={cn("text-xs inline-block", followUp.color)}>
                        {followUp.text}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {pagedLeads.length === 0 && (
                <tr>
                  <td colSpan="7" className="px-6 py-24 text-center bg-gray-50/30 dark:bg-white/5">
                    <div className="text-gray-400 font-medium mb-3">
                      No leads match your search criteria.
                    </div>
                    <button
                      onClick={resetFilters}
                      className="text-[#026cfe] bg-blue-50 dark:bg-blue-500/15 px-4 py-2 rounded-lg font-semibold hover:bg-blue-100 transition-colors"
                    >
                      Clear all filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredLeads.length > PAGE_SIZE && (
          <div className="flex items-center justify-between px-6 py-3.5 border-t border-gray-100 dark:border-white/10 text-xs text-gray-500 dark:text-gray-400">
            <span>
              Page {safePage} of {totalPages} ({filteredLeads.length} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />

      <CsvImportModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
    </div>
  );
}
