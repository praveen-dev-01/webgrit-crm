import { useMemo, useState } from "react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  formatCurrency,
  formatWhatsAppUrl,
  projectStatusOptions,
  paymentStatusOptions,
  cn,
} from "../lib/utils";
import {
  Briefcase,
  Globe,
  MessageCircle,
  FileText,
  IndianRupee,
  RefreshCw,
  Search,
  Wallet,
  Calendar,
} from "lucide-react";
import { format } from "date-fns";
import LeadDetailPanel from "../components/LeadDetailPanel";

const TABS = [
  { id: "all", label: "All Clients" },
  { id: "active", label: "Active Projects" },
  { id: "retainers", label: "SEO & Retainers" },
  { id: "balance_due", label: "Balance Due" },
];

export default function Clients() {
  const { leads, loading, error, updateLead } = useLeads();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [selectedLeadId, setSelectedLeadId] = useState(null);

  const allWon = useMemo(
    () => leads.filter((l) => l.pipeline_stage === "Won ✅"),
    [leads]
  );

  const wonClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allWon
      .filter((l) => {
        if (tab === "retainers") {
          return (
            l.service_needed === "SEO & Maintenance" ||
            l.project_status === "Retainer Active" ||
            l.payment_status === "Recurring"
          );
        }
        if (tab === "active") {
          return ["Not Started", "Kickoff", "In Progress", "Client Review"].includes(
            l.project_status || "Not Started"
          );
        }
        if (tab === "balance_due") {
          const deal = Number(l.deal_value) || 0;
          const paid = Number(l.amount_paid) || 0;
          return deal - paid > 0 && l.payment_status !== "Paid in Full";
        }
        return true;
      })
      .filter((l) => {
        if (!q) return true;
        return (
          l.name?.toLowerCase().includes(q) ||
          l.company_name?.toLowerCase().includes(q) ||
          l.service_needed?.toLowerCase().includes(q)
        );
      });
  }, [allWon, search, tab]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading clients...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const totalRevenue = allWon.reduce((a, l) => a + (Number(l.deal_value) || 0), 0);
  const totalCollected = allWon.reduce((a, l) => a + (Number(l.amount_paid) || 0), 0);
  const totalOutstanding = Math.max(0, totalRevenue - totalCollected);
  const retainerClients = allWon.filter(
    (l) => l.service_needed === "SEO & Maintenance" || l.project_status === "Retainer Active"
  );

  const handleQuickUpdate = async (e, clientId, field, value) => {
    e.stopPropagation();
    const res = await updateLead(clientId, { [field]: value });
    if (res.success) toast.success("Client updated");
    else toast.error(res.error || "Update failed");
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
            Won Clients ({wonClients.length})
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Track post-sale delivery status, payments collected, pending balances, and retainers.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients..."
            className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-white"
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400">
            <Briefcase size={15} className="text-emerald-500" /> Won Clients
          </div>
          <div className="text-2xl font-bold font-syne text-gray-900 dark:text-white mt-2">
            {allWon.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400">
            <IndianRupee size={15} className="text-[#026cfe]" /> Contracted Value
          </div>
          <div className="text-2xl font-bold font-syne text-[#026cfe] dark:text-blue-400 mt-2">
            {formatCurrency(totalRevenue)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400">
            <Wallet size={15} className="text-emerald-500" /> Collected / Balance
          </div>
          <div className="text-lg font-bold font-syne text-emerald-600 dark:text-emerald-400 mt-2">
            {formatCurrency(totalCollected)}
          </div>
          <div className="text-xs text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
            Due: {formatCurrency(totalOutstanding)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-gray-400">
            <RefreshCw size={15} className="text-purple-500" /> Active Retainers
          </div>
          <div className="text-2xl font-bold font-syne text-purple-600 dark:text-purple-400 mt-2">
            {retainerClients.length}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="inline-flex flex-wrap bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl p-1 gap-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors",
              tab === t.id
                ? "bg-[#026cfe] text-white"
                : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {wonClients.length === 0 ? (
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-16 text-center text-gray-400">
          No clients match this filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {wonClients.map((client) => {
            const deal = Number(client.deal_value) || 0;
            const paid = Number(client.amount_paid) || 0;
            const due = Math.max(0, deal - paid);
            return (
              <div
                key={client.id}
                onClick={() => setSelectedLeadId(client.id)}
                className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-5 hover:border-[#026cfe] cursor-pointer transition-all shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold font-syne text-lg text-gray-900 dark:text-white">
                        {client.name}
                      </h3>
                      {client.company_name && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                          {client.company_name}
                        </p>
                      )}
                    </div>
                    <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 rounded-lg">
                      {formatCurrency(deal)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs items-center">
                    <span className="px-2 py-0.5 rounded bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 font-semibold">
                      {client.service_needed}
                    </span>
                    {client.won_at && (
                      <span className="text-gray-400">
                        Won {format(new Date(client.won_at), "MMM dd, yyyy")}
                      </span>
                    )}
                    {client.renewal_date && (
                      <span className="inline-flex items-center gap-1 text-purple-600 dark:text-purple-300 font-semibold">
                        <Calendar size={11} /> Renew {client.renewal_date}
                      </span>
                    )}
                  </div>

                  {/* Delivery & Payment Controls */}
                  <div
                    className="grid grid-cols-2 gap-2 pt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                        Project Status
                      </label>
                      <select
                        value={client.project_status || "Not Started"}
                        onChange={(e) =>
                          handleQuickUpdate(e, client.id, "project_status", e.target.value)
                        }
                        className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-800 dark:text-white"
                      >
                        {projectStatusOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase text-gray-400 block mb-1">
                        Payment Status
                      </label>
                      <select
                        value={client.payment_status || "Unpaid"}
                        onChange={(e) =>
                          handleQuickUpdate(e, client.id, "payment_status", e.target.value)
                        }
                        className="w-full bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1.5 text-xs font-semibold text-gray-800 dark:text-white"
                      >
                        {paymentStatusOptions.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs bg-gray-50 dark:bg-white/5 px-3 py-2 rounded-lg">
                    <span className="text-gray-500 dark:text-gray-400">
                      Paid: <strong className="text-gray-900 dark:text-white">{formatCurrency(paid)}</strong>
                    </span>
                    <span
                      className={
                        due > 0
                          ? "text-amber-600 dark:text-amber-400 font-bold"
                          : "text-emerald-600 dark:text-emerald-400 font-bold"
                      }
                    >
                      {due > 0 ? `Due: ${formatCurrency(due)}` : "Settled"}
                    </span>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100 dark:border-white/10"
                  onClick={(e) => e.stopPropagation()}
                >
                  {client.phone_number && (
                    <a
                      href={formatWhatsAppUrl(client.phone_number)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#25D366]/15 text-[#16a34a] dark:text-[#25D366] text-xs font-bold"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </a>
                  )}
                  {client.website_url && (
                    <a
                      href={client.website_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 text-xs font-bold"
                    >
                      <Globe size={13} /> Site
                    </a>
                  )}
                  {client.proposal_url && (
                    <a
                      href={client.proposal_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300 text-xs font-bold"
                    >
                      <FileText size={13} /> Proposal
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />
    </div>
  );
}
