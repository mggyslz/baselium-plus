import { useEffect, useState } from "react";
import { api } from "../../../shared/api/client";
import { useAuth } from "../../auth/auth.context";
import { formatCountInWords, formatFriendlyDateTime } from "../../../shared/utils/humanize";
import { HeartHandshake, ShieldCheck, AlertCircle, Clock, CheckCircle2, UserCheck, Lock } from "lucide-react";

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
    ? "All clear — none"
    : `${formatCountInWords(status.open_high_severity_alerts, "urgent alert")} — care team notified`;

  return (
    <div className="container">
      <div className="family-desktop-grid">
        {/* Left Column: Main Peace of Mind Card */}
        <div className="card" style={{ padding: "30px 28px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
            <div>
              <span className="role-badge" style={{ marginBottom: 8, display: "inline-block" }}>
                Family Care Circle
              </span>
              <h2 style={{ fontSize: 26, margin: 0, color: "var(--text)" }}>{status.elder_name}</h2>
            </div>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: "50%",
                background: "var(--primary-light)",
                color: "var(--primary)",
                border: "2px solid var(--primary-border)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <HeartHandshake size={26} />
            </div>
          </div>

          <div className={`peace-card-hero ${isAllClear ? "good" : "attention"}`}>
            <div className="peace-card-hero-icon">
              {isAllClear ? <CheckCircle2 size={26} /> : <AlertCircle size={26} />}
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

          {/* Status Metrics List */}
          <div style={{ marginTop: 22 }}>
            <div className="family-meta-row">
              <span className="family-meta-label" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={18} color="var(--primary)" /> Last check-in
              </span>
              <strong className="family-meta-val">
                {formatFriendlyDateTime(status.last_checkin, "No check-ins logged yet")}
              </strong>
            </div>

            <div className="family-meta-row">
              <span className="family-meta-label" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <ShieldCheck size={18} color="var(--primary)" /> Open high-priority alerts
              </span>
              <span className="family-meta-val">
                {status.open_high_severity_alerts > 0 ? (
                  <span className="severity high" style={{ fontSize: 13 }}>
                    {alertSummaryWords}
                  </span>
                ) : (
                  <span className="status-pill-good" style={{ fontSize: 13 }}>
                    {alertSummaryWords}
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Reassurance & Privacy Note */}
        <div>
          <div className="green-summary-card">
            <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85, marginBottom: 10 }}>
              How Baselium+ protects your family
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>
              Simple updates without invading privacy
            </div>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, opacity: 0.9 }}>
              Every day, {status.elder_name} shares how they are feeling. If anything unusual happens, their assigned caregiver reaches out right away.
            </p>
          </div>

          <div className="card">
            <div style={{ fontWeight: 700, fontSize: 16, color: "var(--text)", marginBottom: 8, display: "flex", alignItems: "center", gap: 8 }}>
              <Lock size={18} color="var(--primary)" /> Respecting independence
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>
              You have read-only access. You'll only see high-priority alerts here — detailed check-in history stays with {status.elder_name}'s caregivers to respect their personal independence and clinical privacy.
            </p>
            <div
              style={{
                marginTop: 16,
                paddingTop: 14,
                borderTop: "1px solid var(--border)",
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                color: "var(--primary-dark)",
                fontWeight: 600,
              }}
            >
              <UserCheck size={16} />
              <span>Care team monitoring active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
