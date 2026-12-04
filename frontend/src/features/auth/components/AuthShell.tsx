import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { HeartPulse, ShieldCheck } from "lucide-react";

interface AuthFeature {
  icon: LucideIcon;
  title: string;
  desc: string;
}

interface AuthShellProps {
  mode: "login" | "signup";
  headline: string;
  description: string;
  panelTitle: string;
  panelSubtitle: string;
  features: AuthFeature[];
  children: ReactNode;
}

export function AuthShell({
  mode,
  headline,
  description,
  panelTitle,
  panelSubtitle,
  features,
  children,
}: AuthShellProps) {
  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-welcome-panel" aria-label="Baselium+ overview">
          <div>
            <div className="auth-panel-brand">
              <span className="auth-panel-logo" aria-hidden="true">
                <HeartPulse size={20} />
              </span>
              <strong style={{ fontSize: 19, letterSpacing: "-0.02em" }}>Baselium+</strong>
              <span className="auth-panel-tag">Care Portal</span>
            </div>

            <h2>{panelTitle}</h2>
            <p>{panelSubtitle}</p>

            <div className="auth-feature-list">
              {features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div className="auth-feature-item" key={feat.title}>
                    <span className="auth-feature-icon" aria-hidden="true">
                      <Icon size={16} />
                    </span>
                    <div>
                      <div className="auth-feature-title">{feat.title}</div>
                      <div className="auth-feature-desc">{feat.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="auth-panel-footnote">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Private by design · Built for seniors, caregivers & families</span>
          </div>
        </aside>

        <div className="auth-card">
          <div className="auth-mobile-brand">
            <span className="brand-logo-mark" style={{ width: 34, height: 34, borderRadius: 10 }} aria-hidden="true">
              <HeartPulse size={18} />
            </span>
            <strong style={{ fontSize: 18, color: "var(--text)", letterSpacing: "-0.02em" }}>Baselium+</strong>
            <span className="topbar-brand-badge">Care Portal</span>
          </div>

          <nav className="auth-mode-tabs" aria-label="Account access mode">
            <Link
              to="/login"
              className={`auth-mode-tab ${mode === "login" ? "active" : ""}`}
              aria-current={mode === "login" ? "page" : undefined}
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className={`auth-mode-tab ${mode === "signup" ? "active" : ""}`}
              aria-current={mode === "signup" ? "page" : undefined}
            >
              Create account
            </Link>
          </nav>

          <div className="auth-brand">
            <h1>{headline}</h1>
            <p>{description}</p>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
