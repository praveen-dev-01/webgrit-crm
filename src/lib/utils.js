import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export const stageColors = {
  "New Lead": "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  "Contacted": "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
  "Discovery Done": "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  "Proposal Sent": "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30",
  "Won ✅": "bg-green-100 text-green-700 border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30",
  "Lost ❌": "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30",
};

export const serviceOptions = [
  "Business Website",
  "E-commerce Store",
  "Landing Page",
  "SEO & Maintenance",
  "Other",
];

export const pipelineStages = [
  "New Lead",
  "Contacted",
  "Discovery Done",
  "Proposal Sent",
  "Won ✅",
  "Lost ❌",
];

export const CLOSED_STAGES = new Set(["Won ✅", "Lost ❌"]);

export const stageProbabilities = {
  "New Lead": 0.1,
  "Contacted": 0.25,
  "Discovery Done": 0.5,
  "Proposal Sent": 0.75,
  "Won ✅": 1,
  "Lost ❌": 0,
};

export const leadSourceOptions = [
  "Website Form",
  "Instagram DM",
  "Meta Ads",
  "Google Ads",
  "WhatsApp Inbound",
  "Referral",
  "Cold Outreach",
  "LinkedIn",
  "Other",
];

export const priorityOptions = [
  { value: "high", label: "High", badge: "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30" },
  { value: "medium", label: "Medium", badge: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30" },
  { value: "low", label: "Low", badge: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30" },
];

export const lostReasonOptions = [
  "Budget / Pricing",
  "Timing / Not Ready",
  "Chose Competitor",
  "Unresponsive / Ghosted",
  "Scope Mismatch",
  "Other",
];

export const projectStatusOptions = [
  "Not Started",
  "Kickoff",
  "In Progress",
  "Client Review",
  "Delivered",
  "Retainer Active",
];

export const paymentStatusOptions = [
  "Unpaid",
  "Advance Paid",
  "Paid in Full",
  "Recurring",
];

export const defaultWhatsappTemplates = [
  {
    id: "intro",
    label: "Initial Intro",
    text: "Hi {{name}}, thanks for reaching out to Webgrit regarding your {{service_needed}} project! When would be a good time for a quick 10-minute call today?",
  },
  {
    id: "discovery",
    label: "Discovery Reminder",
    text: "Hi {{name}}, just checking in ahead of our discovery discussion for your {{service_needed}}. Let me know if you have any reference websites to share!",
  },
  {
    id: "proposal",
    label: "Proposal Follow-up",
    text: "Hi {{name}}, wanted to check if you had a chance to review the {{service_needed}} proposal we shared. Happy to clarify anything on scope or timeline.",
  },
  {
    id: "checkin",
    label: "Gentle Check-in",
    text: "Hi {{name}}, hope your week is going well! Wanted to follow up on your {{service_needed}} requirements whenever you're ready to move forward.",
  },
];

export function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export function formatWhatsAppUrl(phone, message = "") {
  const digits = String(phone || "").replace(/[^0-9]/g, "");
  if (!digits) return "#";
  // Default 10-digit Indian numbers to +91 for wa.me links
  const fullDigits = digits.length === 10 ? `91${digits}` : digits;
  const base = `https://wa.me/${fullDigits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export function interpolateTemplate(template, lead) {
  return String(template || "")
    .replaceAll("{{name}}", lead?.name || "there")
    .replaceAll("{{service_needed}}", lead?.service_needed || "project")
    .replaceAll("{{company_name}}", lead?.company_name || "your team")
    .replaceAll("{{deal_value}}", formatCurrency(lead?.deal_value || 0));
}

export function sanitizeCsvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function isClosedStage(stage) {
  return CLOSED_STAGES.has(stage);
}

export function getRecommendedWhatsappTemplate(lead, templates = defaultWhatsappTemplates) {
  const list = Array.isArray(templates) && templates.length ? templates : defaultWhatsappTemplates;
  const stage = lead?.pipeline_stage;

  if (stage === "New Lead") {
    return list.find((t) => t.id === "intro") || list[0];
  }
  if (stage === "Contacted" || stage === "Discovery Done") {
    return list.find((t) => t.id === "discovery") || list.find((t) => t.id === "proposal") || list[0];
  }
  if (stage === "Proposal Sent") {
    return list.find((t) => t.id === "proposal") || list[0];
  }
  return list.find((t) => t.id === "checkin") || list[0];
}

export function getNextMondayIso(fromDate = new Date()) {
  const d = new Date(fromDate);
  const day = d.getDay(); // 0=Sun, 1=Mon
  const diff = day === 0 ? 1 : 8 - day;
  d.setDate(d.getDate() + diff);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toIsoDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function resolveDatePreset(preset, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "all") return { startDate: "", endDate: "" };
  if (preset === "today") {
    const iso = toIsoDate(today);
    return { startDate: iso, endDate: iso };
  }
  if (preset === "week") {
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay());
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  if (preset === "month") {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  if (preset === "last_month") {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
  }
  if (preset === "7d") {
    const start = new Date(today);
    start.setDate(today.getDate() - 6);
    return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
  }
  if (preset === "30d") {
    const start = new Date(today);
    start.setDate(today.getDate() - 29);
    return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
  }
  if (preset === "90d") {
    const start = new Date(today);
    start.setDate(today.getDate() - 89);
    return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
  }
  return { startDate: "", endDate: "" };
}

export function resolveMonthRange(monthStr) {
  if (!/^\d{4}-\d{2}$/.test(String(monthStr || ""))) {
    return { startDate: "", endDate: "" };
  }
  const [y, m] = monthStr.split("-").map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

export function calculateLeadScore(lead) {
  if (!lead) return 0;
  if (lead.pipeline_stage === "Lost ❌") return 0;
  if (lead.pipeline_stage === "Won ✅") return 100;

  let score = 10;

  if (lead.pipeline_stage === "Contacted") score += 15;
  if (lead.pipeline_stage === "Discovery Done") score += 35;
  if (lead.pipeline_stage === "Proposal Sent") score += 55;

  const value = Number(lead.deal_value) || 0;
  if (value > 10000) score += 10;
  if (value > 50000) score += 10;
  if (value > 100000) score += 10;

  if (lead.priority === "high") score += 10;
  if (lead.email) score += 5;

  return Math.min(score, 99);
}

const CRM_SETTINGS_KEY = "webgrit_crm_settings_v1";

export function loadCrmSettings() {
  try {
    const raw = localStorage.getItem(CRM_SETTINGS_KEY);
    if (!raw) {
      return {
        services: serviceOptions,
        sources: leadSourceOptions,
        whatsappTemplates: defaultWhatsappTemplates,
        companyName: "Webgrit",
      };
    }
    const parsed = JSON.parse(raw);
    return {
      services: Array.isArray(parsed.services) && parsed.services.length ? parsed.services : serviceOptions,
      sources: Array.isArray(parsed.sources) && parsed.sources.length ? parsed.sources : leadSourceOptions,
      whatsappTemplates:
        Array.isArray(parsed.whatsappTemplates) && parsed.whatsappTemplates.length
          ? parsed.whatsappTemplates
          : defaultWhatsappTemplates,
      companyName: parsed.companyName || "Webgrit",
    };
  } catch {
    return {
      services: serviceOptions,
      sources: leadSourceOptions,
      whatsappTemplates: defaultWhatsappTemplates,
      companyName: "Webgrit",
    };
  }
}

export function saveCrmSettings(settings) {
  localStorage.setItem(CRM_SETTINGS_KEY, JSON.stringify(settings));
}
