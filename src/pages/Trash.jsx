import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import { Trash2, RotateCcw, ArrowLeft } from "lucide-react";
import { formatCurrency } from "../lib/utils";
import { Link } from "react-router-dom";

export default function Trash() {
  const { trashedLeads, restoreLead, hardDeleteLead, loading, error } = useLeads();
  const toast = useToast();

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading trash...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const handleRestore = async (e, lead) => {
    e.stopPropagation();
    const res = await restoreLead(lead.id);
    if (res.success) toast.success(`Restored "${lead.name}"`);
    else toast.error(res.error || "Failed to restore lead");
  };

  const handleHardDelete = async (e, lead) => {
    e.stopPropagation();
    const ok = await toast.confirm({
      title: "Permanently Delete Lead?",
      message: `Are you sure you want to permanently delete "${lead.name}"? This cannot be undone.`,
      confirmText: "Delete Permanently",
      danger: true,
    });
    if (!ok) return;
    const res = await hardDeleteLead(lead.id);
    if (res.success) toast.success(`Permanently deleted "${lead.name}"`);
    else toast.error(res.error || "Failed to delete lead");
  };

  const handleEmptyTrash = async () => {
    if (trashedLeads.length === 0) return;
    const ok = await toast.confirm({
      title: "Empty Recycle Bin?",
      message: `Permanently delete all ${trashedLeads.length} lead(s) in Trash? This cannot be undone.`,
      confirmText: "Empty Trash",
      danger: true,
    });
    if (!ok) return;
    let failed = 0;
    for (const lead of trashedLeads) {
      const res = await hardDeleteLead(lead.id);
      if (!res.success) failed++;
    }
    if (failed === 0) toast.success("Recycle Bin emptied");
    else toast.error(`Failed to delete ${failed} lead(s)`);
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-4 fade-in duration-500 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <Link
            to="/leads"
            className="inline-flex items-center gap-1 text-sm font-bold text-gray-500 dark:text-gray-400 hover:text-[#026cfe] mb-2 transition-colors"
          >
            <ArrowLeft size={16} /> Back to All Leads
          </Link>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight flex items-center gap-3">
            Recycle Bin ({trashedLeads.length})
          </h1>
          <p className="text-gray-500 dark:text-gray-400 font-medium mt-1 text-sm">
            Deleted leads are stored here. Restore them or delete them permanently.
          </p>
        </div>

        {trashedLeads.length > 0 && (
          <button
            onClick={handleEmptyTrash}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-500/30 text-sm font-bold hover:bg-red-100 transition-colors"
          >
            <Trash2 size={16} /> Empty Trash
          </button>
        )}
      </div>

      <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto min-h-[380px]">
          <table className="w-full text-left border-collapse whitespace-nowrap min-w-[760px]">
            <thead>
              <tr className="bg-gray-50 dark:bg-white/5 border-b border-gray-200 dark:border-white/10 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                <th className="p-4 px-6 w-1/3">Name & Phone</th>
                <th className="p-4 w-1/4">Service</th>
                <th className="p-4 w-1/4">Deal Value</th>
                <th className="p-4 w-1/6 text-right px-6">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-white/10">
              {trashedLeads.map((lead) => (
                <tr
                  key={lead.id}
                  className="hover:bg-red-50/30 dark:hover:bg-red-500/5 transition-colors group opacity-85 hover:opacity-100"
                >
                  <td className="p-4 px-6">
                    <div className="font-semibold text-gray-900 dark:text-white text-base">
                      {lead.name}
                    </div>
                    <div className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                      {lead.phone_number || "-"}
                    </div>
                  </td>
                  <td className="p-4 text-sm font-medium text-gray-500 dark:text-gray-300">
                    {lead.service_needed}
                  </td>
                  <td className="p-4 text-gray-500 dark:text-gray-300 font-semibold">
                    {formatCurrency(lead.deal_value)}
                  </td>
                  <td className="p-4 px-6 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={(e) => handleRestore(e, lead)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-green-600 dark:text-emerald-300 bg-green-50 dark:bg-emerald-500/15 rounded-lg hover:bg-green-100 transition-colors border border-green-200 dark:border-emerald-500/30"
                      >
                        <RotateCcw size={14} /> Restore
                      </button>
                      <button
                        onClick={(e) => handleHardDelete(e, lead)}
                        className="flex items-center justify-center w-8 h-8 text-red-500 bg-red-50 dark:bg-red-500/15 rounded-lg hover:bg-red-100 transition-colors border border-red-100 dark:border-red-500/30"
                        title="Delete Permanently"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {trashedLeads.length === 0 && (
                <tr>
                  <td colSpan="4" className="px-6 py-28 text-center bg-gray-50/30 dark:bg-white/5">
                    <Trash2 className="mx-auto text-gray-300 dark:text-gray-600 mb-3" size={44} />
                    <div className="text-gray-400 font-medium mb-1 text-lg">
                      Your trash is completely empty!
                    </div>
                    <div className="text-gray-400 text-sm">
                      Deleted leads will safely end up here.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
