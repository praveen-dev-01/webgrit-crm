import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Kanban,
  CalendarClock,
  Plus,
  BarChart,
  LogOut,
  Calendar,
  Moon,
  Sun,
  Briefcase,
  Settings,
  Trash2,
  Search,
} from "lucide-react";
import { useLeads } from "../context/LeadContext";
import { useAuth } from "../context/AuthContext";
import { isToday, isBefore, startOfToday, parseISO } from "date-fns";
import { useState, useEffect, useCallback } from "react";
import LeadModal from "../components/LeadModal";
import LeadDetailPanel from "../components/LeadDetailPanel";
import CommandPalette from "../components/CommandPalette";
import { isClosedStage } from "../lib/utils";

const primaryNavItems = [
  { path: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { path: "/leads", label: "All Leads", icon: Users },
  { path: "/pipeline", label: "Pipeline", icon: Kanban },
  { path: "/follow-ups", label: "Follow-ups", icon: CalendarClock },
  { path: "/calendar", label: "Calendar", icon: Calendar },
  { path: "/clients", label: "Clients", icon: Briefcase },
  { path: "/analytics", label: "Analytics", icon: BarChart },
];

const secondaryNavItems = [
  { path: "/trash", label: "Trash", icon: Trash2 },
  { path: "/settings", label: "Settings", icon: Settings },
];

export default function MainLayout() {
  const { leads, trashedLeads } = useLeads();
  const { signOut, profile, user } = useAuth();
  const location = useLocation();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [paletteLeadId, setPaletteLeadId] = useState(null);
  const [isDark, setIsDark] = useState(() => localStorage.getItem("theme") === "dark");

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDark]);

  // Calculate active follow-ups due today or overdue (exclude Won/Lost)
  const today = startOfToday();
  const actionableCount = leads.filter((l) => {
    if (!l.follow_up_date || isClosedStage(l.pipeline_stage)) return false;
    const d = parseISO(l.follow_up_date);
    return isToday(d) || isBefore(d, today);
  }).length;

  const handlePaletteSelect = useCallback((leadIdOrCmd) => {
    if (leadIdOrCmd === "__OPEN_PALETTE__") {
      setIsPaletteOpen(true);
    } else {
      setPaletteLeadId(leadIdOrCmd);
    }
  }, []);

  const mobileNavItems = primaryNavItems.slice(0, 5);

  return (
    <div className="flex h-screen bg-[#f8fafc] dark:bg-[#0a1628] text-gray-900 dark:text-gray-100 overflow-hidden transition-colors duration-300">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 border-r border-gray-200 dark:border-white/10 bg-white dark:bg-slate-900/90 backdrop-blur-md transition-colors duration-300">
        <div className="p-6 border-b border-gray-100 dark:border-white/10">
          <h1 className="text-2xl font-bold flex items-center gap-2 tracking-tight text-[#026cfe] dark:text-blue-400">
            <span className="bg-[#026cfe] text-white rounded px-2 py-0.5 text-xl">CRM</span> Webgrit
          </h1>
          <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 truncate">
            {profile?.full_name || user?.email || "Agency Pipeline"}
          </p>
        </div>

        <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto custom-scrollbar">
          {primaryNavItems.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all font-medium ${
                  isActive
                    ? "bg-[#026cfe]/10 text-[#026cfe] dark:bg-blue-500/20 dark:text-blue-400"
                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5"
                }`}
              >
                <Icon size={19} />
                <span>{item.label}</span>
                {item.path === "/follow-ups" && actionableCount > 0 && (
                  <span className="ml-auto bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-bold px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-500/30">
                    {actionableCount}
                  </span>
                )}
              </NavLink>
            );
          })}

          <div className="pt-3 mt-3 border-t border-gray-100 dark:border-white/10 space-y-1.5">
            {secondaryNavItems.map((item) => {
              const isActive = location.pathname === item.path;
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all font-medium ${
                    isActive
                      ? "bg-[#026cfe]/10 text-[#026cfe] dark:bg-blue-500/20 dark:text-blue-400"
                      : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-white/5"
                  }`}
                >
                  <Icon size={19} />
                  <span>{item.label}</span>
                  {item.path === "/trash" && trashedLeads.length > 0 && (
                    <span className="ml-auto text-xs font-bold text-gray-400 dark:text-gray-500">
                      {trashedLeads.length}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>

        <div className="p-4 border-t border-gray-100 dark:border-white/10 flex flex-col gap-2">
          <button
            onClick={() => setIsDark(!isDark)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-gray-500 dark:text-gray-400 hover:text-[#026cfe] hover:bg-blue-50 dark:hover:bg-white/5 rounded-xl transition-all font-medium"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
            <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
          </button>

          <button
            onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-gray-500 dark:text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-all font-medium"
          >
            <LogOut size={18} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[#f8fafc] dark:bg-[#0a1628] transition-colors duration-300">
        {/* Top Header */}
        <header className="h-16 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 border-b border-gray-200 dark:border-white/10 bg-white dark:bg-slate-900/90 shadow-sm shrink-0">
          <div className="md:hidden">
            <h1 className="text-lg font-bold text-[#026cfe] dark:text-blue-400">CRM Webgrit</h1>
          </div>

          <button
            onClick={() => setIsPaletteOpen(true)}
            className="hidden sm:flex items-center gap-3 w-full max-w-sm bg-gray-50 dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2 text-sm text-gray-400 transition-colors"
          >
            <Search size={16} />
            <span className="flex-1 text-left">Quick search leads or pages...</span>
            <kbd className="text-[11px] font-mono bg-white dark:bg-slate-800 border border-gray-200 dark:border-white/10 px-1.5 py-0.5 rounded text-gray-500 dark:text-gray-400">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              onClick={() => setIsPaletteOpen(true)}
              className="sm:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg"
              aria-label="Search"
            >
              <Search size={20} />
            </button>
            <button
              onClick={() => setIsDark(!isDark)}
              className="md:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <NavLink
              to="/settings"
              className="md:hidden p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/10 rounded-lg"
              aria-label="Settings"
            >
              <Settings size={20} />
            </NavLink>
            <button
              onClick={() => signOut()}
              className="md:hidden p-2 text-gray-500 dark:text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-lg transition-colors"
              aria-label="Sign out"
            >
              <LogOut size={20} />
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 bg-[#026cfe] hover:bg-[#0256cc] text-white px-4 py-2 rounded-lg font-medium transition-colors shadow-md shadow-[#026cfe]/20 border border-[#026cfe]/20"
            >
              <Plus size={18} />
              <span className="hidden sm:inline">Add Lead</span>
            </button>
          </div>
        </header>

        {/* Page Content (extra bottom padding on mobile so bottom nav never overlaps) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 scroll-smooth overflow-x-hidden">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-gray-200 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="flex justify-around items-center p-2">
          {mobileNavItems.map((item) => {
            const isActive = location.pathname === item.path;
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`flex flex-col items-center p-2 rounded-lg relative ${
                  isActive ? "text-[#026cfe] dark:text-blue-400" : "text-gray-400"
                }`}
              >
                <Icon size={20} className="mb-1" />
                <span className="text-[10px] font-medium">{item.label}</span>
                {item.path === "/follow-ups" && actionableCount > 0 && (
                  <span className="absolute top-1 right-2 w-2.5 h-2.5 bg-amber-500 border border-white dark:border-slate-900 rounded-full shadow-sm"></span>
                )}
              </NavLink>
            );
          })}
        </div>
      </nav>

      <LeadModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
      <CommandPalette
        isOpen={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onSelectLead={handlePaletteSelect}
      />
      <LeadDetailPanel
        leadId={paletteLeadId}
        isOpen={!!paletteLeadId}
        onClose={() => setPaletteLeadId(null)}
      />
    </div>
  );
}
