import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "./AuthContext";
import {
  normalizePhone,
  loadCrmSettings,
  saveCrmSettings as saveLocalCrmSettings,
} from "../lib/utils";

const LeadContext = createContext({});

const CORE_LEAD_FIELDS = new Set([
  "name",
  "phone_number",
  "service_needed",
  "deal_value",
  "pipeline_stage",
  "follow_up_date",
  "notes",
  "is_deleted",
]);

function extractCoreFields(payload) {
  const core = {};
  for (const [k, v] of Object.entries(payload)) {
    if (CORE_LEAD_FIELDS.has(k)) {
      core[k] = v;
    }
  }
  return core;
}

function isMissingTableOrColumn(err) {
  if (!err) return false;
  const code = err.code || "";
  const msg = String(err.message || "");
  return (
    code === "PGRST204" ||
    code === "PGRST205" ||
    code === "42P01" ||
    code === "42703" ||
    msg.includes("does not exist") ||
    msg.includes("Could not find")
  );
}

export function LeadProvider({ children }) {
  const { user } = useAuth();
  const [allLeadsRaw, setAllLeadsRaw] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [crmSettings, setCrmSettings] = useState(() => loadCrmSettings());
  const [sessionCompletedToday, setSessionCompletedToday] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [schemaStatus, setSchemaStatus] = useState({
    extendedColumns: true,
    followupColumns: true,
    activitiesTable: true,
    tasksTable: true,
    profilesTable: true,
    settingsTable: true,
  });

  const fetchSecondaryData = useCallback(async () => {
    const [tasksRes, profilesRes, settingsRes] = await Promise.all([
      supabase.from("follow_up_tasks").select("*").order("due_at", { ascending: true }),
      supabase.from("profiles").select("*").order("full_name", { ascending: true }),
      supabase.from("crm_settings").select("*").eq("id", "default").maybeSingle(),
    ]);

    if (tasksRes.error && isMissingTableOrColumn(tasksRes.error)) {
      setSchemaStatus((prev) => ({ ...prev, tasksTable: false }));
      setTasks([]);
    } else if (!tasksRes.error) {
      setSchemaStatus((prev) => ({ ...prev, tasksTable: true }));
      setTasks(tasksRes.data || []);
    }

    if (profilesRes.error && isMissingTableOrColumn(profilesRes.error)) {
      setSchemaStatus((prev) => ({ ...prev, profilesTable: false }));
      setProfiles([]);
    } else if (!profilesRes.error) {
      setSchemaStatus((prev) => ({ ...prev, profilesTable: true }));
      setProfiles(profilesRes.data || []);
    }

    if (settingsRes.error && isMissingTableOrColumn(settingsRes.error)) {
      setSchemaStatus((prev) => ({ ...prev, settingsTable: false }));
    } else if (!settingsRes.error) {
      setSchemaStatus((prev) => ({ ...prev, settingsTable: true }));
      if (settingsRes.data) {
        const merged = {
          services: settingsRes.data.services?.length
            ? settingsRes.data.services
            : loadCrmSettings().services,
          sources: settingsRes.data.sources?.length
            ? settingsRes.data.sources
            : loadCrmSettings().sources,
          whatsappTemplates: settingsRes.data.whatsapp_templates?.length
            ? settingsRes.data.whatsapp_templates
            : loadCrmSettings().whatsappTemplates,
          companyName: settingsRes.data.company_name || "Webgrit",
        };
        setCrmSettings(merged);
        saveLocalCrmSettings(merged);
      }
    }
  }, []);

  const fetchLeads = useCallback(async () => {
    if (!user) {
      setAllLeadsRaw([]);
      setTasks([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data, error: sbError } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });

      if (sbError) throw sbError;
      const rows = data || [];
      setAllLeadsRaw(rows);

      if (rows.length > 0 && !("lead_source" in rows[0])) {
        setSchemaStatus((prev) => ({ ...prev, extendedColumns: false }));
      } else {
        setSchemaStatus((prev) => ({ ...prev, extendedColumns: true }));
      }

      if (rows.length > 0 && !("followup_attempts" in rows[0])) {
        setSchemaStatus((prev) => ({ ...prev, followupColumns: false }));
      } else {
        setSchemaStatus((prev) => ({ ...prev, followupColumns: true }));
      }

      await fetchSecondaryData();
    } catch (err) {
      console.error("Error fetching leads:", err);
      setError(err.message);
      if (err.message?.includes("placeholder")) {
        setError("Supabase not configured. Using empty list.");
      }
    } finally {
      setLoading(false);
    }
  }, [user, fetchSecondaryData]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("crm-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            setAllLeadsRaw((prev) => {
              if (prev.some((l) => l.id === payload.new.id)) return prev;
              return [payload.new, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            setAllLeadsRaw((prev) =>
              prev.map((l) => (l.id === payload.new.id ? payload.new : l))
            );
          } else if (payload.eventType === "DELETE") {
            setAllLeadsRaw((prev) => prev.filter((l) => l.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const leads = allLeadsRaw.filter((l) => !l.is_deleted);
  const trashedLeads = allLeadsRaw.filter((l) => Boolean(l.is_deleted));

  const saveSettings = useCallback(async (nextSettings) => {
    setCrmSettings(nextSettings);
    saveLocalCrmSettings(nextSettings);

    try {
      const { error: sbError } = await supabase.from("crm_settings").upsert([
        {
          id: "default",
          company_name: nextSettings.companyName || "Webgrit",
          services: nextSettings.services,
          sources: nextSettings.sources,
          whatsapp_templates: nextSettings.whatsappTemplates,
        },
      ]);

      if (sbError) {
        if (isMissingTableOrColumn(sbError)) {
          setSchemaStatus((prev) => ({ ...prev, settingsTable: false }));
          return { success: true, localOnly: true };
        }
        return { success: false, error: sbError.message };
      }
      setSchemaStatus((prev) => ({ ...prev, settingsTable: true }));
      return { success: true, localOnly: false };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  const updateMemberRole = useCallback(async (profileId, role) => {
    try {
      const { data, error: sbError } = await supabase
        .from("profiles")
        .update({ role })
        .eq("id", profileId)
        .select();

      if (sbError) throw sbError;
      if (data?.[0]) {
        setProfiles((prev) => prev.map((p) => (p.id === profileId ? data[0] : p)));
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }, []);

  const logActivity = useCallback(
    async (leadId, type, summary, metadata = {}) => {
      if (!leadId) return { success: false };
      try {
        const { data, error: sbError } = await supabase
          .from("lead_activities")
          .insert([
            {
              lead_id: leadId,
              user_id: user?.id || null,
              type,
              summary,
              metadata,
            },
          ])
          .select();

        if (sbError) {
          if (isMissingTableOrColumn(sbError)) {
            setSchemaStatus((prev) => ({ ...prev, activitiesTable: false }));
          }
          return { success: false, error: sbError.message };
        }
        setSchemaStatus((prev) => ({ ...prev, activitiesTable: true }));
        return { success: true, activity: data?.[0] };
      } catch (err) {
        return { success: false, error: err.message };
      }
    },
    [user]
  );

  const fetchLeadActivities = useCallback(async (leadId) => {
    try {
      const { data, error: sbError } = await supabase
        .from("lead_activities")
        .select("*")
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false });

      if (sbError) {
        if (isMissingTableOrColumn(sbError)) {
          setSchemaStatus((prev) => ({ ...prev, activitiesTable: false }));
          return { success: false, missingTable: true, data: [] };
        }
        throw sbError;
      }
      setSchemaStatus((prev) => ({ ...prev, activitiesTable: true }));
      return { success: true, data: data || [] };
    } catch (err) {
      return { success: false, error: err.message, data: [] };
    }
  }, []);

  const fetchStageChangeActivities = useCallback(async () => {
    try {
      const { data, error: sbError } = await supabase
        .from("lead_activities")
        .select("lead_id, metadata, created_at")
        .eq("type", "stage_change");

      if (sbError) return [];
      return data || [];
    } catch {
      return [];
    }
  }, []);

  const findDuplicateLead = useCallback(
    ({ phone_number, email, excludeId = null }) => {
      const normPhone = normalizePhone(phone_number);
      const normEmail = String(email || "").trim().toLowerCase();
      if (!normPhone && !normEmail) return null;

      return (
        leads.find((l) => {
          if (excludeId && l.id === excludeId) return false;
          const lPhone = normalizePhone(l.phone_number);
          const phoneMatch = normPhone && lPhone && normPhone === lPhone;
          const emailMatch = normEmail && l.email && l.email.toLowerCase() === normEmail;
          return phoneMatch || emailMatch;
        }) || null
      );
    },
    [leads]
  );

  const addLead = async (leadData) => {
    try {
      const cleanPayload = {
        ...leadData,
        follow_up_date: leadData.follow_up_date || null,
        expected_close_date: leadData.expected_close_date || null,
        renewal_date: leadData.renewal_date || null,
        phone_normalized: normalizePhone(leadData.phone_number) || null,
      };

      let { data, error: sbError } = await supabase
        .from("leads")
        .insert([cleanPayload])
        .select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        setSchemaStatus((prev) => ({ ...prev, extendedColumns: false }));
        const fallbackPayload = extractCoreFields(cleanPayload);
        const retry = await supabase.from("leads").insert([fallbackPayload]).select();
        data = retry.data;
        sbError = retry.error;
      }

      if (sbError) throw sbError;
      if (data?.[0]) {
        setAllLeadsRaw((prev) => [data[0], ...prev.filter((l) => l.id !== data[0].id)]);
        await logActivity(data[0].id, "system", `Lead created in stage "${data[0].pipeline_stage}"`);
      }
      return { success: true, lead: data?.[0] };
    } catch (err) {
      console.error("Error adding lead:", err);
      return { success: false, error: err.message };
    }
  };

  const addLeadsBulk = async (leadsArray) => {
    try {
      const prepared = leadsArray.map((item) => ({
        ...item,
        follow_up_date: item.follow_up_date || null,
        phone_normalized: normalizePhone(item.phone_number) || null,
      }));

      let { data, error: sbError } = await supabase.from("leads").insert(prepared).select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        setSchemaStatus((prev) => ({ ...prev, extendedColumns: false }));
        const fallback = prepared.map(extractCoreFields);
        const retry = await supabase.from("leads").insert(fallback).select();
        data = retry.data;
        sbError = retry.error;
      }

      if (sbError) throw sbError;
      if (data?.length) {
        setAllLeadsRaw((prev) => [...data, ...prev]);
      }
      return { success: true, count: data?.length || 0 };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const updateLead = async (id, updates) => {
    try {
      const existing = allLeadsRaw.find((l) => l.id === id);
      const nextUpdates = { ...updates };

      if ("follow_up_date" in nextUpdates && !nextUpdates.follow_up_date) {
        nextUpdates.follow_up_date = null;
      }
      if ("expected_close_date" in nextUpdates && !nextUpdates.expected_close_date) {
        nextUpdates.expected_close_date = null;
      }
      if ("renewal_date" in nextUpdates && !nextUpdates.renewal_date) {
        nextUpdates.renewal_date = null;
      }
      if ("phone_number" in nextUpdates) {
        nextUpdates.phone_normalized = normalizePhone(nextUpdates.phone_number) || null;
      }
      if (
        nextUpdates.pipeline_stage &&
        existing &&
        nextUpdates.pipeline_stage !== existing.pipeline_stage
      ) {
        if (nextUpdates.pipeline_stage === "Won ✅") {
          nextUpdates.won_at = new Date().toISOString();
        } else if (nextUpdates.pipeline_stage === "Lost ❌") {
          nextUpdates.lost_at = new Date().toISOString();
        }
      }

      let { data, error: sbError } = await supabase
        .from("leads")
        .update(nextUpdates)
        .eq("id", id)
        .select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        setSchemaStatus((prev) => ({ ...prev, extendedColumns: false }));
        const fallbackUpdates = extractCoreFields(nextUpdates);
        if (Object.keys(fallbackUpdates).length === 0) {
          return { success: false, error: "Run the database migration to update extended fields." };
        }
        const retry = await supabase
          .from("leads")
          .update(fallbackUpdates)
          .eq("id", id)
          .select();
        data = retry.data;
        sbError = retry.error;
      }

      if (sbError) throw sbError;
      if (data?.[0]) {
        setAllLeadsRaw((prev) => prev.map((l) => (l.id === id ? data[0] : l)));
        if (
          existing &&
          nextUpdates.pipeline_stage &&
          nextUpdates.pipeline_stage !== existing.pipeline_stage
        ) {
          await logActivity(
            id,
            "stage_change",
            `Stage moved from "${existing.pipeline_stage}" to "${nextUpdates.pipeline_stage}"`,
            {
              from: existing.pipeline_stage,
              to: nextUpdates.pipeline_stage,
              lost_reason: nextUpdates.lost_reason || null,
            }
          );
        }
      }
      return { success: true, lead: data?.[0] };
    } catch (err) {
      console.error("Error updating lead:", err);
      return { success: false, error: err.message };
    }
  };

  const bulkUpdateLeads = async (ids, updates) => {
    try {
      let { data, error: sbError } = await supabase
        .from("leads")
        .update(updates)
        .in("id", ids)
        .select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        const fallbackUpdates = extractCoreFields(updates);
        const retry = await supabase.from("leads").update(fallbackUpdates).in("id", ids).select();
        data = retry.data;
        sbError = retry.error;
      }

      if (sbError) throw sbError;
      if (data) {
        const map = new Map(data.map((d) => [d.id, d]));
        setAllLeadsRaw((prev) => prev.map((l) => map.get(l.id) || l));
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const deleteLead = async (id) => updateLead(id, { is_deleted: true });
  const restoreLead = async (id) => updateLead(id, { is_deleted: false });

  const hardDeleteLead = async (id) => {
    try {
      const { error: sbError } = await supabase.from("leads").delete().eq("id", id);
      if (sbError) throw sbError;
      setAllLeadsRaw((prev) => prev.filter((l) => l.id !== id));
      return { success: true };
    } catch (err) {
      console.error("Error hard deleting lead:", err);
      return { success: false, error: err.message };
    }
  };

  const addFollowUpTask = async ({ lead_id, title, task_type = "follow_up", due_at }) => {
    try {
      const { data, error: sbError } = await supabase
        .from("follow_up_tasks")
        .insert([
          {
            lead_id,
            assigned_to: user?.id || null,
            title,
            task_type,
            due_at,
          },
        ])
        .select();

      if (sbError) throw sbError;
      if (data?.[0]) {
        setTasks((prev) => [...prev, data[0]].sort((a, b) => new Date(a.due_at) - new Date(b.due_at)));
        await logActivity(lead_id, "system", `Scheduled ${task_type}: "${title}"`);
      }
      return { success: true, task: data?.[0] };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const completeFollowUpTask = async (taskId, outcome = "") => {
    try {
      const target = tasks.find((t) => t.id === taskId);
      const { data, error: sbError } = await supabase
        .from("follow_up_tasks")
        .update({ completed_at: new Date().toISOString(), outcome })
        .eq("id", taskId)
        .select();

      if (sbError) throw sbError;
      if (data?.[0]) {
        setTasks((prev) => prev.map((t) => (t.id === taskId ? data[0] : t)));
        if (target) {
          await logActivity(
            target.lead_id,
            target.task_type === "call" ||
              target.task_type === "whatsapp" ||
              target.task_type === "email" ||
              target.task_type === "meeting"
              ? target.task_type
              : "note",
            `Completed task "${target.title}"${outcome ? ` — ${outcome}` : ""}`
          );
        }
      }
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const deleteFollowUpTask = async (taskId) => {
    try {
      const { error: sbError } = await supabase.from("follow_up_tasks").delete().eq("id", taskId);
      if (sbError) throw sbError;
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.message };
    }
  };

  const recordFollowUpOutcome = useCallback(
    async ({
      leadId,
      outcome,
      channel = "call",
      note = "",
      nextFollowUpDate = null,
      nextStage = null,
      lostReason = null,
    }) => {
      const existing = allLeadsRaw.find((l) => l.id === leadId);
      if (!existing) return { success: false, error: "Lead not found" };

      const nextAttempts = (Number(existing.followup_attempts) || 0) + 1;
      const updates = {
        followup_attempts: nextAttempts,
        last_contacted_at: new Date().toISOString(),
        snooze_count: 0,
      };
      if (nextFollowUpDate !== undefined) {
        updates.follow_up_date = nextFollowUpDate || null;
      }
      if (nextStage && nextStage !== existing.pipeline_stage) {
        updates.pipeline_stage = nextStage;
        if (nextStage === "Won ✅") updates.won_at = new Date().toISOString();
        if (nextStage === "Lost ❌") {
          updates.lost_at = new Date().toISOString();
          if (lostReason) updates.lost_reason = lostReason;
        }
      }

      // Attempt full update; fallback cleanly if 002_followup_engine.sql hasn't been run
      let { data, error: sbError } = await supabase
        .from("leads")
        .update(updates)
        .eq("id", leadId)
        .select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        setSchemaStatus((prev) => ({ ...prev, followupColumns: false }));
        const coreUpdates = extractCoreFields(updates);
        if (Object.keys(coreUpdates).length > 0) {
          const retry = await supabase
            .from("leads")
            .update(coreUpdates)
            .eq("id", leadId)
            .select();
          data = retry.data;
          sbError = retry.error;
        } else {
          sbError = null;
        }
      }

      if (sbError) {
        return { success: false, error: sbError.message };
      }

      setAllLeadsRaw((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? {
                ...(data?.[0] || l),
                followup_attempts: nextAttempts,
                last_contacted_at: updates.last_contacted_at,
                snooze_count: 0,
              }
            : l
        )
      );

      setSessionCompletedToday((c) => c + 1);

      const summary = `Touch #${nextAttempts} (${outcome})${note ? ` — ${note}` : ""}${
        nextFollowUpDate ? ` · Next: ${nextFollowUpDate}` : ""
      }`;
      await logActivity(leadId, channel, summary, {
        outcome,
        attempt_number: nextAttempts,
        next_follow_up_date: nextFollowUpDate,
      });

      return { success: true };
    },
    [allLeadsRaw, logActivity]
  );

  const rescheduleFollowUp = useCallback(
    async (leadId, newDate) => {
      const existing = allLeadsRaw.find((l) => l.id === leadId);
      if (!existing) return { success: false, error: "Lead not found" };

      const nextSnooze = (Number(existing.snooze_count) || 0) + 1;
      const updates = {
        follow_up_date: newDate,
        snooze_count: nextSnooze,
      };

      let { data, error: sbError } = await supabase
        .from("leads")
        .update(updates)
        .eq("id", leadId)
        .select();

      if (sbError && isMissingTableOrColumn(sbError)) {
        setSchemaStatus((prev) => ({ ...prev, followupColumns: false }));
        const retry = await supabase
          .from("leads")
          .update({ follow_up_date: newDate })
          .eq("id", leadId)
          .select();
        data = retry.data;
        sbError = retry.error;
      }

      if (sbError) return { success: false, error: sbError.message };

      setAllLeadsRaw((prev) =>
        prev.map((l) =>
          l.id === leadId
            ? { ...(data?.[0] || l), follow_up_date: newDate, snooze_count: nextSnooze }
            : l
        )
      );

      await logActivity(leadId, "system", `Rescheduled follow-up to ${newDate} (snooze #${nextSnooze})`);
      return { success: true };
    },
    [allLeadsRaw, logActivity]
  );

  const completedTodayCount =
    sessionCompletedToday +
    tasks.filter((t) => {
      if (!t.completed_at) return false;
      const todayStr = new Date().toISOString().split("T")[0];
      return t.completed_at.startsWith(todayStr);
    }).length;

  return (
    <LeadContext.Provider
      value={{
        leads,
        trashedLeads,
        tasks,
        profiles,
        crmSettings,
        loading,
        error,
        schemaStatus,
        fetchLeads,
        saveSettings,
        updateMemberRole,
        addLead,
        addLeadsBulk,
        updateLead,
        bulkUpdateLeads,
        deleteLead,
        restoreLead,
        hardDeleteLead,
        findDuplicateLead,
        logActivity,
        fetchLeadActivities,
        fetchStageChangeActivities,
        addFollowUpTask,
        completeFollowUpTask,
        deleteFollowUpTask,
        recordFollowUpOutcome,
        rescheduleFollowUp,
        completedTodayCount,
      }}
    >
      {children}
    </LeadContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useLeads = () => useContext(LeadContext);
