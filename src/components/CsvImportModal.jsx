import { useState } from "react";
import { Upload, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import { pipelineStages, serviceOptions, leadSourceOptions } from "../lib/utils";

function parseCsvText(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((c) => c !== "")) rows.push(row);
  }
  return rows;
}

const TARGET_FIELDS = [
  { key: "name", label: "Name (Required)" },
  { key: "phone_number", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "company_name", label: "Company" },
  { key: "service_needed", label: "Service" },
  { key: "lead_source", label: "Lead Source" },
  { key: "deal_value", label: "Deal Value" },
  { key: "pipeline_stage", label: "Stage" },
  { key: "follow_up_date", label: "Follow-up Date (YYYY-MM-DD)" },
  { key: "notes", label: "Notes" },
];

export default function CsvImportModal({ isOpen, onClose }) {
  const { addLeadsBulk, findDuplicateLead } = useLeads();
  const toast = useToast();

  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (parsed.length < 2) {
      toast.error("CSV must include a header row and at least one lead row.");
      return;
    }
    const hdrs = parsed[0];
    const dataRows = parsed.slice(1);
    setHeaders(hdrs);
    setRows(dataRows);

    // Auto-guess mappings by header name
    const auto = {};
    hdrs.forEach((h, idx) => {
      const lower = h.toLowerCase();
      if (lower.includes("name") && !lower.includes("company")) auto.name = String(idx);
      else if (lower.includes("phone") || lower.includes("mobile") || lower.includes("whatsapp"))
        auto.phone_number = String(idx);
      else if (lower.includes("email") || lower.includes("mail")) auto.email = String(idx);
      else if (lower.includes("company") || lower.includes("business"))
        auto.company_name = String(idx);
      else if (lower.includes("service")) auto.service_needed = String(idx);
      else if (lower.includes("source")) auto.lead_source = String(idx);
      else if (lower.includes("value") || lower.includes("amount") || lower.includes("budget"))
        auto.deal_value = String(idx);
      else if (lower.includes("stage") || lower.includes("status"))
        auto.pipeline_stage = String(idx);
      else if (lower.includes("follow")) auto.follow_up_date = String(idx);
      else if (lower.includes("note")) auto.notes = String(idx);
    });
    setMapping(auto);
  };

  const handleImport = async () => {
    if (mapping.name === undefined || mapping.name === "") {
      toast.error("Please map the Name column first.");
      return;
    }

    setImporting(true);
    const prepared = [];
    let skipped = 0;

    for (const r of rows) {
      const getVal = (key) => {
        const idx = mapping[key];
        return idx !== undefined && idx !== "" ? r[Number(idx)] || "" : "";
      };

      const name = getVal("name").trim();
      if (!name) continue;

      const phone_number = getVal("phone_number").trim();
      const email = getVal("email").trim();

      if (skipDuplicates && findDuplicateLead({ phone_number, email })) {
        skipped++;
        continue;
      }

      const rawStage = getVal("pipeline_stage").trim();
      const stage = pipelineStages.includes(rawStage) ? rawStage : "New Lead";

      const rawService = getVal("service_needed").trim();
      const service_needed = serviceOptions.includes(rawService) ? rawService : "Other";

      const rawSource = getVal("lead_source").trim();
      const lead_source = leadSourceOptions.includes(rawSource) ? rawSource : "Other";

      const rawDate = getVal("follow_up_date").trim();
      const follow_up_date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;

      prepared.push({
        name,
        phone_number,
        email: email || null,
        company_name: getVal("company_name").trim() || null,
        service_needed,
        lead_source,
        deal_value: Number(String(getVal("deal_value")).replace(/[^0-9.]/g, "")) || 0,
        pipeline_stage: stage,
        follow_up_date,
        notes: getVal("notes").trim() || "Imported via CSV",
      });
    }

    if (prepared.length === 0) {
      setImporting(false);
      toast.warning(`No new leads to import (${skipped} duplicates skipped).`);
      return;
    }

    const res = await addLeadsBulk(prepared);
    setImporting(false);

    if (res.success) {
      toast.success(
        `Imported ${res.count} lead(s)${skipped > 0 ? ` (${skipped} duplicates skipped)` : ""}`
      );
      setHeaders([]);
      setRows([]);
      onClose();
    } else {
      toast.error("Import failed: " + res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-white/10">
          <h2 className="text-xl font-bold font-syne text-gray-900 dark:text-white">
            Import Leads from CSV
          </h2>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-full"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 dark:border-white/15 rounded-2xl p-6 cursor-pointer hover:border-[#026cfe] transition-colors bg-gray-50/50 dark:bg-white/5">
            <Upload size={28} className="text-[#026cfe] mb-2" />
            <span className="text-sm font-bold text-gray-800 dark:text-white">
              Click to select a .csv file
            </span>
            <span className="text-xs text-gray-400 mt-1">
              Exported from Meta Lead Ads, Google Sheets, or Excel
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
          </label>

          {rows.length > 0 && (
            <>
              <div className="flex items-center justify-between text-sm bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 px-4 py-2.5 rounded-xl text-blue-800 dark:text-blue-300">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 size={16} /> Found {rows.length} rows and {headers.length} columns
                </span>
                <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="rounded"
                  />
                  Skip duplicates
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TARGET_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                      {field.label}
                    </label>
                    <select
                      value={mapping[field.key] ?? ""}
                      onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                      className="w-full bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-xs text-gray-900 dark:text-white"
                    >
                      <option value="">-- Ignore --</option>
                      {headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={String(i)}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="text-xs text-gray-400 flex items-center gap-1.5">
                <AlertTriangle size={14} /> Unknown stages default to &quot;New Lead&quot;; unknown services default to &quot;Other&quot;.
              </div>
            </>
          )}
        </div>

        <div className="p-5 border-t border-gray-100 dark:border-white/10 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            disabled={rows.length === 0 || importing}
            onClick={handleImport}
            className="px-5 py-2 rounded-lg text-sm font-bold bg-[#026cfe] hover:bg-[#0256cc] text-white disabled:opacity-50"
          >
            {importing ? "Importing..." : `Import ${rows.length || ""} Leads`}
          </button>
        </div>
      </div>
    </div>
  );
}
