import { useEffect, useState } from "react";
import { api } from "../../../shared/api/client";
import { useAuth } from "../../auth/auth.context";
import { formatCountInWords, formatFriendlyDateTime } from "../../../shared/utils/humanize";
import { ShieldCheck, AlertCircle, Clock, CheckCircle2, UserCheck, Lock } from "lucide-react";

export default function FamilyStatus() {
  const { session } = useAuth();
  const [status, setStatus] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.familyStatus(session.token).then(setStatus).catch((err) => setError(err.message));
  }, [session.token]);

  if (error) {
    return (
      <div className="container" style={{ maxWidth: 680 }}>
        <div className="card">
          <div className="error" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="container" style={{ maxWidth: 680 }}>
        <div className="card">
          <div className="loading-container">
            <span className="spinner" />
            <span>Loading your loved one's wellness update…</span>
          </div>
        </div>
      </div>
    );
  }

  const isAllClear = status.open_high_severity_alerts === 0;
  const alertSummaryWords = isAllClear
    ? "All clear, none open"
    : `${formatCountInWords(status.open_high_severity_alerts, "urgent alert")} (care team notified)`;

  return (
    <div className="container">
      <div className="family-single-shell">
        <div className="card">
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 16,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <span className="role-badge" style={{ marginBottom: 6, display: "inline-block" }}>
                Family Care Circle
              </span>
              <h2 className="card-hero-heading" style={{ margin: 0 }}>
                {status.elder_name}
              </h2>
            </div>
            <span className="status-pill-good" style={{ fontSize: 12.5 }}>
              <UserCheck size={14} aria-hidden="true" />
              Care team monitoring active
            </span>
          </div>

          <div className={`peace-card-hero ${isAllClear ? "good" : "attention"}`}>
            <div className="peace-card-hero-icon" aria-hidden="true">
              {isAllClear ? <CheckCircle2 size={24} /> : <AlertCircle size={24} />}
            </div>
            <div>
              <div className="peace-card-hero-title">
                {isAllClear ? "All is calm and steady" : "Care team is reviewing updates"}
              </div>
              <div className="peace-card-hero-desc">
                {isAllClear
                  ? "Daily check-ins look steady and no urgent changes need your attention right now."
                  : "Caregivers have been notified and are checking in to make sure everything is okay."}
              </div>
            </div>
          </div>

          <div className="family-meta-grid">
            <div className="family-meta-box">
              <span className="family-meta-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <Clock size={15} color="var(--primary)" aria-hidden="true" />
                Last check-in
              </span>
              <strong className="family-meta-val">
                {formatFriendlyDateTime(status.last_checkin, "No check-ins logged yet")}
              </strong>
            </div>

            <div className="family-meta-box">
              <span className="family-meta-label" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <ShieldCheck size={15} color="var(--primary)" aria-hidden="true" />
                Open high-priority alerts
              </span>
              <div className="family-meta-val">
                {status.open_high_severity_alerts > 0 ? (
                  <span className="severity high" style={{ fontSize: 12.5 }}>
                    {alertSummaryWords}
                  </span>
                ) : (
                  <span className="status-pill-good" style={{ fontSize: 12.5 }}>
                    {alertSummaryWords}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="family-privacy-strip">
            <div
              style={{
                fontWeight: 700,
                fontSize: 14.5,
                color: "var(--text)",
                display: "flex",
                alignItems: "center",
                gap: 7,
              }}
            >
              <Lock size={15} color="var(--primary)" aria-hidden="true" />
              Respecting independence
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
              You have read-only access to high-priority alerts only. Detailed check-in history stays private with{" "}
              {status.elder_name}'s assigned care team, who reach out right away if anything unusual happens.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
