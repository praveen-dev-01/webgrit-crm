import { useEffect, useMemo, useState } from "react";
import {
  X,
  Edit2,
  Trash2,
  Calendar,
  IndianRupee,
  MessageCircle,
  Clock,
  Flame,
  Phone,
  Mail,
  Globe,
  FileText,
  Send,
  CheckCircle2,
  Plus,
  Building2,
} from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  pipelineStages,
  stageColors,
  priorityOptions,
  formatCurrency,
  formatWhatsAppUrl,
  interpolateTemplate,
  cn,
  calculateLeadScore,
} from "../lib/utils";
import { format, parseISO } from "date-fns";
import LeadModal from "./LeadModal";
import LostReasonModal from "./LostReasonModal";
import { supabase } from "../lib/supabase";

const ACTIVITY_LABELS = {
  note: "Note",
  call: "Call",
  whatsapp: "WhatsApp",
  email: "Email",
  meeting: "Meeting",
  stage_change: "Stage Change",
  system: "System",
};

export default function LeadDetailPanel({ lead: propLead, leadId, isOpen, onClose }) {
  const {
    leads,
    tasks,
    profiles,
    crmSettings,
    schemaStatus,
    updateLead,
    deleteLead,
    logActivity,
    fetchLeadActivities,
    addFollowUpTask,
    completeFollowUpTask,
  } = useLeads();
  const toast = useToast();

  // Always resolve the live lead from LeadContext so updates reflect immediately
  const resolvedId = leadId || propLead?.id;
  const lead = useMemo(
    () => leads.find((l) => l.id === resolvedId) || propLead || null,
    [leads, resolvedId, propLead]
  );

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showLostModal, setShowLostModal] = useState(false);
  const [showWaMenu, setShowWaMenu] = useState(false);
  const [showEmailComposer, setShowEmailComposer] = useState(false);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activityType, setActivityType] = useState("note");
  const [activitySummary, setActivitySummary] = useState("");

  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskType, setNewTaskType] = useState("call");
  const [newTaskDue, setNewTaskDue] = useState(() => format(new Date(), "yyyy-MM-dd'T'10:00"));

  useEffect(() => {
    if (!isOpen || !lead?.id) return;
    let active = true;
    const load = async () => {
      setLoadingActivities(true);
      const res = await fetchLeadActivities(lead.id);
      if (active) {
        setActivities(res.data || []);
        setLoadingActivities(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [isOpen, lead?.id, lead?.pipeline_stage, fetchLeadActivities]);

  if (!isOpen || !lead) return null;

  const leadTasks = tasks.filter((t) => t.lead_id === lead.id && !t.completed_at);

  const handleStageChange = async (e) => {
    const newStage = e.target.value;
    if (newStage === lead.pipeline_stage) return;
    if (newStage === "Lost ❌") {
      setShowLostModal(true);
      return;
    }
    setIsSaving(true);
    const res = await updateLead(lead.id, { pipeline_stage: newStage });
    setIsSaving(false);
    if (res.success) {
      toast.success(`Moved to ${newStage}`);
    } else {
      toast.error(res.error || "Failed to update stage");
    }
  };

  const handleLostConfirm = async (reason) => {
    setShowLostModal(false);
    setIsSaving(true);
    const res = await updateLead(lead.id, {
      pipeline_stage: "Lost ❌",
      lost_reason: reason,
    });
    setIsSaving(false);
    if (res.success) {
      toast.info(`Marked as Lost (${reason})`);
    } else {
      toast.error(res.error || "Failed to update lead");
    }
  };

  const handleDelete = async () => {
    const ok = await toast.confirm({
      title: "Move Lead to Trash?",
      message: `Are you sure you want to move "${lead.name}" to Trash? You can restore it later from the Recycle Bin.`,
      confirmText: "Move to Trash",
      danger: true,
    });
    if (!ok) return;

    const res = await deleteLead(lead.id);
    if (res.success) {
      toast.success("Lead moved to Trash");
      onClose();
    } else {
      toast.error(res.error || "Failed to delete lead");
    }
  };

  const handleLogActivity = async (e) => {
    e.preventDefault();
    if (!activitySummary.trim()) return;
    const res = await logActivity(lead.id, activityType, activitySummary.trim());
    if (res.success && res.activity) {
      setActivities((prev) => [res.activity, ...prev]);
      setActivitySummary("");
      toast.success("Activity logged");
    } else {
      // Fallback: append to lead.notes if lead_activities table isn't migrated yet
      const stamp = format(new Date(), "MMM dd, HH:mm");
      const entry = `[${stamp} · ${ACTIVITY_LABELS[activityType]}] ${activitySummary.trim()}`;
      const updatedNotes = lead.notes ? `${entry}\n${lead.notes}` : entry;
      const fallback = await updateLead(lead.id, { notes: updatedNotes });
      if (fallback.success) {
        setActivitySummary("");
        toast.info("Saved into Lead Notes (run SQL migration for dedicated timeline)");
      } else {
        toast.error(res.error || "Could not log activity");
      }
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !newTaskDue) return;
    const res = await addFollowUpTask({
      lead_id: lead.id,
      title: newTaskTitle.trim(),
      task_type: newTaskType,
      due_at: new Date(newTaskDue).toISOString(),
    });
    if (res.success) {
      setNewTaskTitle("");
      toast.success("Task scheduled");
    } else {
      toast.error(res.error || "Run SQL migration to enable multi-task follow-ups");
    }
  };

  const handleSendEmail = async (e) => {
    e.preventDefault();
    if (!lead.email || !emailSubject.trim() || !emailBody.trim()) return;
    setSendingEmail(true);
    try {
      const { error } = await supabase.functions.invoke("send-email", {
        body: {
          mode: "direct_email",
          to: lead.email,
          subject: emailSubject.trim(),
          body: emailBody.trim(),
        },
      });
      if (error) throw error;
      await logActivity(lead.id, "email", `Sent email: "${emailSubject.trim()}"`);
      toast.success(`Email sent to ${lead.email}`);
      setShowEmailComposer(false);
      setEmailSubject("");
      setEmailBody("");
    } catch {
      // Fallback to mailto if edge function isn't deployed
      window.location.href = `mailto:${lead.email}?subject=${encodeURIComponent(
        emailSubject
      )}&body=${encodeURIComponent(emailBody)}`;
      toast.info("Opened default mail client");
      setShowEmailComposer(false);
    } finally {
      setSendingEmail(false);
    }
  };

  const formattedDateAdded = lead.created_at
    ? format(new Date(lead.created_at), "MMM dd, yyyy")
    : "Unknown";
  const formattedFollowUp = lead.follow_up_date
    ? format(parseISO(lead.follow_up_date), "MMM dd, yyyy")
    : "No Date Set";

  const score = calculateLeadScore(lead);
  const isHot = score > 60;
  const priorityMeta =
    priorityOptions.find((p) => p.value === lead.priority) || priorityOptions[1];
  const owner = profiles.find((p) => p.id === lead.assigned_to);

  return (
    <>
      <div
        className="fixed inset-0 bg-gray-900/60 z-40 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div
        className={cn(
          "fixed inset-y-0 right-0 max-w-lg w-full bg-white dark:bg-slate-900 shadow-2xl z-50 transform transition-transform duration-300 ease-in-out border-l border-gray-200 dark:border-white/10 flex flex-col pt-safe",
          isHot && "ring-4 ring-orange-500/20 border-l-orange-500"
        )}
      >
        {/* Header */}
        <div className="flex-none p-6 border-b border-gray-100 dark:border-white/10 flex items-start justify-between bg-gray-50/50 dark:bg-white/5">
          <div className="min-w-0 pr-3">
            <h2 className="text-2xl font-bold font-syne text-gray-900 dark:text-white truncate">
              {lead.name}
            </h2>
            {lead.company_name && (
              <div className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 font-medium mt-0.5 mb-2">
                <Building2 size={14} /> {lead.company_name}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-bold border inline-flex items-center",
                  stageColors[lead.pipeline_stage] || stageColors["New Lead"]
                )}
              >
                {lead.pipeline_stage}
              </span>

              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1",
                  isHot
                    ? "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30"
                    : "bg-gray-100 text-gray-600 border-gray-200 dark:bg-white/5 dark:text-gray-300 dark:border-white/10"
                )}
              >
                <Flame size={14} className={isHot ? "text-orange-500" : "text-gray-400"} />
                Score: {score}
              </span>

              {lead.priority && (
                <span
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-bold border",
                    priorityMeta.badge
                  )}
                >
                  {priorityMeta.label} Priority
                </span>
              )}
            </div>

            {/* Quick Outreach Actions */}
            <div className="flex flex-wrap items-center gap-2 mt-3 relative">
              {lead.phone_number && (
                <a
                  href={`tel:${lead.phone_number}`}
                  onClick={() => logActivity(lead.id, "call", `Initiated phone call to ${lead.phone_number}`)}
                  className="text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-blue-100 dark:hover:bg-blue-500/20 transition flex items-center gap-1"
                >
                  <Phone size={13} /> Call
                </a>
              )}

              {lead.phone_number && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowWaMenu((prev) => !prev)}
                    className="text-[#16a34a] dark:text-[#25D366] bg-[#25D366]/15 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-[#25D366]/25 transition flex items-center gap-1"
                  >
                    <MessageCircle size={13} /> WhatsApp
                  </button>

                  {showWaMenu && (
                    <div className="absolute left-0 top-9 z-30 w-64 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl shadow-xl p-2 space-y-1">
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        Choose Template
                      </div>
                      {crmSettings.whatsappTemplates.map((tpl) => {
                        const msg = interpolateTemplate(tpl.text, lead);
                        return (
                          <a
                            key={tpl.id}
                            href={formatWhatsAppUrl(lead.phone_number, msg)}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => {
                              setShowWaMenu(false);
                              logActivity(lead.id, "whatsapp", `Sent WhatsApp (${tpl.label})`);
                            }}
                            className="block px-2.5 py-2 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 text-xs text-gray-700 dark:text-gray-200"
                          >
                            <div className="font-bold">{tpl.label}</div>
                            <div className="text-[11px] text-gray-400 truncate">{msg}</div>
                          </a>
                        );
                      })}
                      <a
                        href={formatWhatsAppUrl(lead.phone_number)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setShowWaMenu(false)}
                        className="block px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#026cfe] hover:bg-blue-50 dark:hover:bg-white/5"
                      >
                        Open Blank Chat →
                      </a>
                    </div>
                  )}
                </div>
              )}

              {lead.email && (
                <button
                  type="button"
                  onClick={() => {
                    setEmailSubject(`Following up on your ${lead.service_needed} inquiry`);
                    setShowEmailComposer((prev) => !prev);
                  }}
                  className="text-purple-600 dark:text-purple-300 bg-purple-50 dark:bg-purple-500/15 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-purple-100 transition flex items-center gap-1"
                >
                  <Mail size={13} /> Email
                </button>
              )}

              {lead.website_url && (
                <a
                  href={lead.website_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-white/10 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-gray-200 transition flex items-center gap-1"
                >
                  <Globe size={13} /> Website
                </a>
              )}

              {lead.proposal_url && (
                <a
                  href={lead.proposal_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-orange-600 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 px-2.5 py-1.5 rounded-lg text-xs font-bold hover:bg-orange-100 transition flex items-center gap-1"
                >
                  <FileText size={13} /> Proposal
                </a>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full hover:bg-gray-200 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {showEmailComposer && lead.email && (
            <form
              onSubmit={handleSendEmail}
              className="p-4 rounded-xl bg-purple-50/70 dark:bg-purple-500/10 border border-purple-200 dark:border-purple-500/30 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
                  Email to {lead.email}
                </span>
                <button
                  type="button"
                  onClick={() => setShowEmailComposer(false)}
                  className="text-xs text-gray-500 hover:text-gray-800"
                >
                  Close
                </button>
              </div>
              <input
                type="text"
                required
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="Subject..."
                className="w-full bg-white dark:bg-slate-800 border border-purple-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white"
              />
              <textarea
                rows={3}
                required
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Write your message..."
                className="w-full bg-white dark:bg-slate-800 border border-purple-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-white resize-none"
              />
              <button
                type="submit"
                disabled={sendingEmail}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-60"
              >
                <Send size={13} /> {sendingEmail ? "Sending..." : "Send Email"}
              </button>
            </form>
          )}

          {/* Stage Selector */}
          <div className="space-y-1.5">
            <label className="text-xs text-gray-500 dark:text-gray-400 uppercase font-bold tracking-wider">
              Update Pipeline Stage
            </label>
            <select
              value={lead.pipeline_stage}
              onChange={handleStageChange}
              disabled={isSaving}
              className="w-full bg-white dark:bg-slate-800 border border-gray-300 dark:border-white/10 shadow-sm rounded-lg px-4 py-2.5 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#026cfe]/20 focus:border-[#026cfe] transition-all cursor-pointer font-medium"
            >
              {pipelineStages.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {lead.pipeline_stage === "Lost ❌" && lead.lost_reason && (
              <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                Lost Reason: {lead.lost_reason}
              </p>
            )}
          </div>

          {/* Key Metric Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-gray-50 dark:bg-white/5 rounded-xl p-4 border border-gray-200 dark:border-white/10">
              <div className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5 text-xs font-semibold mb-1">
                <IndianRupee size={14} /> Deal Value
              </div>
              <div className="text-xl font-bold text-gray-900 dark:text-white">
                {formatCurrency(lead.deal_value)}
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-white/5 rounded-xl p-4 border border-gray-200 dark:border-white/10">
              <div className="text-gray-500 dark:text-gray-400 flex items-center gap-1.5 text-xs font-semibold mb-1">
                <Calendar size={14} /> Follow-up
              </div>
              <div className="text-base font-bold text-gray-900 dark:text-white">
                {formattedFollowUp}
              </div>
            </div>
          </div>

          {/* Details */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-syne font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Lead Details
            </h3>
            <div className="bg-gray-50/70 dark:bg-white/5 rounded-xl border border-gray-200/70 dark:border-white/10 px-4 divide-y divide-gray-100 dark:divide-white/10 text-sm">
              <div className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Service</span>
                <span className="text-gray-900 dark:text-white font-bold">{lead.service_needed}</span>
              </div>
              <div className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Source</span>
                <span className="text-gray-900 dark:text-white font-bold">
                  {lead.lead_source || "Not specified"}
                </span>
              </div>
              <div className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Phone</span>
                <span className="text-gray-900 dark:text-white font-bold">
                  {lead.phone_number || "-"}
                </span>
              </div>
              <div className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium">Email</span>
                <span className="text-gray-900 dark:text-white font-bold">
                  {lead.email || "-"}
                </span>
              </div>
              {owner && (
                <div className="flex justify-between items-center py-2.5">
                  <span className="text-gray-500 dark:text-gray-400 font-medium">Owner</span>
                  <span className="text-gray-900 dark:text-white font-bold">
                    {owner.full_name || owner.email}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center py-2.5">
                <span className="text-gray-500 dark:text-gray-400 font-medium flex items-center gap-1">
                  <Clock size={13} /> Added
                </span>
                <span className="text-gray-900 dark:text-white font-bold">{formattedDateAdded}</span>
              </div>
            </div>
          </div>

          {lead.pipeline_stage === "Won ✅" && (
            <div className="bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 rounded-xl p-4 space-y-2 text-xs">
              <div className="font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Delivery &amp; Billing
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Project Status</span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {lead.project_status || "Not Started"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">Payment</span>
                <span className="font-bold text-gray-900 dark:text-white">
                  {lead.payment_status || "Unpaid"} ({formatCurrency(lead.amount_paid || 0)} paid)
                </span>
              </div>
              {lead.renewal_date && (
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Renewal Date</span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {lead.renewal_date}
                  </span>
                </div>
              )}
            </div>
          )}

          {lead.notes && (
            <div className="space-y-1.5">
              <h3 className="text-xs text-gray-500 dark:text-gray-400 uppercase font-bold tracking-wider">
                Notes
              </h3>
              <div className="bg-blue-50/50 dark:bg-blue-500/10 p-4 rounded-xl border border-blue-100 dark:border-blue-500/20 text-gray-700 dark:text-gray-200 font-medium text-sm whitespace-pre-wrap leading-relaxed">
                {lead.notes}
              </div>
            </div>
          )}

          {/* Follow-up Tasks Section */}
          {schemaStatus.tasksTable && (
            <div className="space-y-3">
              <h3 className="text-sm font-syne font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Open Tasks ({leadTasks.length})
              </h3>
              {leadTasks.length > 0 && (
                <div className="space-y-2">
                  {leadTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {t.title}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">
                          {t.task_type.toUpperCase()} · {format(new Date(t.due_at), "MMM dd, hh:mm a")}
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          const r = await completeFollowUpTask(t.id);
                          if (r.success) toast.success("Task completed");
                        }}
                        className="shrink-0 p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 rounded-lg"
                        title="Mark Complete"
                      >
                        <CheckCircle2 size={18} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Next task (e.g. Call back)"
                  className="sm:col-span-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                />
                <select
                  value={newTaskType}
                  onChange={(e) => setNewTaskType(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-xs text-gray-900 dark:text-white"
                >
                  <option value="call">Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="proposal">Proposal</option>
                  <option value="meeting">Meeting</option>
                  <option value="email">Email</option>
                </select>
                <input
                  type="datetime-local"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-xs text-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 bg-[#026cfe] hover:bg-[#0256cc] text-white rounded-lg px-3 py-2 text-xs font-bold"
                >
                  <Plus size={14} /> Add Task
                </button>
              </form>
            </div>
          )}

          {/* Activity Timeline */}
          <div className="space-y-3">
            <h3 className="text-sm font-syne font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Activity Log
            </h3>

            <form onSubmit={handleLogActivity} className="flex flex-col gap-2">
              <div className="flex gap-2">
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-2.5 py-2 text-xs font-semibold text-gray-800 dark:text-white"
                >
                  <option value="note">Note</option>
                  <option value="call">Call</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="meeting">Meeting</option>
                  <option value="email">Email</option>
                </select>
                <input
                  type="text"
                  value={activitySummary}
                  onChange={(e) => setActivitySummary(e.target.value)}
                  placeholder="Log a call outcome, note, or next step..."
                  className="flex-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-gray-900 dark:bg-white text-white dark:text-gray-900 text-xs font-bold hover:opacity-90"
                >
                  Log
                </button>
              </div>
            </form>

            {loadingActivities ? (
              <div className="text-xs text-gray-400">Loading timeline...</div>
            ) : activities.length === 0 ? (
              <div className="text-xs text-gray-400 py-2">
                {schemaStatus.activitiesTable
                  ? "No activity logged yet."
                  : "Activity timeline ready after running SQL migration (fallback logs save to Notes)."}
              </div>
            ) : (
              <div className="space-y-2 border-l-2 border-gray-200 dark:border-white/10 pl-3 ml-1">
                {activities.map((act) => (
                  <div key={act.id} className="text-xs">
                    <div className="flex items-center gap-2 text-gray-400">
                      <span className="font-bold text-[#026cfe] dark:text-blue-400 uppercase">
                        {ACTIVITY_LABELS[act.type] || act.type}
                      </span>
                      <span>·</span>
                      <span>{format(new Date(act.created_at), "MMM dd, hh:mm a")}</span>
                    </div>
                    <p className="text-gray-700 dark:text-gray-200 mt-0.5 leading-snug">
                      {act.summary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex-none p-5 border-t border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 grid grid-cols-2 gap-3 pb-safe">
          <button
            onClick={() => setIsEditModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-800 dark:text-white py-2.5 rounded-lg font-bold transition-colors border border-gray-300 dark:border-white/10 shadow-sm text-sm"
          >
            <Edit2 size={16} /> Edit
          </button>
          <button
            onClick={handleDelete}
            className="flex items-center justify-center gap-2 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-600 dark:text-red-400 py-2.5 rounded-lg font-bold transition-colors border border-red-200 dark:border-red-500/30 shadow-sm text-sm"
          >
            <Trash2 size={16} /> Move to Trash
          </button>
        </div>
      </div>

      <LeadModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        initialData={lead}
      />

      <LostReasonModal
        isOpen={showLostModal}
        leadName={lead.name}
        onCancel={() => setShowLostModal(false)}
        onConfirm={handleLostConfirm}
      />
    </>
  );
}
