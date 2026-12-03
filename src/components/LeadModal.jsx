import { useMemo, useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  pipelineStages,
  priorityOptions,
  lostReasonOptions,
  projectStatusOptions,
  paymentStatusOptions,
  cn,
} from "../lib/utils";

function LeadModalForm({ initialData, defaultFollowUpDate, onClose }) {
  const { addLead, updateLead, findDuplicateLead, profiles, crmSettings } = useLeads();
  const toast = useToast();

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState(() => ({
    name: initialData?.name || "",
    phone_number: initialData?.phone_number || "",
    email: initialData?.email || "",
    company_name: initialData?.company_name || "",
    website_url: initialData?.website_url || "",
    service_needed: initialData?.service_needed || crmSettings.services[0],
    lead_source: initialData?.lead_source || crmSettings.sources[0],
    deal_value: initialData?.deal_value || 0,
    pipeline_stage: initialData?.pipeline_stage || pipelineStages[0],
    priority: initialData?.priority || "medium",
    follow_up_date: initialData?.follow_up_date || defaultFollowUpDate || "",
    expected_close_date: initialData?.expected_close_date || "",
    proposal_url: initialData?.proposal_url || "",
    lost_reason: initialData?.lost_reason || "",
    assigned_to: initialData?.assigned_to || "",
    project_status: initialData?.project_status || "Not Started",
    payment_status: initialData?.payment_status || "Unpaid",
    amount_paid: initialData?.amount_paid || 0,
    renewal_date: initialData?.renewal_date || "",
    notes: initialData?.notes || "",
  }));

  const duplicateLead = useMemo(() => {
    return findDuplicateLead({
      phone_number: formData.phone_number,
      email: formData.email,
      excludeId: initialData?.id || null,
    });
  }, [findDuplicateLead, formData.phone_number, formData.email, initialData?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setLoading(true);
    const payload = {
      ...formData,
      name: formData.name.trim(),
      email: formData.email.trim() || null,
      company_name: formData.company_name.trim() || null,
      website_url: formData.website_url.trim() || null,
      proposal_url: formData.proposal_url.trim() || null,
      assigned_to: formData.assigned_to || null,
      lost_reason: formData.pipeline_stage === "Lost ❌" ? formData.lost_reason || null : null,
    };

    const result = initialData?.id
      ? await updateLead(initialData.id, payload)
      : await addLead(payload);

    setLoading(false);
    if (result.success) {
      toast.success(initialData?.id ? "Lead updated" : "Lead created");
      onClose();
    } else {
      toast.error("Error saving lead: " + result.error);
    }
  };

  const inputClass =
    "w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-white/10 shadow-sm rounded-lg px-3.5 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#026cfe]/20 focus:border-[#026cfe] transition-all";
  const labelClass = "text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-white/10 bg-gray-50/50 dark:bg-white/5 shrink-0">
          <h2 className="text-xl font-bold font-syne text-gray-900 dark:text-white">
            {initialData ? "Edit Lead" : "Add New Lead"}
          </h2>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full hover:bg-gray-200 dark:hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
          {duplicateLead && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-medium">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>
                Possible duplicate: <strong>{duplicateLead.name}</strong> ({duplicateLead.pipeline_stage}) already uses this phone or email.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>
                Client Name <span className="text-red-500">*</span>
              </label>
              <input
                required
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={inputClass}
                placeholder="Client or Decision Maker"
              />
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Company / Brand</label>
              <input
                type="text"
                value={formData.company_name}
                onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                className={inputClass}
                placeholder="Business Name"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>Phone / WhatsApp</label>
              <input
                type="text"
                value={formData.phone_number}
                onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
                className={inputClass}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Email Address</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className={inputClass}
                placeholder="client@company.com"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>Service Needed</label>
              <select
                value={formData.service_needed}
                onChange={(e) => setFormData({ ...formData, service_needed: e.target.value })}
                className={inputClass}
              >
                {crmSettings.services.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Lead Source</label>
              <select
                value={formData.lead_source}
                onChange={(e) => setFormData({ ...formData, lead_source: e.target.value })}
                className={inputClass}
              >
                {crmSettings.sources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Deal Value (₹)</label>
              <input
                type="number"
                min="0"
                value={formData.deal_value}
                onChange={(e) =>
                  setFormData({ ...formData, deal_value: parseFloat(e.target.value) || 0 })
                }
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>Pipeline Stage</label>
              <select
                value={formData.pipeline_stage}
                onChange={(e) => setFormData({ ...formData, pipeline_stage: e.target.value })}
                className={inputClass}
              >
                {pipelineStages.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className={inputClass}
              >
                {priorityOptions.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Follow-up Date</label>
              <input
                type="date"
                value={formData.follow_up_date}
                onChange={(e) => setFormData({ ...formData, follow_up_date: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>Website URL</label>
              <input
                type="url"
                value={formData.website_url}
                onChange={(e) => setFormData({ ...formData, website_url: e.target.value })}
                className={inputClass}
                placeholder="https://example.com"
              />
            </div>

            <div className="space-y-1">
              <label className={labelClass}>Proposal / Quote Link</label>
              <input
                type="url"
                value={formData.proposal_url}
                onChange={(e) => setFormData({ ...formData, proposal_url: e.target.value })}
                className={inputClass}
                placeholder="https://docs.google.com/..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className={labelClass}>Expected Close Date</label>
              <input
                type="date"
                value={formData.expected_close_date}
                onChange={(e) => setFormData({ ...formData, expected_close_date: e.target.value })}
                className={inputClass}
              />
            </div>

            {profiles.length > 0 && (
              <div className="space-y-1">
                <label className={labelClass}>Assigned To</label>
                <select
                  value={formData.assigned_to}
                  onChange={(e) => setFormData({ ...formData, assigned_to: e.target.value })}
                  className={inputClass}
                >
                  <option value="">Unassigned</option>
                  {profiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name || p.email}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {formData.pipeline_stage === "Won ✅" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
              <div className="space-y-1">
                <label className={labelClass}>Project Status</label>
                <select
                  value={formData.project_status}
                  onChange={(e) => setFormData({ ...formData, project_status: e.target.value })}
                  className={inputClass}
                >
                  {projectStatusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Payment Status</label>
                <select
                  value={formData.payment_status}
                  onChange={(e) => setFormData({ ...formData, payment_status: e.target.value })}
                  className={inputClass}
                >
                  {paymentStatusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Amount Paid (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={formData.amount_paid}
                  onChange={(e) =>
                    setFormData({ ...formData, amount_paid: parseFloat(e.target.value) || 0 })
                  }
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Retainer Renewal Date</label>
                <input
                  type="date"
                  value={formData.renewal_date}
                  onChange={(e) => setFormData({ ...formData, renewal_date: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {formData.pipeline_stage === "Lost ❌" && (
            <div className="space-y-1">
              <label className={labelClass}>Lost Reason</label>
              <select
                value={formData.lost_reason}
                onChange={(e) => setFormData({ ...formData, lost_reason: e.target.value })}
                className={inputClass}
              >
                <option value="">Select reason...</option>
                {lostReasonOptions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className={labelClass}>Notes & Requirements</label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className={cn(inputClass, "resize-none")}
              placeholder="Key scope, budget cues, timeline..."
            />
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t border-gray-100 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className={cn(
                "px-5 py-2.5 rounded-lg font-bold bg-[#026cfe] text-white hover:bg-[#0256cc] transition-colors shadow-md shadow-[#026cfe]/20",
                loading && "opacity-70 cursor-not-allowed"
              )}
            >
              {loading ? "Saving..." : initialData ? "Save Changes" : "Create Lead"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function LeadModal({
  isOpen,
  onClose,
  initialData = null,
  defaultFollowUpDate = "",
}) {
  if (!isOpen) return null;
  return (
    <LeadModalForm
      key={initialData?.id || `new-${defaultFollowUpDate}`}
      initialData={initialData}
      defaultFollowUpDate={defaultFollowUpDate}
      onClose={onClose}
    />
  );
}
