import { useEffect, useState } from "react";
import {
  X,
  Phone,
  MessageCircle,
  Mail,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Flame,
  Zap,
  AlertTriangle,
} from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  calculateLeadScore,
  formatCurrency,
  formatWhatsAppUrl,
  getRecommendedWhatsappTemplate,
  interpolateTemplate,
  lostReasonOptions,
  pipelineStages,
  stageColors,
  cn,
} from "../lib/utils";
import { addDays, format, startOfToday } from "date-fns";

export default function FollowUpSprintModal({ isOpen, onClose, queue }) {
  const { crmSettings, fetchLeadActivities, recordFollowUpOutcome, logActivity } = useLeads();
  const toast = useToast();

  const [index, setIndex] = useState(0);
  const [activities, setActivities] = useState([]);
  const [note, setNote] = useState("");
  const [channel, setChannel] = useState("whatsapp");
  const [nextDate, setNextDate] = useState(() =>
    format(addDays(startOfToday(), 2), "yyyy-MM-dd")
  );
  const [nextStage, setNextStage] = useState("");
  const [lostReason, setLostReason] = useState(lostReasonOptions[0]);
  const [saving, setSaving] = useState(false);

  const safeIndex = Math.min(index, Math.max(0, queue.length - 1));
  const currentLead = queue[safeIndex] || null;

  useEffect(() => {
    if (!isOpen || !currentLead?.id) return;
    let active = true;
    fetchLeadActivities(currentLead.id).then((res) => {
      if (active) setActivities((res.data || []).slice(0, 4));
    });
    return () => {
      active = false;
    };
  }, [isOpen, currentLead?.id, fetchLeadActivities]);

  if (!isOpen) return null;

  if (!currentLead) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/70 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-2xl max-w-md w-full p-8 text-center shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <CheckCircle2 size={44} className="mx-auto text-emerald-500 mb-3" />
          <h3 className="text-xl font-bold font-syne text-gray-900 dark:text-white mb-2">
            Sprint Complete!
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            All overdue and due-today follow-ups in this queue are handled.
          </p>
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[#026cfe] text-white font-bold text-sm"
          >
            Back to Follow-ups
          </button>
        </div>
      </div>
    );
  }

  const score = calculateLeadScore(currentLead);
  const attempts = Number(currentLead.followup_attempts) || 0;
  const snoozes = Number(currentLead.snooze_count) || 0;
  const recommendedTpl = getRecommendedWhatsappTemplate(
    currentLead,
    crmSettings.whatsappTemplates
  );

  const handleLogOutcome = async (outcomeLabel, overrideDays = null, overrideStage = null) => {
    setSaving(true);
    const targetDate =
      overrideDays !== null
        ? format(addDays(startOfToday(), overrideDays), "yyyy-MM-dd")
        : nextDate;
    const targetStage = overrideStage || nextStage || null;

    const res = await recordFollowUpOutcome({
      leadId: currentLead.id,
      outcome: outcomeLabel,
      channel,
      note: note.trim(),
      nextFollowUpDate:
        targetStage === "Won ✅" || targetStage === "Lost ❌" ? null : targetDate,
      nextStage: targetStage,
      lostReason: targetStage === "Lost ❌" ? lostReason : null,
    });

    setSaving(false);
    if (res.success) {
      toast.success(`Logged "${outcomeLabel}" for ${currentLead.name}`);
      setNote("");
      setNextStage("");
      if (safeIndex >= queue.length - 1) {
        setIndex(0);
      }
    } else {
      toast.error(res.error || "Could not log outcome");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/5">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#026cfe]/10 text-[#026cfe] dark:text-blue-400 text-xs font-bold">
              <Zap size={13} /> Focus Sprint · {safeIndex + 1} of {queue.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40 text-gray-600 dark:text-gray-300"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                disabled={safeIndex >= queue.length - 1}
                onClick={() => setIndex((i) => Math.min(queue.length - 1, i + 1))}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40 text-gray-600 dark:text-gray-300"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-gray-100 dark:divide-white/10 overflow-y-auto flex-1">
          {/* Left: Context */}
          <div className="p-6 space-y-4">
            <div>
              <h2 className="text-2xl font-bold font-syne text-gray-900 dark:text-white">
                {currentLead.name}
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {currentLead.service_needed}
                {currentLead.company_name ? ` · ${currentLead.company_name}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <span
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-bold border",
                  stageColors[currentLead.pipeline_stage] || stageColors["New Lead"]
                )}
              >
                {currentLead.pipeline_stage}
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 dark:bg-blue-500/15 text-[#026cfe] dark:text-blue-300">
                {formatCurrency(currentLead.deal_value)}
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-300 inline-flex items-center gap-1">
                <Flame size={12} /> Score {score}
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200">
                Touch #{attempts + 1}
              </span>
              {snoozes >= 2 && (
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                  <AlertTriangle size={12} /> Snoozed {snoozes}x
                </span>
              )}
            </div>

            {/* Outreach Buttons */}
            <div className="flex flex-wrap gap-2 pt-1">
              {currentLead.phone_number && (
                <a
                  href={`tel:${currentLead.phone_number}`}
                  onClick={() => {
                    setChannel("call");
                    logActivity(currentLead.id, "call", `Called ${currentLead.phone_number}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 text-xs font-bold hover:bg-blue-100"
                >
                  <Phone size={14} /> Call {currentLead.phone_number}
                </a>
              )}
              {currentLead.phone_number && (
                <a
                  href={formatWhatsAppUrl(
                    currentLead.phone_number,
                    interpolateTemplate(recommendedTpl.text, currentLead)
                  )}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    setChannel("whatsapp");
                    logActivity(
                      currentLead.id,
                      "whatsapp",
                      `Sent WhatsApp (${recommendedTpl.label})`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366]/15 text-[#16a34a] dark:text-[#25D366] text-xs font-bold hover:bg-[#25D366]/25"
                >
                  <MessageCircle size={14} /> WhatsApp ({recommendedTpl.label})
                </a>
              )}
              {currentLead.email && (
                <a
                  href={`mailto:${currentLead.email}`}
                  onClick={() => setChannel("email")}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 text-xs font-bold"
                >
                  <Mail size={14} /> Email
                </a>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Lead Notes
              </div>
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 text-xs text-gray-700 dark:text-gray-200 whitespace-pre-wrap max-h-32 overflow-y-auto">
                {currentLead.notes || "No notes added yet."}
              </div>
            </div>

            {/* Recent Activity */}
            {activities.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Recent Activity
                </div>
                <div className="space-y-1.5">
                  {activities.map((a) => (
                    <div
                      key={a.id}
                      className="text-xs text-gray-600 dark:text-gray-300 bg-gray-50/70 dark:bg-white/5 px-3 py-2 rounded-lg"
                    >
                      <span className="font-bold uppercase text-[#026cfe] mr-1.5">{a.type}</span>
                      {a.summary}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Outcome Loop */}
          <div className="p-6 space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
              1-Click Outcome &amp; Next Step
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleLogOutcome("No Answer", 2)}
                className="px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 text-xs font-bold hover:bg-amber-100 text-left"
              >
                No Answer → +2d
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleLogOutcome("WhatsApp Sent", 2)}
                className="px-3 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold hover:bg-emerald-100 text-left"
              >
                Message Sent → +2d
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleLogOutcome("Spoke — Interested", 3)}
                className="px-3 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 text-xs font-bold hover:bg-blue-100 text-left"
              >
                Spoke (Interested) → +3d
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleLogOutcome("Move to Proposal Sent", 2, "Proposal Sent")}
                className="px-3 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30 text-xs font-bold hover:bg-purple-100 text-left"
              >
                Sent Proposal → +2d
              </button>
            </div>

            <div className="border-t border-gray-100 dark:border-white/10 pt-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-gray-400">
                Or Custom Log
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                >
                  <option value="whatsapp">Channel: WhatsApp</option>
                  <option value="call">Channel: Call</option>
                  <option value="email">Channel: Email</option>
                  <option value="meeting">Channel: Meeting</option>
                </select>
                <input
                  type="date"
                  value={nextDate}
                  onChange={(e) => setNextDate(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                />
              </div>

              <select
                value={nextStage}
                onChange={(e) => setNextStage(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
              >
                <option value="">Keep stage ({currentLead.pipeline_stage})</option>
                {pipelineStages.map((s) => (
                  <option key={s} value={s}>
                    Move to: {s}
                  </option>
                ))}
              </select>

              {nextStage === "Lost ❌" && (
                <select
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border border-red-200 dark:border-red-500/30 rounded-xl px-3 py-2 text-xs text-gray-900 dark:text-white"
                >
                  {lostReasonOptions.map((r) => (
                    <option key={r} value={r}>
                      Lost Reason: {r}
                    </option>
                  ))}
                </select>
              )}

              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Call/chat summary or next step..."
                className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-xs text-gray-900 dark:text-white resize-none"
              />

              <button
                type="button"
                disabled={saving}
                onClick={() => handleLogOutcome("Follow-up Logged")}
                className="w-full py-2.5 rounded-xl bg-[#026cfe] hover:bg-[#0256cc] text-white text-sm font-bold disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save & Next Lead →"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
