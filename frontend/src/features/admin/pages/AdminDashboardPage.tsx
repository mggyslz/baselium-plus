import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { api } from "../../../shared/api/client";
import { useAuth } from "../../auth/auth.context";
import { useNavigate } from "react-router-dom";
import { ElderDetail, ElderProfileCardsView } from "../../elder-profiles/components/ElderProfileViews";
import type { AdminAccount, AdminAuditLog, AdminElder, AdminOverview } from "../../../shared/types/models";
import { PaginationBar } from "../../../shared/components/PaginationBar";
import { paginateItems } from "../../../shared/utils/pagination";
import {
  formatActivitySummary,
  formatAuditActionWords,
  formatAuditTargetWords,
  formatCheckinFrequencyWords,
  formatCountInWords,
  formatFriendlyDateTime,
  formatMoodSummary,
} from "../../../shared/utils/humanize";
import {
  LayoutDashboard,
  Users,
  HeartPulse,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Search,
  UserPlus,
  Download,
  KeyRound,
  Activity,
  LayoutGrid,
  ListFilter,
  Stethoscope,
  UserCheck,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  Mail,
} from "lucide-react";

function useIsMobile(maxWidth = 600) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia(`(max-width: ${maxWidth}px)`).matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(`(max-width: ${maxWidth}px)`);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [maxWidth]);

  return isMobile;
}

export default function AdminDashboard() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("overview");
  const [overview, setOverview] = useState<AdminOverview>({});
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [elders, setElders] = useState<AdminElder[]>([]);
  const [auditQuery, setAuditQuery] = useState("");
  const [auditPage, setAuditPage] = useState(1);
  const [elderQuery, setElderQuery] = useState("");
  const [eldersPage, setEldersPage] = useState(1);
  const [accountQuery, setAccountQuery] = useState("");
  const [accountsPage, setAccountsPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState<"all" | "elder" | "caregiver" | "family" | "admin">("all");
  const [caregiverQuery, setCaregiverQuery] = useState("");
  const [caregiversPage, setCaregiversPage] = useState(1);
  const [caregiverFilter, setCaregiverFilter] = useState<"all" | "active" | "alerts" | "unassigned">("all");
  const [elderViewMode, setElderViewMode] = useState<"table" | "cards">("table");
  const [form, setForm] = useState<{ elder_user_id: number | ""; caregiver_id: number | "" }>({
    elder_user_id: "",
    caregiver_id: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<number | null>(null);

  const [resetModal, setResetModal] = useState<{ isOpen: boolean; accountId: number; email: string }>({
    isOpen: false,
    accountId: 0,
    email: "",
  });
  const [newPassword, setNewPassword] = useState("");
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [topbarQuery, setTopbarQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile(600);

  useEffect(() => {
    if (!mobileOpen && !resetModal.isOpen && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (resetModal.isOpen) {
          setResetModal({ isOpen: false, accountId: 0, email: "" });
        } else if (searchOpen) {
          setSearchOpen(false);
        } else if (mobileOpen) {
          setMobileOpen(false);
        }
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (searchOpen && searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [mobileOpen, resetModal.isOpen, searchOpen]);

  async function handleToggleActive(accountId: number) {
    try {
      setActionLoadingId(accountId);
      setError("");
      setMessage("");
      const res = await api.adminToggleActive(session.token, accountId);
      const target = accounts.find((a) => a.account_id === accountId);
      setAccounts((prev) =>
        prev.map((a) => (a.account_id === accountId ? { ...a, active: res.is_active } : a))
      );
      setMessage(
        `${target?.email || "Account"} is now ${res.is_active ? "Active" : "Deactivated"}.`
      );
    } catch (err: any) {
      setError(err.message || "Failed to toggle account active status.");
    } finally {
      setActionLoadingId(null);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    try {
      setIsSubmittingReset(true);
      setError("");
      await api.adminResetPassword(session.token, resetModal.accountId, newPassword);
      setMessage(`Password successfully reset for ${resetModal.email}.`);
      setResetModal({ isOpen: false, accountId: 0, email: "" });
      setNewPassword("");
    } catch (err: any) {
      setError(err.message || "Failed to reset password.");
    } finally {
      setIsSubmittingReset(false);
    }
  }

  function exportAuditCSV() {
    const rows = [
      ["Log ID", "Date & Time", "Account Email", "Action", "Target Type", "Target ID"],
      ...filteredAuditLogs.map((log) => [
        log.log_id,
        new Date(log.created_at).toISOString(),
        log.account_email || "System",
        log.action,
        log.target_type || "",
        log.target_id ?? "",
      ]),
    ];
    const csvContent =
      "data:text/csv;charset=utf-8," +
      rows
        .map((e) => e.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(","))
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `baselium-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  async function load() {
    try {
      setIsLoading(true);
      setError("");
      const [o, a, logs, elderRows] = await Promise.all([
        api.adminOverview(session.token),
        api.adminAccounts(session.token),
        api.adminAuditLogs(session.token),
        api.adminElders(session.token),
      ]);
      setOverview(o || {});
      setAccounts(a || []);
      setAuditLogs(logs || []);
      setElders(elderRows || []);
    } catch (err: any) {
      setError(err.message || "Failed to load admin dataset.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await api.adminAssign(session.token, form);
      setMessage("Caregiver assigned successfully.");
      setForm({ elder_user_id: "", caregiver_id: "" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const trimmedTopbarQuery = topbarQuery.trim().toLowerCase();

  const filteredAuditLogs = useMemo(() => {
    const query = auditQuery.trim().toLowerCase();
    return (auditLogs || []).filter((log) => {
      const text = [log.action, log.account_email, log.target_type, log.target_id].join(" ").toLowerCase();
      return (!query || text.includes(query)) && (!trimmedTopbarQuery || text.includes(trimmedTopbarQuery));
    });
  }, [auditLogs, auditQuery, trimmedTopbarQuery]);

  const filteredElders = useMemo(() => {
    const query = elderQuery.trim().toLowerCase();
    return (elders || []).filter((elder) => {
      const text = [
        elder.full_name,
        elder.user_id,
        ...((elder.caregivers || []).map((caregiver) => caregiver?.full_name || "")),
      ]
        .join(" ")
        .toLowerCase();
      return (!query || text.includes(query)) && (!trimmedTopbarQuery || text.includes(trimmedTopbarQuery));
    });
  }, [elders, elderQuery, trimmedTopbarQuery]);

  const filteredAccounts = useMemo(() => {
    const query = accountQuery.trim().toLowerCase();
    return (accounts || []).filter((a) => {
      const role = (a.Role || (a as any).role || "").toLowerCase();
      const email = (a.email || (a as any).Email || "").toLowerCase();
      const name = (a.full_name || "").toLowerCase();
      const matchesRole = roleFilter === "all" || role === roleFilter;
      const matchesQuery = !query || email.includes(query) || role.includes(query) || name.includes(query);
      const matchesTopbar =
        !trimmedTopbarQuery ||
        email.includes(trimmedTopbarQuery) ||
        role.includes(trimmedTopbarQuery) ||
        name.includes(trimmedTopbarQuery);
      return matchesRole && matchesQuery && matchesTopbar;
    });
  }, [accounts, accountQuery, roleFilter, trimmedTopbarQuery]);

  const overviewInsights = useMemo(() => {
    const totalElders = elders.length;
    const assignedElders = elders.filter((e) => e.caregivers && e.caregivers.length > 0);
    const unassignedElders = elders.filter((e) => !e.caregivers || e.caregivers.length === 0);
    const coveragePct = totalElders > 0 ? Math.round((assignedElders.length / totalElders) * 100) : 0;

    const totalWeeklyCheckins = elders.reduce((sum, e) => sum + (e.checkins_last_7_days || 0), 0);
    const activeSeniorsThisWeek = elders.filter((e) => (e.checkins_last_7_days || 0) > 0).length;
    const participationPct = totalElders > 0 ? Math.round((activeSeniorsThisWeek / totalElders) * 100) : 0;

    const eldersWithMood = elders.filter((e) => e.avg_mood_last_7_days != null);
    const avgCommunityMood =
      eldersWithMood.length > 0
        ? eldersWithMood.reduce((sum, e) => sum + Number(e.avg_mood_last_7_days || 0), 0) / eldersWithMood.length
        : null;

    const eldersWithActivity = elders.filter((e) => e.avg_activity_last_7_days != null);
    const avgCommunityActivity =
      eldersWithActivity.length > 0
        ? eldersWithActivity.reduce((sum, e) => sum + Number(e.avg_activity_last_7_days || 0), 0) /
          eldersWithActivity.length
        : null;

    const weeklyCheckinChart = elders.map((e) => ({
      name: e.full_name.split(" ")[0] || e.full_name,
      fullName: e.full_name,
      checkins: e.checkins_last_7_days || 0,
      openAlerts: e.open_alert_count || 0,
      avgMood: e.avg_mood_last_7_days,
    }));

    const attentionQueue = [...elders]
      .filter((e) => e.open_alert_count > 0)
      .sort((a, b) => b.open_alert_count - a.open_alert_count)
      .slice(0, 5);

    const caseloadMap = new Map<number, { caregiverId: number; name: string; seniorCount: number; openAlerts: number }>();
    elders.forEach((e) => {
      (e.caregivers || []).forEach((c) => {
        const existing = caseloadMap.get(c.caregiver_id) || {
          caregiverId: c.caregiver_id,
          name: c.full_name,
          seniorCount: 0,
          openAlerts: 0,
        };
        existing.seniorCount += 1;
        existing.openAlerts += e.open_alert_count || 0;
        caseloadMap.set(c.caregiver_id, existing);
      });
    });

    const caseloads = Array.from(caseloadMap.values()).sort((a, b) => b.seniorCount - a.seniorCount);
    const maxCaseload = caseloads.reduce((max, item) => Math.max(max, item.seniorCount), 1);

    const activeAccountsCount = accounts.filter((a) => a.active).length;
    const activeCaregiversCount = accounts.filter(
      (a) => (a.Role || (a as any).role || "").toLowerCase() === "caregiver" && a.active
    ).length;

    return {
      totalElders,
      assignedCount: assignedElders.length,
      unassignedElders,
      coveragePct,
      totalWeeklyCheckins,
      activeSeniorsThisWeek,
      participationPct,
      avgCommunityMood,
      avgCommunityActivity,
      weeklyCheckinChart,
      attentionQueue,
      caseloads,
      maxCaseload,
      activeAccountsCount,
      activeCaregiversCount,
      recentLogs: auditLogs.slice(0, 5),
    };
  }, [elders, accounts, auditLogs]);

  const caregiverProfiles = useMemo(() => {
    type CaregiverInsight = {
      key: string;
      caregiverId: number;
      name: string;
      email: string;
      relationship: string;
      active: boolean;
      assignedElders: AdminElder[];
      weeklyCheckins: number;
      openAlerts: number;
      avgMood: number | null;
    };

    const byId = new Map<number, CaregiverInsight>();

    // Index caregivers discovered via elder pairings first (always has full_name)
    elders.forEach((elder) => {
      (elder.caregivers || []).forEach((c) => {
        const existing = byId.get(c.caregiver_id) || {
          key: `cg-${c.caregiver_id}`,
          caregiverId: c.caregiver_id,
          name: c.full_name,
          email: "",
          relationship: "",
          active: true,
          assignedElders: [],
          weeklyCheckins: 0,
          openAlerts: 0,
          avgMood: null,
        };
        if (!existing.assignedElders.some((e) => e.user_id === elder.user_id)) {
          existing.assignedElders.push(elder);
          existing.weeklyCheckins += elder.checkins_last_7_days || 0;
          existing.openAlerts += elder.open_alert_count || 0;
        }
        byId.set(c.caregiver_id, existing);
      });
    });

    // Merge caregiver accounts so unassigned caregivers & emails/relationships are included
    accounts
      .filter((a) => (a.Role || (a as any).role || "").toLowerCase() === "caregiver")
      .forEach((a) => {
        const cid = a.caregiver_id || 0;
        const email = a.email || (a as any).Email || "";
        const existing = cid > 0 ? byId.get(cid) : undefined;
        const derivedName = a.full_name || existing?.name || email.split("@")[0] || "Caregiver";
        if (existing) {
          existing.email = email;
          existing.active = a.active;
          if (a.full_name) existing.name = a.full_name;
          if (a.relationship) existing.relationship = a.relationship;
        } else {
          const fallbackId = cid || a.account_id;
          byId.set(fallbackId, {
            key: `acc-${a.account_id}`,
            caregiverId: cid,
            name: derivedName,
            email,
            relationship: a.relationship || "",
            active: a.active,
            assignedElders: [],
            weeklyCheckins: 0,
            openAlerts: 0,
            avgMood: null,
          });
        }
      });

    return Array.from(byId.values())
      .map((cg) => {
        const withMood = cg.assignedElders.filter((e) => e.avg_mood_last_7_days != null);
        const avgMood =
          withMood.length > 0
            ? withMood.reduce((s, e) => s + Number(e.avg_mood_last_7_days || 0), 0) / withMood.length
            : null;
        return { ...cg, avgMood };
      })
      .sort((a, b) => b.assignedElders.length - a.assignedElders.length || a.name.localeCompare(b.name));
  }, [elders, accounts]);

  const filteredCaregivers = useMemo(() => {
    const q = caregiverQuery.trim().toLowerCase();
    return caregiverProfiles.filter((cg) => {
      if (caregiverFilter === "active" && !cg.active) return false;
      if (caregiverFilter === "alerts" && cg.openAlerts === 0) return false;
      if (caregiverFilter === "unassigned" && cg.assignedElders.length > 0) return false;
      const haystack = [
        cg.name,
        cg.email,
        cg.relationship,
        ...cg.assignedElders.map((e) => e.full_name),
      ]
        .join(" ")
        .toLowerCase();
      return (!q || haystack.includes(q)) && (!trimmedTopbarQuery || haystack.includes(trimmedTopbarQuery));
    });
  }, [caregiverProfiles, caregiverQuery, caregiverFilter, trimmedTopbarQuery]);

  const topbarSearchMatches = useMemo(() => {
    if (!trimmedTopbarQuery) return { elders: [] as AdminElder[], caregivers: [] as typeof caregiverProfiles, accounts: [] as AdminAccount[] };
    return {
      elders: elders
        .filter((e) =>
          [e.full_name, ...(e.caregivers || []).map((c) => c.full_name)].join(" ").toLowerCase().includes(trimmedTopbarQuery)
        )
        .slice(0, 4),
      caregivers: caregiverProfiles
        .filter((c) => [c.name, c.email, c.relationship].join(" ").toLowerCase().includes(trimmedTopbarQuery))
        .slice(0, 4),
      accounts: accounts
        .filter((a) =>
          [a.full_name, a.email || (a as any).Email, a.Role || (a as any).role]
            .join(" ")
            .toLowerCase()
            .includes(trimmedTopbarQuery)
        )
        .slice(0, 4),
    };
  }, [trimmedTopbarQuery, elders, caregiverProfiles, accounts]);

  const paginatedCaregivers = paginateItems(filteredCaregivers, caregiversPage, 6);
  const paginatedAccounts = paginateItems(filteredAccounts, accountsPage, 8);
  const paginatedElders = paginateItems(filteredElders, eldersPage, 8);
  const paginatedAuditLogs = paginateItems(filteredAuditLogs, auditPage, 10);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="app-sidebar-layout">
      {/* Mobile Backdrop */}
      {mobileOpen && <div className="mobile-overlay" onClick={() => setMobileOpen(false)} />}

      {/* Sidebar Navigation */}
      <aside id="admin-sidebar" className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Admin navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-logo-mark" style={{ width: 34, height: 34, borderRadius: 10 }} aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            Baselium+
            <span className="sidebar-brand-badge">Admin</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <nav className="sidebar-nav" role="tablist">
          <div className="sidebar-section-label">Insights</div>
          <button
            role="tab"
            aria-selected={tab === "overview"}
            className={`sidebar-item ${tab === "overview" ? "active" : ""}`}
            onClick={() => {
              setTab("overview");
              setSelectedProfile(null);
              setMobileOpen(false);
            }}
          >
            <LayoutDashboard size={18} />
            <span>System Overview</span>
          </button>

          <button
            role="tab"
            aria-selected={tab === "caregivers"}
            className={`sidebar-item ${tab === "caregivers" ? "active" : ""}`}
            onClick={() => {
              setTab("caregivers");
              setSelectedProfile(null);
              setMobileOpen(false);
            }}
          >
            <Stethoscope size={18} />
            <span>Caregivers & Pairings</span>
          </button>

          <button
            role="tab"
            aria-selected={tab === "elders"}
            className={`sidebar-item ${tab === "elders" ? "active" : ""}`}
            onClick={() => {
              setTab("elders");
              setSelectedProfile(null);
              setMobileOpen(false);
            }}
          >
            <Activity size={18} />
            <span>Seniors Overview</span>
          </button>

          <div className="sidebar-section-label">Administration</div>
          <button
            role="tab"
            aria-selected={tab === "accounts"}
            className={`sidebar-item ${tab === "accounts" ? "active" : ""}`}
            onClick={() => {
              setTab("accounts");
              setSelectedProfile(null);
              setMobileOpen(false);
            }}
          >
            <Users size={18} />
            <span>Accounts & Assign</span>
          </button>

          <button
            role="tab"
            aria-selected={tab === "audit"}
            className={`sidebar-item ${tab === "audit" ? "active" : ""}`}
            onClick={() => {
              setTab("audit");
              setSelectedProfile(null);
              setMobileOpen(false);
            }}
          >
            <ShieldCheck size={18} />
            <span>Activity History</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar" style={{ background: "var(--blush-soft)", color: "var(--blush-text)", borderColor: "var(--blush-border)" }}>
              {(session.full_name || session.email || "A")[0].toUpperCase()}
            </div>
            <div className="user-info">
              <span className="user-name">{session.full_name || session.email}</span>
              <span className="user-role">Administrator</span>
            </div>
          </div>
          <button className="btn-logout" onClick={handleLogout}>
            <LogOut size={16} /> Log Out
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="main-workspace">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              type="button"
              className="mobile-nav-toggle"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle Navigation"
              aria-expanded={mobileOpen}
              aria-controls="admin-sidebar"
            >
              {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
            <div className="workspace-title">
              <h1>
                {selectedProfile
                  ? "Senior Wellness Profile"
                  : tab === "overview"
                  ? "System Overview"
                  : tab === "caregivers"
                  ? "Caregiver Insights & Pairings"
                  : tab === "accounts"
                  ? "Accounts & Caregiver Assignments"
                  : tab === "elders"
                  ? "Seniors Overview & Monitoring"
                  : "Activity History & Audit"}
              </h1>
            </div>
          </div>
          <div className="topbar-search" role="search" ref={searchRef}>
            <div className="input-icon-wrapper">
              <span className="input-icon-prefix">
                <Search size={15} aria-hidden="true" />
              </span>
              <input
                type="search"
                className="input-with-prefix topbar-search-input"
                value={topbarQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setTopbarQuery(e.target.value);
                  setCaregiversPage(1);
                  setAccountsPage(1);
                  setEldersPage(1);
                  setAuditPage(1);
                  setSearchOpen(true);
                }}
                placeholder="Search seniors, caregivers, accounts…"
                aria-label="Search seniors, caregivers, and accounts"
              />
              {topbarQuery && (
                <button
                  type="button"
                  className="topbar-search-clear"
                  onClick={() => {
                    setTopbarQuery("");
                    setCaregiversPage(1);
                    setAccountsPage(1);
                    setEldersPage(1);
                    setAuditPage(1);
                    setSearchOpen(false);
                  }}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            {searchOpen && trimmedTopbarQuery && (
              <div className="topbar-search-dropdown" role="listbox" aria-label="Search results">
                {topbarSearchMatches.elders.length === 0 &&
                topbarSearchMatches.caregivers.length === 0 &&
                topbarSearchMatches.accounts.length === 0 ? (
                  <div className="topbar-search-empty">No matching records found</div>
                ) : (
                  <>
                    {topbarSearchMatches.elders.length > 0 && (
                      <>
                        <div className="topbar-search-section-label">Seniors</div>
                        {topbarSearchMatches.elders.map((elder) => (
                          <button
                            key={`elder-${elder.user_id}`}
                            type="button"
                            role="option"
                            aria-selected={false}
                            className="topbar-search-option"
                            onClick={() => {
                              setSelectedProfile(elder.user_id);
                              setSearchOpen(false);
                            }}
                          >
                            <span>{elder.full_name}</span>
                            <span className="topbar-search-option-meta">
                              {elder.open_alert_count > 0
                                ? formatCountInWords(elder.open_alert_count, "alert")
                                : "Steady"}
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                    {topbarSearchMatches.caregivers.length > 0 && (
                      <>
                        <div className="topbar-search-section-label">Caregivers</div>
                        {topbarSearchMatches.caregivers.map((cg) => (
                          <button
                            key={`cg-${cg.key}`}
                            type="button"
                            role="option"
                            aria-selected={false}
                            className="topbar-search-option"
                            onClick={() => {
                              setSelectedProfile(null);
                              setTab("caregivers");
                              setCaregiverQuery(cg.name);
                              setCaregiversPage(1);
                              setTopbarQuery("");
                              setSearchOpen(false);
                            }}
                          >
                            <span>{cg.name}</span>
                            <span className="topbar-search-option-meta">
                              {formatCountInWords(cg.assignedElders.length, "senior")}
                            </span>
                          </button>
                        ))}
                      </>
                    )}
                    {topbarSearchMatches.accounts.length > 0 && (
                      <>
                        <div className="topbar-search-section-label">Accounts</div>
                        {topbarSearchMatches.accounts.map((acc) => {
                          const accEmail = acc.email || (acc as any).Email || "";
                          return (
                            <button
                              key={`acc-${acc.account_id}`}
                              type="button"
                              role="option"
                              aria-selected={false}
                              className="topbar-search-option"
                              onClick={() => {
                                setSelectedProfile(null);
                                setTab("accounts");
                                setAccountQuery(accEmail || acc.full_name || "");
                                setAccountsPage(1);
                                setTopbarQuery("");
                                setSearchOpen(false);
                              }}
                            >
                              <span>{acc.full_name || accEmail}</span>
                              <span className="topbar-search-option-meta">
                                {acc.Role || (acc as any).role || "Member"}
                              </span>
                            </button>
                          );
                        })}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="secondary btn-compact"
              onClick={load}
              aria-label="Refresh"
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span className="refresh-btn-label">Refresh</span>
            </button>
          </div>
        </header>

        <div className="container" style={{ paddingTop: 22 }}>
          {error && (
            <div className="error-banner">
              <span>{error}</span>
              <button className="secondary" onClick={load}>
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}
          {message && (
            <div className="checkin-success-banner" style={{ marginTop: 0, marginBottom: 16 }}>
              {message}
            </div>
          )}

          {selectedProfile ? (
            <ElderDetail
              key={selectedProfile}
              userId={selectedProfile}
              token={session.token}
              readOnly
              backLabel="Back to dashboard"
              onBack={() => setSelectedProfile(null)}
            />
          ) : isLoading ? (
            <div className="card">
              <LoadingSpinner label="Loading care system overview…" />
            </div>
          ) : (
            <>
              {tab === "overview" && (
                <>
                  {/* Top KPI Summary Cards */}
                  <div className="kpi-grid five-col">
                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--primary)", ["--kpi-soft" as any]: "var(--primary-light)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Senior Accounts</span>
                        <span className="kpi-icon">
                          <HeartPulse size={17} />
                        </span>
                      </div>
                      <strong className="kpi-value">{overview.elder ?? overviewInsights.totalElders}</strong>
                      <div className="kpi-caption">
                        {overviewInsights.assignedCount} of {overviewInsights.totalElders} paired
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "#0f766e", ["--kpi-soft" as any]: "#e6f5f3" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Caregivers</span>
                        <span className="kpi-icon">
                          <Stethoscope size={17} />
                        </span>
                      </div>
                      <strong className="kpi-value">{overview.caregiver ?? 0}</strong>
                      <div className="kpi-caption">
                        {overviewInsights.activeCaregiversCount} active accounts
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "#37433b", ["--kpi-soft" as any]: "#eff1ef" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Family Viewers</span>
                        <span className="kpi-icon">
                          <Users size={17} />
                        </span>
                      </div>
                      <strong className="kpi-value">{overview.family ?? 0}</strong>
                      <div className="kpi-caption">Read-only access</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--ok)", ["--kpi-soft" as any]: "var(--ok-bg)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Care Pairings</span>
                        <span className="kpi-icon">
                          <UserCheck size={17} />
                        </span>
                      </div>
                      <strong className="kpi-value">{overview.assignments ?? 0}</strong>
                      <div className="kpi-caption">
                        {overviewInsights.coveragePct}% senior coverage
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{
                        ["--kpi-accent" as any]: (overview.open_alerts ?? 0) > 0 ? "var(--high)" : "var(--ok)",
                        ["--kpi-soft" as any]: (overview.open_alerts ?? 0) > 0 ? "var(--high-bg)" : "var(--ok-bg)",
                      }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Open Alerts</span>
                        <span className="kpi-icon">
                          {(overview.open_alerts ?? 0) > 0 ? (
                            <AlertTriangle size={17} />
                          ) : (
                            <CheckCircle2 size={17} />
                          )}
                        </span>
                      </div>
                      <strong
                        className="kpi-value"
                        style={{ color: (overview.open_alerts ?? 0) > 0 ? "var(--high)" : "var(--ok)" }}
                      >
                        {overview.open_alerts ?? 0}
                      </strong>
                      <div className="kpi-caption">
                        {overviewInsights.attentionQueue.length > 0
                          ? `Across ${overviewInsights.attentionQueue.length} ${
                              overviewInsights.attentionQueue.length === 1 ? "senior" : "seniors"
                            }`
                          : "All seniors steady"}
                      </div>
                    </div>
                  </div>

                  {/* Middle Insights Grid: Weekly Check-ins Chart + Attention & Coverage */}
                  <div className="insights-grid">
                    <section className="card col-span-7">
                      <div className="spread" style={{ marginBottom: 16, flexWrap: "wrap" }}>
                        <div>
                          <h2 style={{ marginBottom: 4 }}>Weekly Check-in Pulse</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Check-in participation and community wellness over the past 7 days.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => setTab("elders")}
                          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          Full monitoring <ArrowRight size={14} />
                        </button>
                      </div>

                      <div className="overview-summary-strip">
                        <div className="overview-summary-cell">
                          <span className="overview-summary-label">7-Day Check-ins</span>
                          <strong className="overview-summary-val">{overviewInsights.totalWeeklyCheckins}</strong>
                        </div>
                        <div className="overview-summary-cell">
                          <span className="overview-summary-label">Participation</span>
                          <strong className="overview-summary-val">
                            {overviewInsights.activeSeniorsThisWeek}/{overviewInsights.totalElders}{" "}
                            <span className="overview-summary-sub">({overviewInsights.participationPct}%)</span>
                          </strong>
                        </div>
                        <div className="overview-summary-cell">
                          <span className="overview-summary-label">Avg Mood</span>
                          <strong className="overview-summary-val">
                            {formatMoodSummary(overviewInsights.avgCommunityMood)}
                          </strong>
                        </div>
                        <div className="overview-summary-cell">
                          <span className="overview-summary-label">Avg Activity</span>
                          <strong className="overview-summary-val">
                            {formatActivitySummary(overviewInsights.avgCommunityActivity)}
                          </strong>
                        </div>
                      </div>

                      {overviewInsights.weeklyCheckinChart.length > 0 ? (
                        <div style={{ width: "100%", height: isMobile ? 210 : 240, marginTop: 6 }}>
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={overviewInsights.weeklyCheckinChart}
                              margin={isMobile ? { top: 8, right: 6, left: -22, bottom: 4 } : { top: 8, right: 12, left: -16, bottom: 4 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#efede7" vertical={false} />
                              <XAxis
                                dataKey="name"
                                fontSize={isMobile ? 11 : 12}
                                stroke="#5c6860"
                                tickLine={false}
                                interval={isMobile ? "preserveStartEnd" : 0}
                                minTickGap={10}
                              />
                              <YAxis allowDecimals={false} fontSize={12} stroke="#5c6860" tickLine={false} />
                              <Tooltip
                                formatter={(value: any) => [`${value} check-ins`, "Past 7 days"]}
                                labelFormatter={(_label, payload) =>
                                  payload && payload[0]?.payload?.fullName
                                    ? payload[0].payload.fullName
                                    : String(_label)
                                }
                              />
                              <Bar dataKey="checkins" radius={[8, 8, 0, 0]} maxBarSize={42}>
                                {overviewInsights.weeklyCheckinChart.map((entry, idx) => (
                                  <Cell
                                    key={`bar-${idx}`}
                                    fill={entry.openAlerts > 0 ? "#be123c" : "#156b3e"}
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="empty-state">No senior check-in data recorded yet.</div>
                      )}
                      <div className="overview-chart-legend">
                        <span>
                          <i style={{ background: "#156b3e" }} aria-hidden="true" />
                          No open alerts
                        </span>
                        <span>
                          <i style={{ background: "#be123c" }} aria-hidden="true" />
                          Has open alerts
                        </span>
                      </div>
                    </section>

                    <section className="card col-span-5">
                      <div className="spread" style={{ marginBottom: 14, flexWrap: "wrap" }}>
                        <div>
                          <h2 style={{ marginBottom: 4 }}>Care Coverage & Attention</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Pairing coverage and seniors needing follow-up.
                          </p>
                        </div>
                      </div>

                      <div className="overview-coverage-box">
                        <div className="spread" style={{ marginBottom: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>
                            Caregiver Assignment Coverage
                          </span>
                          <strong style={{ fontSize: 14, color: "var(--primary-dark)", fontVariantNumeric: "tabular-nums" }}>
                            {overviewInsights.coveragePct}%
                          </strong>
                        </div>
                        <div className="progress-track" aria-label={`Coverage ${overviewInsights.coveragePct}%`}>
                          <div className="progress-fill" style={{ width: `${overviewInsights.coveragePct}%` }} />
                        </div>
                        <div className="spread" style={{ marginTop: 9, fontSize: 12.5 }}>
                          <span className="muted">
                            {overviewInsights.unassignedElders.length === 0
                              ? "Every enrolled senior has an assigned caregiver."
                              : `${overviewInsights.unassignedElders.length} ${
                                  overviewInsights.unassignedElders.length === 1 ? "senior" : "seniors"
                                } unassigned`}
                          </span>
                          {overviewInsights.unassignedElders.length > 0 && (
                            <button
                              type="button"
                              className="link-btn"
                              style={{ padding: "2px 6px", fontSize: 12.5 }}
                              onClick={() => setTab("accounts")}
                            >
                              Assign now →
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="overview-subhead">
                        <span>Priority Review Queue</span>
                        {overviewInsights.attentionQueue.length > 0 && (
                          <span className="muted" style={{ fontWeight: 600 }}>
                            {overviewInsights.attentionQueue.length}
                          </span>
                        )}
                      </div>
                      {overviewInsights.attentionQueue.length === 0 ? (
                        <div className="empty-state" style={{ padding: "24px 16px" }}>
                          No open alerts right now. All seniors are within their usual routine.
                        </div>
                      ) : (
                        <div className="admin-clean-list">
                          {overviewInsights.attentionQueue.map((elder) => {
                            const initials =
                              elder.full_name
                                .split(" ")
                                .map((p) => p[0])
                                .join("")
                                .substring(0, 2)
                                .toUpperCase() || "S";
                            return (
                              <div className="admin-clean-row" key={elder.user_id}>
                                <div className="admin-row-identity">
                                  <div className="admin-mini-avatar alert" aria-hidden="true">
                                    {initials}
                                  </div>
                                  <div className="admin-row-text">
                                    <strong>{elder.full_name}</strong>
                                    <span>
                                      Last check-in: {formatFriendlyDateTime(elder.last_checkin, "None yet")}
                                    </span>
                                  </div>
                                </div>
                                <div className="admin-row-end">
                                  <span className="severity high" style={{ fontSize: 11.5 }}>
                                    <span className="severity-dot" aria-hidden="true" />
                                    {elder.open_alert_count}{" "}
                                    {elder.open_alert_count === 1 ? "alert" : "alerts"}
                                  </span>
                                  <button
                                    type="button"
                                    className="secondary btn-compact"
                                    onClick={() => setSelectedProfile(elder.user_id)}
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    {/* Bottom Insights Row: Caregiver Workload + Recent Activity */}
                    <section className="card col-span-6">
                      <div className="spread" style={{ marginBottom: 14, flexWrap: "wrap" }}>
                        <div>
                          <h2 style={{ marginBottom: 4 }}>Caregiver Workload</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Assigned seniors and open alerts per caregiver.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => setTab("caregivers")}
                          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          Caregiver insights <ArrowRight size={14} />
                        </button>
                      </div>

                      {overviewInsights.caseloads.length === 0 ? (
                        <div className="empty-state" style={{ padding: "24px 16px" }}>
                          No caregiver assignments configured yet.
                        </div>
                      ) : (
                        <div className="admin-clean-list">
                          {overviewInsights.caseloads.map((cg) => {
                            const ratio = Math.round((cg.seniorCount / overviewInsights.maxCaseload) * 100);
                            const initials =
                              cg.name
                                .split(" ")
                                .map((p) => p[0])
                                .join("")
                                .substring(0, 2)
                                .toUpperCase() || "C";
                            return (
                              <div className="admin-workload-row" key={cg.caregiverId}>
                                <div className="admin-row-identity">
                                  <div className="admin-mini-avatar" aria-hidden="true">
                                    {initials}
                                  </div>
                                  <div className="admin-workload-body">
                                    <div className="spread" style={{ marginBottom: 6 }}>
                                      <strong style={{ fontSize: 14, color: "var(--text)" }}>{cg.name}</strong>
                                      <div className="admin-workload-meta">
                                        <span>
                                          {cg.seniorCount} {cg.seniorCount === 1 ? "senior" : "seniors"}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span style={{ color: cg.openAlerts > 0 ? "var(--high)" : "var(--ok)", fontWeight: 600 }}>
                                          {cg.openAlerts > 0
                                            ? `${cg.openAlerts} ${cg.openAlerts === 1 ? "alert" : "alerts"}`
                                            : "All clear"}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="progress-track">
                                      <div className="progress-fill" style={{ width: `${ratio}%` }} />
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <section className="card col-span-6">
                      <div className="spread" style={{ marginBottom: 14, flexWrap: "wrap" }}>
                        <div>
                          <h2 style={{ marginBottom: 4 }}>Recent Platform Activity</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Latest recorded account, check-in, and care events.
                          </p>
                        </div>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => setTab("audit")}
                          style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          View all <ArrowRight size={14} />
                        </button>
                      </div>

                      {overviewInsights.recentLogs.length === 0 ? (
                        <div className="empty-state" style={{ padding: "24px 16px" }}>
                          No recent platform activity logged yet.
                        </div>
                      ) : (
                        <div className="admin-clean-list">
                          {overviewInsights.recentLogs.map((log) => {
                            const actorInitial = (log.account_email || "S")[0].toUpperCase();
                            return (
                              <div className="admin-clean-row" key={log.log_id}>
                                <div className="admin-row-identity">
                                  <div className="admin-mini-avatar neutral" aria-hidden="true">
                                    {actorInitial}
                                  </div>
                                  <div className="admin-row-text">
                                    <strong>{formatAuditActionWords(log.action)}</strong>
                                    <span>
                                      {log.account_email || "System"} · {formatAuditTargetWords(log.target_type)}
                                    </span>
                                  </div>
                                </div>
                                <time className="admin-row-time" dateTime={log.created_at}>
                                  {formatFriendlyDateTime(log.created_at)}
                                </time>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>
                </>
              )}

              {tab === "caregivers" && (
                <>
                  {/* Caregiver KPI Summary Strip */}
                  <div className="kpi-grid four-col" style={{ marginBottom: 20 }}>
                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--primary)", ["--kpi-soft" as any]: "var(--primary-light)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Caregivers</span>
                        <span className="kpi-icon">
                          <Stethoscope size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">{caregiverProfiles.length}</strong>
                      <div className="kpi-caption">
                        {caregiverProfiles.filter((c) => c.active).length} active accounts
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "#0f766e", ["--kpi-soft" as any]: "#e6f5f3" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Active Pairings</span>
                        <span className="kpi-icon">
                          <UserCheck size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">
                        {caregiverProfiles.reduce((s, c) => s + c.assignedElders.length, 0)}
                      </strong>
                      <div className="kpi-caption">
                        {overviewInsights.assignedCount} of {overviewInsights.totalElders} seniors covered
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--ok)", ["--kpi-soft" as any]: "var(--ok-bg)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Avg Caseload</span>
                        <span className="kpi-icon">
                          <Users size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">
                        {caregiverProfiles.length > 0
                          ? (
                              caregiverProfiles.reduce((s, c) => s + c.assignedElders.length, 0) /
                              Math.max(caregiverProfiles.filter((c) => c.active).length, 1)
                            ).toFixed(1)
                          : "0.0"}
                      </strong>
                      <div className="kpi-caption">Seniors per active caregiver</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{
                        ["--kpi-accent" as any]: caregiverProfiles.some((c) => c.openAlerts > 0)
                          ? "var(--high)"
                          : "var(--ok)",
                        ["--kpi-soft" as any]: caregiverProfiles.some((c) => c.openAlerts > 0)
                          ? "var(--high-bg)"
                          : "var(--ok-bg)",
                      }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Caseloads With Alerts</span>
                        <span className="kpi-icon">
                          <AlertTriangle size={18} />
                        </span>
                      </div>
                      <strong
                        className="kpi-value"
                        style={{
                          color: caregiverProfiles.some((c) => c.openAlerts > 0) ? "var(--high)" : "var(--ok)",
                        }}
                      >
                        {caregiverProfiles.filter((c) => c.openAlerts > 0).length}
                      </strong>
                      <div className="kpi-caption">Caregivers with open reviews</div>
                    </div>
                  </div>

                  {/* Filter & Search Toolbar */}
                  <div className="card" style={{ padding: "18px 22px", marginBottom: 20 }}>
                    <div className="spread" style={{ flexWrap: "wrap", gap: 12 }}>
                      <div className="caregiver-search-box">
                        <div className="input-icon-wrapper">
                          <span className="input-icon-prefix">
                            <Search size={16} />
                          </span>
                          <input
                            className="input-with-prefix"
                            value={caregiverQuery}
                            onChange={(e) => {
                              setCaregiverQuery(e.target.value);
                              setCaregiversPage(1);
                            }}
                            placeholder="Search by caregiver name, email, or senior handled..."
                            aria-label="Search caregivers or assigned seniors"
                          />
                        </div>
                      </div>

                      <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                        <div className="filter-pills" role="group" aria-label="Filter caregivers">
                          {(
                            [
                              ["all", "All"],
                              ["active", "Active"],
                              ["alerts", "Has Open Alerts"],
                              ["unassigned", "No Seniors Yet"],
                            ] as const
                          ).map(([val, label]) => (
                            <button
                              key={val}
                              type="button"
                              className={`filter-pill ${caregiverFilter === val ? "active" : ""}`}
                              onClick={() => {
                                setCaregiverFilter(val);
                                setCaregiversPage(1);
                              }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <button type="button" onClick={() => setTab("accounts")}>
                          <UserPlus size={15} /> Assign Senior
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Caregiver Cards Grid */}
                  {filteredCaregivers.length === 0 ? (
                    <div className="card">
                      <div className="empty-state">No caregivers match that search or filter.</div>
                    </div>
                  ) : (
                    <>
                      <div className="caregiver-insights-grid">
                        {paginatedCaregivers.pageItems.map((cg) => {
                        const initials = cg.name
                          .split(" ")
                          .map((part) => part[0])
                          .join("")
                          .substring(0, 2)
                          .toUpperCase() || "C";

                        return (
                          <article className="caregiver-insight-card" key={cg.key}>
                            <div className="elder-profile-top">
                              <div className="elder-profile-avatar" aria-hidden="true">
                                {initials}
                              </div>
                              <div className="elder-profile-identity">
                                <h3 className="elder-card-name" title={cg.name}>
                                  {cg.name}
                                </h3>
                                <div className="elder-profile-badge-row">
                                  {cg.active ? (
                                    <span className="status-pill-good">
                                      <CheckCircle2 size={12} aria-hidden="true" />
                                      Active
                                    </span>
                                  ) : (
                                    <span className="severity low">
                                      <span className="severity-dot" aria-hidden="true" />
                                      Inactive
                                    </span>
                                  )}
                                  {cg.relationship && (
                                    <span className="role-badge" style={{ fontSize: 11.5 }}>
                                      {cg.relationship}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="elder-summary-box">
                              <div className="elder-summary-heading">Caregiving Summary</div>
                              <div className="elder-summary-cols three-col">
                                <div className="elder-summary-stat">
                                  <div className="elder-summary-stat-label">
                                    <Users size={13} className="elder-stat-icon-muted" aria-hidden="true" />
                                    <span>Seniors</span>
                                  </div>
                                  <div className="elder-summary-stat-value">
                                    <strong>{cg.assignedElders.length}</strong>
                                    <span className="elder-summary-stat-sub">
                                      {cg.assignedElders.length === 0 ? "(None)" : "(Paired)"}
                                    </span>
                                  </div>
                                </div>

                                <div className="elder-summary-stat">
                                  <div className="elder-summary-stat-label">
                                    <CheckCircle2 size={13} className="elder-stat-icon-ok" aria-hidden="true" />
                                    <span>Check-ins</span>
                                  </div>
                                  <div className="elder-summary-stat-value">
                                    <strong>{cg.weeklyCheckins}</strong>
                                    <span className="elder-summary-stat-sub">(7d)</span>
                                  </div>
                                </div>

                                <div className="elder-summary-stat">
                                  <div className="elder-summary-stat-label">
                                    <Clock size={13} className="elder-stat-icon-muted" aria-hidden="true" />
                                    <span>Open Alerts</span>
                                  </div>
                                  <div className="elder-summary-stat-value">
                                    <strong style={{ color: cg.openAlerts > 0 ? "var(--high)" : "var(--text)" }}>
                                      {cg.openAlerts}
                                    </strong>
                                    <span className="elder-summary-stat-sub">
                                      {cg.openAlerts === 0 ? "(Clear)" : "(Pending)"}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="elder-meta-list">
                              <div className="elder-meta-row">
                                <span className="elder-meta-label">Email</span>
                                <span className="elder-meta-val">{cg.email || "Care team member"}</span>
                              </div>
                              <div className="elder-meta-row">
                                <span className="elder-meta-label">Avg Mood</span>
                                <span className="elder-meta-val">
                                  {cg.avgMood != null ? formatMoodSummary(cg.avgMood) : "Gathering data"}
                                </span>
                              </div>
                            </div>

                            <div className="caregiver-seniors-block">
                              <div className="caregiver-seniors-label">Seniors Under Care</div>
                              {cg.assignedElders.length === 0 ? (
                                <div className="caregiver-seniors-empty">
                                  No seniors assigned yet.
                                </div>
                              ) : (
                                <div className="caregiver-senior-list">
                                  {cg.assignedElders.map((elder) => (
                                    <div className="caregiver-senior-row" key={elder.user_id}>
                                      <div className="caregiver-senior-info">
                                        <strong>{elder.full_name}</strong>
                                        <span>
                                          {formatCheckinFrequencyWords(elder.checkins_last_7_days)} ·{" "}
                                          {formatFriendlyDateTime(elder.last_checkin, "None yet")}
                                        </span>
                                      </div>
                                      <div className="caregiver-senior-actions">
                                        {elder.open_alert_count > 0 ? (
                                          <span className="severity high" style={{ fontSize: 11.5 }}>
                                            <span className="severity-dot" aria-hidden="true" />
                                            {elder.open_alert_count}{" "}
                                            {elder.open_alert_count === 1 ? "alert" : "alerts"}
                                          </span>
                                        ) : (
                                          <span className="status-pill-good" style={{ fontSize: 11.5 }}>
                                            Steady
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          className="secondary btn-compact"
                                          onClick={() => setSelectedProfile(elder.user_id)}
                                        >
                                          Inspect
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="elder-card-footer">
                              {cg.email && (
                                <a
                                  className="elder-call-icon-btn"
                                  href={`mailto:${cg.email}`}
                                  aria-label={`Email ${cg.name}`}
                                  title={`Email ${cg.email}`}
                                >
                                  <Mail size={16} aria-hidden="true" />
                                </a>
                              )}
                              <button
                                type="button"
                                className="elder-primary-cta"
                                onClick={() => {
                                  if (cg.caregiverId > 0) {
                                    setForm((prev) => ({ ...prev, caregiver_id: cg.caregiverId }));
                                  }
                                  setTab("accounts");
                                }}
                              >
                                <UserPlus size={15} aria-hidden="true" />
                                Assign Senior
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                    <PaginationBar
                      page={paginatedCaregivers.page}
                      totalPages={paginatedCaregivers.totalPages}
                      totalItems={paginatedCaregivers.totalItems}
                      startItem={paginatedCaregivers.startItem}
                      endItem={paginatedCaregivers.endItem}
                      onPageChange={setCaregiversPage}
                      ariaLabel="Caregivers pagination"
                    />
                  </>
                )}
                </>
              )}

              {tab === "accounts" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                  <div className="card" style={{ marginBottom: 0 }}>
                    <h2>
                      <UserPlus size={18} style={{ marginRight: 6, verticalAlign: "middle" }} />
                      Assign caregiver to senior
                    </h2>
                    <p className="muted">Connect a senior with a dedicated caregiver.</p>
                    <form onSubmit={assign} className="admin-assign-grid">
                      <div>
                        <label htmlFor="admin-elder-id">Senior</label>
                        <select
                          id="admin-elder-id"
                          required
                          value={form.elder_user_id}
                          onChange={(e) => setForm({ ...form, elder_user_id: Number(e.target.value) })}
                        >
                          <option value="" disabled>
                            Select a senior
                          </option>
                          {elders.map((e) => (
                            <option key={e.user_id} value={e.user_id}>
                              {e.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="admin-caregiver-id">Caregiver</label>
                        <select
                          id="admin-caregiver-id"
                          required
                          value={form.caregiver_id}
                          onChange={(e) => setForm({ ...form, caregiver_id: Number(e.target.value) })}
                        >
                          <option value="" disabled>
                            Select a caregiver
                          </option>
                          {accounts
                            .filter((a) => a.Role === "caregiver" || (a as any).role === "caregiver")
                            .map((a) => {
                              const email = a.email || (a as any).Email || "";
                              const display = a.full_name ? `${a.full_name} (${email})` : email;
                              return (
                                <option key={a.account_id} value={a.caregiver_id || a.account_id}>
                                  {display}
                                </option>
                              );
                            })}
                        </select>
                      </div>
                      <div>
                        <button
                          type="submit"
                          style={{ width: "100%" }}
                          disabled={!form.elder_user_id || !form.caregiver_id}
                        >
                          Save assignment
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="card" style={{ marginBottom: 0 }}>
                    <div className="spread" style={{ marginBottom: 14, flexWrap: "wrap", gap: 12 }}>
                      <div>
                        <h2 style={{ marginBottom: 4 }}>Platform accounts</h2>
                        <p className="muted" style={{ margin: 0 }}>
                          Registered user accounts across all roles ({filteredAccounts.length} shown).
                        </p>
                      </div>
                      <div className="filter-pills" role="group" aria-label="Filter accounts by role">
                        {(
                          [
                            ["all", "All"],
                            ["elder", "Seniors"],
                            ["caregiver", "Caregivers"],
                            ["family", "Family"],
                            ["admin", "Admin"],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={val}
                            type="button"
                            className={`filter-pill ${roleFilter === val ? "active" : ""}`}
                            onClick={() => {
                              setRoleFilter(val);
                              setAccountsPage(1);
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ marginBottom: 14 }}>
                      <div className="input-icon-wrapper">
                        <span className="input-icon-prefix">
                          <Search size={16} />
                        </span>
                        <input
                          className="input-with-prefix"
                          value={accountQuery}
                          onChange={(e) => {
                            setAccountQuery(e.target.value);
                            setAccountsPage(1);
                          }}
                          placeholder="Search accounts by name or email..."
                          aria-label="Search accounts by name or email"
                        />
                      </div>
                    </div>

                    <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Platform accounts">
                      <table>
                        <thead>
                          <tr>
                            <th>Account</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th style={{ textAlign: "right" }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedAccounts.pageItems.map((a) => {
                            const accountEmail = a.email || (a as any).Email || "No email";
                            return (
                              <tr key={a.account_id}>
                                <td data-label="Account">
                                  {a.full_name ? (
                                    <div>
                                      <strong style={{ color: "var(--text)" }}>{a.full_name}</strong>
                                      <div className="muted" style={{ fontSize: 12.5 }}>{accountEmail}</div>
                                    </div>
                                  ) : (
                                    <strong style={{ color: "var(--text)" }}>{accountEmail}</strong>
                                  )}
                                </td>
                                <td data-label="Role">
                                  <span className="role-badge">{a.Role || (a as any).role || "Member"}</span>
                                </td>
                                <td data-label="Status">
                                  {a.active ? (
                                    <span className="status-pill-good">Active</span>
                                  ) : (
                                    <span className="muted">Inactive</span>
                                  )}
                                </td>
                                <td className="table-actions-cell" style={{ textAlign: "right" }}>
                                  <div className="row" style={{ justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
                                    <button
                                      type="button"
                                      className="secondary btn-compact"
                                      disabled={actionLoadingId === a.account_id || a.account_id === session.account_id}
                                      onClick={() => handleToggleActive(a.account_id)}
                                      title={a.account_id === session.account_id ? "Cannot deactivate own admin account" : ""}
                                    >
                                      {a.active ? "Deactivate" : "Activate"}
                                    </button>
                                    <button
                                      type="button"
                                      className="secondary btn-compact"
                                      onClick={() => {
                                        setResetModal({ isOpen: true, accountId: a.account_id, email: accountEmail });
                                        setNewPassword("");
                                      }}
                                      style={{ whiteSpace: "nowrap" }}
                                    >
                                      <KeyRound size={13} /> Reset Password
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <PaginationBar
                      page={paginatedAccounts.page}
                      totalPages={paginatedAccounts.totalPages}
                      totalItems={paginatedAccounts.totalItems}
                      startItem={paginatedAccounts.startItem}
                      endItem={paginatedAccounts.endItem}
                      onPageChange={setAccountsPage}
                      ariaLabel="Platform accounts pagination"
                    />
                    {filteredAccounts.length === 0 && (
                      <div className="empty-state" style={{ marginTop: 12 }}>
                        No accounts match that search or role filter.
                      </div>
                    )}

                    {resetModal.isOpen && (
                      <div
                        className="modal-overlay"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="reset-pw-title"
                        onClick={(e) => {
                          if (e.target === e.currentTarget) {
                            setResetModal({ isOpen: false, accountId: 0, email: "" });
                          }
                        }}
                      >
                        <div className="modal-card">
                          <h3 id="reset-pw-title" style={{ marginTop: 0, fontSize: 19 }}>Reset Password</h3>
                          <p className="muted" style={{ fontSize: 14 }}>
                            Enter a new password for <strong>{resetModal.email}</strong>.
                          </p>
                          <form onSubmit={handleResetPassword} className="stack" style={{ gap: 14 }}>
                            <div>
                              <label htmlFor="new-admin-pw">New Password (min 8 characters)</label>
                              <input
                                id="new-admin-pw"
                                type="password"
                                required
                                minLength={8}
                                autoFocus
                                placeholder="Create a new password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                              />
                            </div>
                            <div className="row" style={{ justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="secondary"
                                onClick={() => setResetModal({ isOpen: false, accountId: 0, email: "" })}
                              >
                                Cancel
                              </button>
                              <button type="submit" disabled={isSubmittingReset}>
                                {isSubmittingReset ? "Saving…" : "Confirm Password"}
                              </button>
                            </div>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === "elders" && (
                <>
                  <div className="view-toggle-bar">
                    <h2 style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>
                      All Registered Seniors ({elders.length})
                    </h2>
                    <div className="segmented-toggle" role="group" aria-label="Senior view format">
                      <button
                        type="button"
                        className={elderViewMode === "table" ? "active" : ""}
                        onClick={() => setElderViewMode("table")}
                      >
                        <ListFilter size={14} style={{ marginRight: 4 }} /> Monitoring Table
                      </button>
                      <button
                        type="button"
                        className={elderViewMode === "cards" ? "active" : ""}
                        onClick={() => setElderViewMode("cards")}
                      >
                        <LayoutGrid size={14} style={{ marginRight: 4 }} /> Profile Cards
                      </button>
                    </div>
                  </div>

                  {elderViewMode === "cards" ? (
                    <ElderProfileCardsView
                      token={session.token}
                      allowAssignment={false}
                      searchQuery={topbarQuery}
                      onSelectElder={setSelectedProfile}
                    />
                  ) : (
                    <section className="card elder-view-card" aria-labelledby="elder-view-title">
                      <div className="spread audit-heading" style={{ flexWrap: "wrap", gap: 14, marginBottom: 16 }}>
                        <div>
                          <h2 id="elder-view-title" style={{ marginBottom: 4 }}>Senior activity monitoring</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Weekly check-in habits, mood summary, and assigned caregivers ({filteredElders.length} of {elders.length}).
                          </p>
                        </div>
                        <div className="search-input-box">
                          <div className="input-icon-wrapper">
                            <span className="input-icon-prefix">
                              <Search size={15} aria-hidden="true" />
                            </span>
                            <input
                              id="elder-search"
                              className="input-with-prefix"
                              value={elderQuery}
                              onChange={(e) => {
                                setElderQuery(e.target.value);
                                setEldersPage(1);
                              }}
                              placeholder="Filter by senior or caregiver…"
                              aria-label="Search senior or caregiver"
                              style={{ padding: "8px 12px 8px 36px", fontSize: 13.5 }}
                            />
                          </div>
                        </div>
                      </div>
                      <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Senior activity monitoring">
                        <table>
                          <thead>
                            <tr>
                              <th>Senior</th>
                              <th>Last check-in</th>
                              <th>This week</th>
                              <th>Mood & activity</th>
                              <th>Status</th>
                              <th>Caregivers</th>
                              <th style={{ textAlign: "right" }}>Profile</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedElders.pageItems.map((elder) => {
                              const initials =
                                elder.full_name
                                  .split(" ")
                                  .map((p) => p[0])
                                  .join("")
                                  .substring(0, 2)
                                  .toUpperCase() || "S";
                              return (
                                <tr key={elder.user_id}>
                                  <td data-label="Senior">
                                    <div className="table-person-cell">
                                      <span
                                        className={`admin-mini-avatar ${elder.open_alert_count > 0 ? "alert" : ""}`}
                                        aria-hidden="true"
                                      >
                                        {initials}
                                      </span>
                                      <strong>{elder.full_name}</strong>
                                    </div>
                                  </td>
                                  <td data-label="Last check-in" className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>
                                    {formatFriendlyDateTime(elder.last_checkin, "No check-ins yet")}
                                  </td>
                                  <td data-label="This week" style={{ fontVariantNumeric: "tabular-nums" }}>
                                    <strong>{formatCheckinFrequencyWords(elder.checkins_last_7_days)}</strong>
                                    <div className="muted" style={{ fontSize: 12 }}>
                                      {elder.total_checkins === 0
                                        ? "No check-ins overall"
                                        : `${formatCountInWords(elder.total_checkins, "check-in")} overall`}
                                    </div>
                                  </td>
                                  <td data-label="Mood & activity">
                                    {elder.avg_mood_last_7_days != null ? (
                                      <div style={{ fontSize: 13 }}>
                                        <div>
                                          Mood: <strong>{formatMoodSummary(elder.avg_mood_last_7_days)}</strong>
                                        </div>
                                        <div className="muted">
                                          Activity: {formatActivitySummary(elder.avg_activity_last_7_days)}
                                        </div>
                                      </div>
                                    ) : (
                                      <span className="muted">Gathering data</span>
                                    )}
                                  </td>
                                  <td data-label="Status">
                                    {elder.open_alert_count > 0 ? (
                                      <span className="severity high" style={{ fontSize: 12 }}>
                                        <span className="severity-dot" aria-hidden="true" />
                                        {elder.open_alert_count}{" "}
                                        {elder.open_alert_count === 1 ? "alert" : "alerts"}
                                      </span>
                                    ) : (
                                      <span className="status-pill-good">
                                        <CheckCircle2 size={12} aria-hidden="true" />
                                        All clear
                                      </span>
                                    )}
                                  </td>
                                  <td data-label="Caregivers">
                                    {elder.caregivers && elder.caregivers.length > 0 ? (
                                      <div className="partner-list">
                                        {elder.caregivers.map((c) => (
                                          <span className="partner-tag" key={c.caregiver_id}>
                                            {c.full_name}
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <span className="muted">Unassigned</span>
                                    )}
                                  </td>
                                  <td className="table-actions-cell" style={{ textAlign: "right" }}>
                                    <button
                                      type="button"
                                      className="secondary btn-compact"
                                      onClick={() => setSelectedProfile(elder.user_id)}
                                      style={{ whiteSpace: "nowrap" }}
                                    >
                                      <Eye size={13} aria-hidden="true" /> View Profile
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar
                        page={paginatedElders.page}
                        totalPages={paginatedElders.totalPages}
                        totalItems={paginatedElders.totalItems}
                        startItem={paginatedElders.startItem}
                        endItem={paginatedElders.endItem}
                        onPageChange={setEldersPage}
                        ariaLabel="Senior activity monitoring pagination"
                      />
                      {filteredElders.length === 0 && (
                        <div className="empty-state">No seniors match that search query.</div>
                      )}
                    </section>
                  )}
                </>
              )}

              {tab === "audit" && (
                <section className="card audit-log-card" aria-labelledby="audit-log-title">
                  <div className="spread audit-heading" style={{ flexWrap: "wrap" }}>
                    <div>
                      <h2 id="audit-log-title">Activity history explorer</h2>
                      <p className="muted">Plain-language log of actions taken across Baselium+.</p>
                    </div>
                    <button className="secondary btn-compact" onClick={exportAuditCSV} title="Export filtered activity logs as CSV">
                      <Download size={14} aria-hidden="true" /> Export CSV
                    </button>
                  </div>
                  <div style={{ marginTop: 14, marginBottom: 16 }}>
                    <label htmlFor="audit-search">Search actions or accounts</label>
                    <div className="input-icon-wrapper">
                      <span className="input-icon-prefix">
                        <Search size={16} />
                      </span>
                      <input
                        id="audit-search"
                        className="input-with-prefix"
                        value={auditQuery}
                        onChange={(e) => {
                          setAuditQuery(e.target.value);
                          setAuditPage(1);
                        }}
                        placeholder="Search by email or activity (e.g. acknowledged, care note)..."
                      />
                    </div>
                    <p className="muted audit-result-count" style={{ marginTop: 8 }}>
                      Showing {filteredAuditLogs.length} of {auditLogs.length} entries
                    </p>
                  </div>
                  <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Activity history explorer">
                    <table>
                      <thead>
                        <tr>
                          <th>When</th>
                          <th>Account</th>
                          <th>What happened</th>
                          <th>Area</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginatedAuditLogs.pageItems.map((log) => (
                          <tr key={log.log_id}>
                            <td data-label="When" className="muted" style={{ whiteSpace: "nowrap" }}>
                              <time dateTime={log.created_at}>{formatFriendlyDateTime(log.created_at)}</time>
                            </td>
                            <td data-label="Account">
                              <strong>{log.account_email || "System"}</strong>
                            </td>
                            <td data-label="What happened">
                              <span className="audit-action">{formatAuditActionWords(log.action)}</span>
                            </td>
                            <td data-label="Area" className="muted">{formatAuditTargetWords(log.target_type)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar
                    page={paginatedAuditLogs.page}
                    totalPages={paginatedAuditLogs.totalPages}
                    totalItems={paginatedAuditLogs.totalItems}
                    startItem={paginatedAuditLogs.startItem}
                    endItem={paginatedAuditLogs.endItem}
                    onPageChange={setAuditPage}
                    ariaLabel="Activity history pagination"
                  />
                  {filteredAuditLogs.length === 0 && (
                    <div className="empty-state">No activity entries match that search.</div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function LoadingSpinner({ label = "Loading data…" }: { label?: string }) {
  return (
    <div className="loading-container" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
