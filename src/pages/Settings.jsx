import { useState } from "react";
import { useLeads } from "../context/LeadContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  serviceOptions,
  leadSourceOptions,
  defaultWhatsappTemplates,
} from "../lib/utils";
import {
  CheckCircle2,
  AlertTriangle,
  Copy,
  RotateCcw,
  Save,
  Database,
  Webhook,
  Bell,
  Users,
  UserCog,
} from "lucide-react";

export default function Settings() {
  const { schemaStatus, fetchLeads, crmSettings, saveSettings, profiles, updateMemberRole } =
    useLeads();
  const { profile, updateProfile } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState(profile?.full_name || "");
  const [servicesText, setServicesText] = useState(crmSettings.services.join("\n"));
  const [sourcesText, setSourcesText] = useState(crmSettings.sources.join("\n"));
  const [templates, setTemplates] = useState(crmSettings.whatsappTemplates);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const { error } = await updateProfile({ full_name: fullName });
    if (error) toast.error(error.message);
    else {
      toast.success("Profile updated");
      fetchLeads();
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const services = servicesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const sources = sourcesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await saveSettings({
      services: services.length ? services : serviceOptions,
      sources: sources.length ? sources : leadSourceOptions,
      whatsappTemplates: templates.filter((t) => t.label.trim() && t.text.trim()),
      companyName: "Webgrit",
    });
    if (res.success) {
      toast.success(
        res.localOnly
          ? "Saved locally (run SQL migration to sync across team)"
          : "CRM settings saved to database"
      );
    } else {
      toast.error(res.error || "Failed to save settings");
    }
  };

  const handleReset = async () => {
    setServicesText(serviceOptions.join("\n"));
    setSourcesText(leadSourceOptions.join("\n"));
    setTemplates(defaultWhatsappTemplates);
    await saveSettings({
      services: serviceOptions,
      sources: leadSourceOptions,
      whatsappTemplates: defaultWhatsappTemplates,
      companyName: "Webgrit",
    });
    toast.info("Settings reset to defaults");
  };

  const webhookSnippet = `curl -X POST "${window.location.origin}/api/webhook-lead" \\
  -H "Authorization: Bearer YOUR_WEBHOOK_SECRET" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Acme Retail",
    "phone_number": "+91 9876543210",
    "email": "founder@acmeretail.in",
    "company_name": "Acme Retail Pvt Ltd",
    "service_needed": "E-commerce Store",
    "lead_source": "Website Form",
    "deal_value": 45000,
    "notes": "Requested Shopify/custom store quote"
  }'`;

  const allMigrated =
    schemaStatus.extendedColumns &&
    schemaStatus.followupColumns &&
    schemaStatus.activitiesTable &&
    schemaStatus.tasksTable &&
    schemaStatus.profilesTable &&
    schemaStatus.settingsTable;

  const oneSignalConfigured =
    Boolean(import.meta.env.VITE_ONESIGNAL_APP_ID) &&
    import.meta.env.VITE_ONESIGNAL_APP_ID !== "YOUR_ONESIGNAL_APP_ID_HERE";

  return (
    <div className="space-y-8 max-w-4xl mx-auto animate-in slide-in-from-bottom-4 fade-in duration-500 pb-12">
      <div>
        <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
          CRM Settings &amp; Team
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Manage your profile, team roles, database-synced lists, templates, and webhooks.
        </p>
      </div>

      {/* Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4"
      >
        <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white flex items-center gap-2">
          <UserCog size={19} className="text-[#026cfe]" /> My Profile
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-gray-900 dark:text-white"
            />
          </div>
          <div className="flex items-center justify-between sm:justify-start gap-3">
            <div className="text-xs text-gray-500 dark:text-gray-400">
              Role: <strong className="uppercase text-[#026cfe]">{profile?.role || "admin"}</strong>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#026cfe] hover:bg-[#0256cc] text-white text-xs font-bold"
            >
              <Save size={14} /> Update Name
            </button>
          </div>
        </div>
      </form>

      {/* Team Members */}
      {profiles.length > 0 && (
        <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white flex items-center gap-2">
            <Users size={19} className="text-[#026cfe]" /> Team Members ({profiles.length})
          </h2>
          <div className="divide-y divide-gray-100 dark:divide-white/10">
            {profiles.map((member) => (
              <div
                key={member.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-sm text-gray-900 dark:text-white">
                    {member.full_name}
                  </div>
                  <div className="text-xs text-gray-400">{member.email}</div>
                </div>
                <select
                  value={member.role}
                  disabled={profile?.role !== "admin"}
                  onChange={async (e) => {
                    const r = await updateMemberRole(member.id, e.target.value);
                    if (r.success) toast.success(`Updated ${member.full_name} to ${e.target.value}`);
                    else toast.error(r.error || "Could not update role");
                  }}
                  className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold text-gray-800 dark:text-white disabled:opacity-60"
                >
                  <option value="admin">Admin</option>
                  <option value="member">Member</option>
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Database Migration Status */}
      <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white flex items-center gap-2">
            <Database size={19} className="text-[#026cfe]" /> Supabase Schema Status
          </h2>
          <button
            onClick={fetchLeads}
            className="text-xs font-bold text-[#026cfe] hover:underline"
          >
            Re-check
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {[
            { key: "extendedColumns", label: "Extended Lead & Client Columns" },
            { key: "followupColumns", label: "Follow-up Attempt & Snooze Columns (002)" },
            { key: "activitiesTable", label: "lead_activities Table (Timeline)" },
            { key: "tasksTable", label: "follow_up_tasks Table (Multi-Task)" },
            { key: "profilesTable", label: "profiles Table (Team Assignment)" },
            { key: "settingsTable", label: "crm_settings Table (Synced Config)" },
          ].map((item) => {
            const ok = schemaStatus[item.key];
            return (
              <div
                key={item.key}
                className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10"
              >
                {ok ? (
                  <CheckCircle2 size={17} className="text-emerald-500 shrink-0" />
                ) : (
                  <AlertTriangle size={17} className="text-amber-500 shrink-0" />
                )}
                <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        {!allMigrated && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            Run <code className="font-mono font-bold">supabase/migrations/001_crm_upgrade.sql</code> in your Supabase SQL Editor to enable all upgraded CRM features.
          </div>
        )}
      </div>

      {/* Custom Lists & WhatsApp Templates */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
              Service Options (one per line)
            </label>
            <textarea
              rows={6}
              value={servicesText}
              onChange={(e) => setServicesText(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
              Lead Sources (one per line)
            </label>
            <textarea
              rows={6}
              value={sourcesText}
              onChange={(e) => setSourcesText(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white"
            />
          </div>
        </div>

        <div className="space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-300">
            WhatsApp Templates (supports {"{{name}}"}, {"{{service_needed}}"}, {"{{company_name}}"})
          </label>
          <div className="space-y-3">
            {templates.map((tpl, idx) => (
              <div
                key={tpl.id}
                className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 space-y-2"
              >
                <input
                  type="text"
                  value={tpl.label}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...tpl, label: e.target.value };
                    setTemplates(next);
                  }}
                  className="w-full sm:w-64 bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-1.5 text-xs font-bold text-gray-900 dark:text-white"
                />
                <textarea
                  rows={2}
                  value={tpl.text}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...tpl, text: e.target.value };
                    setTemplates(next);
                  }}
                  className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-800 dark:text-gray-200"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap justify-between items-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-white/5"
          >
            <RotateCcw size={14} /> Reset Defaults
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#026cfe] hover:bg-[#0256cc] text-white text-sm font-bold"
          >
            <Save size={16} /> Save Settings
          </button>
        </div>
      </form>

      {/* Webhook & Notifications */}
      <div className="bg-white dark:bg-slate-900/90 border border-gray-200 dark:border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-syne text-gray-900 dark:text-white flex items-center gap-2">
            <Webhook size={19} className="text-[#026cfe]" /> Inbound Lead Webhook
          </h2>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(webhookSnippet);
              toast.success("Copied webhook cURL snippet");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#026cfe] hover:underline"
          >
            <Copy size={14} /> Copy cURL
          </button>
        </div>

        <pre className="bg-slate-950 text-slate-100 p-4 rounded-xl text-xs overflow-x-auto font-mono">
          {webhookSnippet}
        </pre>

        <div className="flex items-center gap-2 text-xs font-semibold pt-2 text-gray-600 dark:text-gray-300">
          <Bell size={15} className={oneSignalConfigured ? "text-emerald-500" : "text-amber-500"} />
          <span>
            OneSignal Web Push:{" "}
            {oneSignalConfigured
              ? "Configured via VITE_ONESIGNAL_APP_ID"
              : "Not configured (set VITE_ONESIGNAL_APP_ID in .env)"}
          </span>
        </div>
      </div>
    </div>
  );
}
