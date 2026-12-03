import { useMemo, useState } from "react";
import { useLeads } from "../context/LeadContext";
import { useToast } from "../context/ToastContext";
import {
  pipelineStages,
  stageColors,
  formatCurrency,
  calculateLeadScore,
  isClosedStage,
  cn,
} from "../lib/utils";
import LeadDetailPanel from "../components/LeadDetailPanel";
import LostReasonModal from "../components/LostReasonModal";
import {
  DndContext,
  useDraggable,
  useDroppable,
  closestCorners,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { Flame, Calendar, Search } from "lucide-react";
import { isBefore, isToday, parseISO, startOfToday } from "date-fns";

function LeadCard({ lead, onClick }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
    data: { lead },
  });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: isDragging ? 999 : 1,
      }
    : undefined;

  const colorClass = stageColors[lead.pipeline_stage] || stageColors["New Lead"];
  const stripColor =
    colorClass.split(" ").find((c) => c.startsWith("bg-"))?.replace("-100", "-500") ||
    "bg-[#026cfe]";

  const score = calculateLeadScore(lead);
  const today = startOfToday();
  const isOverdue =
    lead.follow_up_date &&
    !isClosedStage(lead.pipeline_stage) &&
    isBefore(parseISO(lead.follow_up_date), today);
  const isDueToday =
    lead.follow_up_date &&
    !isClosedStage(lead.pipeline_stage) &&
    isToday(parseISO(lead.follow_up_date));

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onClick(lead.id)}
      className={cn(
        "bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 p-4 rounded-xl border border-gray-200 dark:border-white/10 cursor-grab active:cursor-grabbing transition-all shadow-sm group relative overflow-hidden",
        isDragging && "opacity-60 ring-2 ring-[#026cfe] shadow-xl rotate-1 scale-105"
      )}
    >
      <div
        className={cn(
          "absolute left-0 top-0 bottom-0 w-1 transition-opacity",
          isDragging ? "opacity-100" : "opacity-40 group-hover:opacity-100",
          stripColor
        )}
      />

      <div className="flex items-start justify-between gap-2 pl-2">
        <h3 className="font-bold text-gray-900 dark:text-white mb-0.5 group-hover:text-[#026cfe] transition-colors text-sm truncate">
          {lead.name}
        </h3>
        {score > 60 && (
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-500/15 px-1.5 py-0.5 rounded-full shrink-0">
            <Flame size={10} /> {score}
          </span>
        )}
      </div>

      <div className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-3 pl-2 truncate">
        {lead.service_needed}
        {lead.company_name ? ` · ${lead.company_name}` : ""}
      </div>

      <div className="flex items-center justify-between mt-auto pl-2 bg-gray-50 dark:bg-white/5 -mx-4 -mb-4 p-3 border-t border-gray-100 dark:border-white/10">
        <span className="text-sm font-bold text-gray-700 dark:text-gray-200">
          {formatCurrency(lead.deal_value)}
        </span>
        {lead.follow_up_date && (
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded",
              isOverdue
                ? "text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15"
                : isDueToday
                ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/15"
                : "text-gray-500 dark:text-gray-400"
            )}
          >
            <Calendar size={10} />
            {lead.follow_up_date}
          </span>
        )}
      </div>
    </div>
  );
}

function PipelineColumn({ stage, stageLeads, stageValue, onClickLead }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const colorClass = stageColors[stage] || stageColors["New Lead"];

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex-none w-[310px] bg-gray-50/70 dark:bg-slate-900/70 rounded-2xl flex flex-col snap-center border border-gray-200/70 dark:border-white/10 shadow-inner max-h-full transition-colors",
        isOver && "bg-[#026cfe]/5 border-[#026cfe]/40 ring-2 ring-[#026cfe]/20"
      )}
    >
      <div className="p-4 border-b border-gray-200/60 dark:border-white/10 flex items-center justify-between sticky top-0 bg-gray-50/95 dark:bg-slate-900/95 backdrop-blur-sm rounded-t-2xl z-10">
        <div className="flex items-center gap-2.5">
          <div className="font-syne font-bold text-gray-800 dark:text-white tracking-wide text-sm">
            {stage}
          </div>
          <span
            className={cn(
              "text-xs font-bold px-2 py-0.5 rounded-full border bg-white dark:bg-slate-800",
              colorClass.split(" ").filter((c) => !c.startsWith("bg-"))
            )}
          >
            {stageLeads.length}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar min-h-[220px]">
        {stageLeads.map((lead) => (
          <LeadCard key={lead.id} lead={lead} onClick={onClickLead} />
        ))}
        {stageLeads.length === 0 && (
          <div className="h-full min-h-[160px] flex flex-col items-center justify-center p-6 text-center text-gray-400 font-medium border-2 border-dashed border-gray-200 dark:border-white/10 rounded-xl bg-white/50 dark:bg-white/5">
            <p className="text-xs">Drop lead here</p>
          </div>
        )}
      </div>

      <div className="p-3.5 border-t border-gray-200/60 dark:border-white/10 bg-white dark:bg-slate-900 rounded-b-2xl mt-auto sticky bottom-0 text-center">
        <div className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-0.5">
          Total Value
        </div>
        <div className="text-[#026cfe] dark:text-blue-400 font-bold text-base">
          {formatCurrency(stageValue)}
        </div>
      </div>
    </div>
  );
}

export default function Pipeline() {
  const { leads, loading, error, updateLead } = useLeads();
  const toast = useToast();
  const [selectedLeadId, setSelectedLeadId] = useState(null);
  const [search, setSearch] = useState("");
  const [pendingLostLead, setPendingLostLead] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 5 } })
  );

  const visibleLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter(
      (l) =>
        l.name?.toLowerCase().includes(q) ||
        l.company_name?.toLowerCase().includes(q) ||
        l.service_needed?.toLowerCase().includes(q)
    );
  }, [leads, search]);

  if (loading) return <div className="text-[#026cfe] animate-pulse p-4">Loading pipeline...</div>;
  if (error) return <div className="text-red-500 p-4">Error: {error}</div>;

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    if (!over) return;

    const leadId = active.id;
    const newStage = over.id;
    const lead = leads.find((l) => l.id === leadId);
    if (!lead || lead.pipeline_stage === newStage) return;

    if (newStage === "Lost ❌") {
      setPendingLostLead(lead);
      return;
    }

    const res = await updateLead(leadId, { pipeline_stage: newStage });
    if (res.success) {
      toast.success(`Moved "${lead.name}" to ${newStage}`);
    } else {
      toast.error(res.error || "Failed to update stage");
    }
  };

  const handleLostConfirm = async (reason) => {
    if (!pendingLostLead) return;
    const lead = pendingLostLead;
    setPendingLostLead(null);
    const res = await updateLead(lead.id, {
      pipeline_stage: "Lost ❌",
      lost_reason: reason,
    });
    if (res.success) {
      toast.info(`Marked "${lead.name}" as Lost`);
    } else {
      toast.error(res.error || "Failed to update stage");
    }
  };

  return (
    <div className="h-full flex flex-col space-y-5 animate-in slide-in-from-bottom-4 fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 flex-none">
        <div>
          <h1 className="text-3xl font-bold font-syne text-gray-900 dark:text-white tracking-tight">
            Pipeline Board
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mt-1">
            Drag cards across {pipelineStages.length} stages or click any card for full details.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter board..."
            className="w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-white/10 rounded-xl pl-9 pr-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:border-[#026cfe]"
          />
        </div>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
        <div className="flex-1 flex gap-5 overflow-x-auto pb-4 custom-scrollbar snap-x snap-mandatory">
          {pipelineStages.map((stage) => {
            const stageLeads = visibleLeads.filter((l) => l.pipeline_stage === stage);
            const stageValue = stageLeads.reduce((acc, l) => acc + (Number(l.deal_value) || 0), 0);
            return (
              <PipelineColumn
                key={stage}
                stage={stage}
                stageLeads={stageLeads}
                stageValue={stageValue}
                onClickLead={setSelectedLeadId}
              />
            );
          })}
        </div>
      </DndContext>

      <LeadDetailPanel
        leadId={selectedLeadId}
        isOpen={!!selectedLeadId}
        onClose={() => setSelectedLeadId(null)}
      />

      <LostReasonModal
        isOpen={!!pendingLostLead}
        leadName={pendingLostLead?.name || ""}
        onCancel={() => setPendingLostLead(null)}
        onConfirm={handleLostConfirm}
      />
    </div>
  );
}
