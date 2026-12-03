import { useState } from "react";
import { X, CalendarPlus } from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import { isClosedStage } from "../lib/utils";
import { format } from "date-fns";

export default function ScheduleTaskModal({ isOpen, onClose }) {
  const { leads, addFollowUpTask, updateLead, schemaStatus } = useLeads();
  const toast = useToast();

  const activeLeads = leads.filter((l) => !isClosedStage(l.pipeline_stage));
  const [leadId, setLeadId] = useState(() => activeLeads[0]?.id || "");
  const [taskType, setTaskType] = useState("call");
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState(() => format(new Date(), "yyyy-MM-dd'T'10:00"));
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const effectiveLeadId = leadId || activeLeads[0]?.id || "";

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!effectiveLeadId || !dueAt) return;
    setSaving(true);

    const dateOnly = dueAt.slice(0, 10);
    const taskTitle =
      title.trim() || `${taskType.charAt(0).toUpperCase() + taskType.slice(1)} follow-up`;

    if (schemaStatus.tasksTable) {
      const res = await addFollowUpTask({
        lead_id: effectiveLeadId,
        title: taskTitle,
        task_type: taskType,
        due_at: new Date(dueAt).toISOString(),
      });
      // Keep lead.follow_up_date synced if lead has none or new task is earlier
      const targetLead = leads.find((l) => l.id === effectiveLeadId);
      if (targetLead && (!targetLead.follow_up_date || dateOnly < targetLead.follow_up_date)) {
        await updateLead(effectiveLeadId, { follow_up_date: dateOnly });
      }
      setSaving(false);
      if (res.success) {
        toast.success("Follow-up task scheduled");
        setTitle("");
        onClose();
      } else {
        toast.error(res.error || "Could not schedule task");
      }
    } else {
      const res = await updateLead(effectiveLeadId, { follow_up_date: dateOnly });
      setSaving(false);
      if (res.success) {
        toast.success(`Follow-up date set to ${dateOnly}`);
        setTitle("");
        onClose();
      } else {
        toast.error(res.error || "Could not schedule follow-up");
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-white/10">
          <h3 className="text-lg font-bold font-syne text-gray-900 dark:text-white flex items-center gap-2">
            <CalendarPlus size={18} className="text-[#026cfe]" /> Schedule Follow-Up
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-800 dark:hover:text-white rounded-full"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {activeLeads.length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">
              No active leads available. Add a lead first.
            </p>
          ) : (
            <>
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Lead
                </label>
                <select
                  value={effectiveLeadId}
                  onChange={(e) => setLeadId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                >
                  {activeLeads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.pipeline_stage})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Channel
                  </label>
                  <select
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                  >
                    <option value="call">Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="proposal">Proposal</option>
                    <option value="meeting">Meeting</option>
                    <option value="email">Email</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  Task Note / Objective
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Share Shopify pricing & timeline"
                  className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2.5 text-sm text-gray-900 dark:text-white"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            {activeLeads.length > 0 && (
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-[#026cfe] hover:bg-[#0256cc] text-white disabled:opacity-60"
              >
                {saving ? "Saving..." : "Schedule"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
