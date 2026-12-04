import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/auth.context";
import { HeartPulse, LogOut } from "lucide-react";

export function StandardLayout({ children }: { children: ReactNode }) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();

  const userInitial = (session?.full_name || session?.email || "U")[0].toUpperCase();
  const roleDisplay =
    session?.role === "elder"
      ? "Senior"
      : session?.role === "family"
      ? "Family Circle"
      : session?.role;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-logo-mark" aria-hidden="true">
            <HeartPulse size={20} />
          </span>
          <h1>
            Baselium+
            <span className="topbar-brand-badge">{roleDisplay}</span>
          </h1>
        </div>
        <div className="topbar-user-section">
          <div className="user-pill" title={session?.email}>
            <div className="user-pill-avatar" aria-hidden="true">{userInitial}</div>
            <span className="user-pill-name">{session?.full_name || session?.email}</span>
          </div>
          <button
            type="button"
            className="secondary topbar-logout-btn"
            onClick={() => {
              logout();
              navigate("/login");
            }}
            aria-label="Log out"
          >
            <LogOut size={16} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </header>
      <main style={{ flex: 1 }}>{children}</main>
    </div>
  );
}
