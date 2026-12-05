import { useEffect, useRef, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { api } from "../../../shared/api/client";
import { useAuth } from "../../auth/auth.context";
import { useNavigate } from "react-router-dom";
import type { PaginatedEldersResponse } from "../../../shared/types/models";
import { PaginationBar } from "../../../shared/components/PaginationBar";
import { paginateItems } from "../../../shared/utils/pagination";
import {
  formatActivitySummary,
  formatActivityWord,
  formatAnomalyDetails,
  formatCountInWords,
  formatDurationWords,
  formatFriendlyDateTime,
  formatMoodSummary,
  formatMoodWord,
  formatSeverityLabel,
  formatTrendDirection,
} from "../../../shared/utils/humanize";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  UserCheck,
  Bell,
  KeyRound,
  LogOut,
  Menu,
  X,
  HeartPulse,
  Download,
  Sliders,
  ChevronLeft,
  LayoutGrid,
  ListFilter,
  ShieldAlert,
  Phone,
  ClipboardCheck,
  Smile,
  Footprints,
  CalendarHeart,
  Search,
  Users,
  ArrowRight,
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

function SeverityBadge({ severity }: { severity: string }) {
  const s = severity?.toLowerCase() || "low";
  return (
    <span className={`severity ${s}`}>
      <span className="severity-dot" aria-hidden="true" />
      {formatSeverityLabel(s)}
    </span>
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

function HealthNotes({ userId, token, alerts }: { userId: number; token: string; alerts: any[] }) {
  const [notes, setNotes] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const [anomalyId, setAnomalyId] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [notesPage, setNotesPage] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  async function loadNotes() {
    try {
      setError("");
      setIsLoading(true);
      const data = await api.healthNotes(token, userId);
      setNotes(data || []);
    } catch (err: any) {
      setError(err.message || "Failed to load health notes.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadNotes();
  }, [token, userId]);

  async function saveNote(e: React.FormEvent) {
    e.preventDefault();
    const note = draft.trim();
    if (!note) return;
    setIsSaving(true);
    setError("");
    try {
      await api.createHealthNote(token, userId, note, anomalyId ? Number(anomalyId) : undefined);
      setDraft("");
      setAnomalyId("");
      setNotesPage(1);
      await loadNotes();
    } catch (err: any) {
      setError(err.message || "Failed to save note.");
    } finally {
      setIsSaving(false);
    }
  }

  function describeLinkedAlert(linkedId: number) {
    const found = alerts.find((a) => a.anomaly_id === linkedId);
    if (!found) return "Linked to a care alert";
    const info = formatAnomalyDetails(found.anomaly_type);
    return `Related to: ${info.shortLabel} (${formatFriendlyDateTime(found.detected_at)})`;
  }

  const paginatedNotes = paginateItems(notes, notesPage, 5);

  return (
    <div className="card health-notes-card">
      <div className="spread notes-heading">
        <div>
          <h2>Care team health notes</h2>
          <p className="muted">Shared notes and updates among assigned caregivers.</p>
        </div>
        <span className="notes-count">
          {notes.length === 0 ? "No notes yet" : formatCountInWords(notes.length, "note")}
        </span>
      </div>
      <form className="health-note-form" onSubmit={saveNote}>
        <label htmlFor="health-note">Add a caregiver note</label>
        <textarea
          id="health-note"
          rows={3}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Write an observation, phone call update, or reminder for other caregivers…"
        />
        <label htmlFor="health-note-alert" style={{ marginTop: 10 }}>
          Related alert (optional)
        </label>
        <select id="health-note-alert" value={anomalyId} onChange={(e) => setAnomalyId(e.target.value)}>
          <option value="">No linked alert</option>
          {alerts.map((alert) => {
            const details = formatAnomalyDetails(alert.anomaly_type);
            return (
              <option key={alert.anomaly_id} value={alert.anomaly_id}>
                {formatSeverityLabel(alert.severity)} · {details.shortLabel} ({formatFriendlyDateTime(alert.detected_at)})
              </option>
            );
          })}
        </select>
        <div className="note-form-footer">
          <span className="muted" style={{ fontSize: 12 }}>
            {draft.length > 1800 ? `${2000 - draft.length} characters left` : ""}
          </span>
          <button type="submit" disabled={isSaving || !draft.trim()}>
            {isSaving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>
      {error && <div className="error">{error}</div>}
      {isLoading ? (
        <LoadingSpinner label="Loading health notes…" />
      ) : (
        <div className="notes-list" aria-live="polite">
          {notes.length === 0 ? (
            <div className="empty-state">No notes written yet. Share the first care update above.</div>
          ) : (
            paginatedNotes.pageItems.map((note) => (
              <article className="health-note" key={note.note_id}>
                <div className="spread">
                  <strong style={{ color: "var(--text)" }}>{note.caregiver_name}</strong>
                  <time className="muted" dateTime={note.created_at} style={{ fontSize: 13 }}>
                    {formatFriendlyDateTime(note.created_at)}
                  </time>
                </div>
                <p>{note.note_text}</p>
                {note.anomaly_id && (
                  <span className="muted" style={{ fontSize: 12, display: "inline-block", marginTop: 6 }}>
                    {describeLinkedAlert(note.anomaly_id)}
                  </span>
                )}
              </article>
            ))
          )}
        </div>
      )}
      {!isLoading && notes.length > 0 && (
        <PaginationBar
          page={paginatedNotes.page}
          totalPages={paginatedNotes.totalPages}
          totalItems={paginatedNotes.totalItems}
          startItem={paginatedNotes.startItem}
          endItem={paginatedNotes.endItem}
          onPageChange={setNotesPage}
          ariaLabel="Care team health notes pagination"
        />
      )}
    </div>
  );
}

function ActionableAlertCard({
  alert,
  onAck,
  onReview,
  onLogIntervention,
  readOnly = false,
}: {
  alert: any;
  onAck: (id: number) => void;
  onReview: (id: number, status: "reviewed" | "false_positive") => void;
  onLogIntervention?: (anomalyId: number, actionType: string, note: string) => Promise<void>;
  readOnly?: boolean;
}) {
  const isResolved = alert.is_resolved;
  const severityClass = alert.severity?.toLowerCase() || "low";
  const elderNote = alert.notes || alert.context_note;

  const [showIntervention, setShowIntervention] = useState(false);
  const [actionType, setActionType] = useState("Phone Call Check-in");
  const [actionNote, setActionNote] = useState("");
  const [isSavingAction, setIsSavingAction] = useState(false);

  const anomalyDetails = formatAnomalyDetails(alert.anomaly_type);
  const durationWords = formatDurationWords(alert.duration_days);

  async function handleConfirmIntervention(e: React.FormEvent) {
    e.preventDefault();
    if (!onLogIntervention) return;
    setIsSavingAction(true);
    try {
      await onLogIntervention(alert.anomaly_id, actionType, actionNote);
      setShowIntervention(false);
      setActionNote("");
    } finally {
      setIsSavingAction(false);
    }
  }

  return (
    <div className={`alert-card ${severityClass} ${isResolved ? "resolved" : ""}`}>
      <div className="alert-card-header">
        <div>
          <div className="alert-type-title">
            <AlertTriangle size={18} color={severityClass === "high" ? "var(--high)" : "var(--primary)"} />
            <span>{anomalyDetails.title}</span>
          </div>
          <div className="muted" style={{ fontSize: 13, marginTop: 3 }}>
            {anomalyDetails.description}
          </div>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <SeverityBadge severity={alert.severity || "low"} />
          {alert.trend_direction && (
            <span className={`trend-tag ${alert.trend_direction}`}>
              {formatTrendDirection(alert.trend_direction)}
            </span>
          )}
        </div>
      </div>

      <div className="muted" style={{ fontSize: 13, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        <Clock size={14} />
        <span>Noticed: {formatFriendlyDateTime(alert.detected_at)}</span>
        {durationWords && <span>· {durationWords}</span>}
      </div>

      {elderNote && (
        <div className="alert-elder-note">
          <MessageSquare size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Senior's Note:</strong> “{elderNote}”
          </div>
        </div>
      )}

      {!readOnly && (
        <>
          <div className="alert-card-actions">
            {isResolved ? (
              <span
                style={{
                  color: "var(--ok)",
                  fontSize: 14,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <CheckCircle2 size={17} /> Acknowledged
              </span>
            ) : (
              <>
                <button type="button" onClick={() => onAck(alert.anomaly_id)}>
                  <UserCheck size={15} /> Acknowledge Alert
                </button>
                {onLogIntervention && (
                  <button
                    type="button"
                    className="blush-pill"
                    onClick={() => setShowIntervention(!showIntervention)}
                  >
                    <ClipboardCheck size={15} />
                    {showIntervention ? "Cancel Action" : "Log Action Taken"}
                  </button>
                )}
              </>
            )}

            {!alert.review_status && !isResolved && (
              <>
                <button type="button" className="secondary" onClick={() => onReview(alert.anomaly_id, "reviewed")}>
                  Mark Reviewed
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => onReview(alert.anomaly_id, "false_positive")}
                >
                  Flag False Positive
                </button>
              </>
            )}

            {alert.review_status && alert.review_status !== "open" && (
              <span className="muted" style={{ fontSize: 13 }}>
                Status:{" "}
                <strong>
                  {alert.review_status === "false_positive" ? "Marked as false alarm" : "Reviewed by team"}
                </strong>
              </span>
            )}
          </div>

          {showIntervention && (
            <form
              onSubmit={handleConfirmIntervention}
              style={{
                marginTop: 10,
                padding: 16,
                background: "#ffffff",
                border: "1px solid var(--border)",
                borderRadius: 14,
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, color: "var(--text)" }}>
                Record what action you took:
              </div>
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value)}
                style={{ padding: "10px 12px", fontSize: 14 }}
              >
                <option value="Phone Call Check-in">Phone Call Check-in</option>
                <option value="In-Person Wellness Visit">In-Person Wellness Visit</option>
                <option value="Contacted Primary Physician">Contacted Primary Physician</option>
                <option value="Contacted Family Member">Contacted Family Member</option>
                <option value="Medication / Routine Review">Medication / Routine Review</option>
                <option value="Routine Check (Resolved)">Routine Check (Resolved)</option>
              </select>
              <textarea
                rows={2}
                placeholder="Optional note (e.g. Spoke by phone; feeling much better after resting)..."
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                style={{ fontSize: 14, padding: 12 }}
              />
              <div className="row" style={{ justifyContent: "flex-end", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setShowIntervention(false)}
                  style={{ padding: "8px 14px", fontSize: 13 }}
                >
                  Cancel
                </button>
                <button type="submit" disabled={isSavingAction} style={{ padding: "8px 16px", fontSize: 13 }}>
                  {isSavingAction ? "Saving…" : "Save Action & Resolve Alert"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}

export function ElderDetail({
  userId,
  onBack,
  token,
  readOnly = false,
  backLabel = "Back to senior roster",
}: {
  userId: number;
  onBack: () => void;
  token: string;
  readOnly?: boolean;
  backLabel?: string;
}) {
  const [trend, setTrend] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [elderProfile, setElderProfile] = useState<any>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [alertsPage, setAlertsPage] = useState(1);
  const isMobile = useIsMobile(600);

  async function load() {
    try {
      setIsLoading(true);
      setError("");
      const [t, a, eldersData] = await Promise.all([
        api.trend(token, userId),
        api.alerts(token, userId),
        api.paginatedElders(token, 1, 50).catch(() => null),
      ]);
      setTrend(t);
      setAlerts(a || []);
      if (eldersData && eldersData.elders) {
        const found = eldersData.elders.find((e: any) => e.user_id === userId);
        if (found) setElderProfile(found);
      }
    } catch (err: any) {
      setError(err.message || "Failed to load senior details.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [userId]);

  async function ack(anomalyId: number) {
    try {
      await api.ackNotification(token, anomalyId);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function review(anomalyId: number, status: "reviewed" | "false_positive") {
    try {
      await api.reviewAlert(token, anomalyId, status);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function logIntervention(anomalyId: number, actionType: string, note: string) {
    try {
      await api.ackNotification(token, anomalyId);
      const text = `[Action Taken: ${actionType}] ${note.trim() ? note.trim() : "Intervention logged by caregiver."}`;
      await api.createHealthNote(token, userId, text, anomalyId);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function resetBaseline() {
    if (
      !window.confirm(
        "Reset this senior's usual routine baseline? Upcoming check-ins will set a fresh baseline over the next week."
      )
    )
      return;
    try {
      await api.resetBaseline(token, userId);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function downloadReport() {
    try {
      const blob = await api.downloadReport(token, userId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `baselium-report-${userId}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    }
  }

  const points = trend?.points ?? [];
  const chartData = [...points].reverse().map((p) => ({
    time: new Date(p.time).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    mood: p.mood,
    activity: p.activity,
  }));

  const avgMood =
    points.length > 0 ? points.reduce((sum: number, p: any) => sum + Number(p.mood || 0), 0) / points.length : null;
  const avgActivity =
    points.length > 0
      ? points.reduce((sum: number, p: any) => sum + Number(p.activity || 0), 0) / points.length
      : null;
  const latestPoint = points.length > 0 ? points[0] : null;
  const openAlertsCount = alerts.filter((a) => !a.is_resolved).length;
  const paginatedAlerts = paginateItems(alerts, alertsPage, 5);

  return (
    <div>
      <div className="spread" style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <button className="link-btn" onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <ChevronLeft size={17} /> {backLabel}
        </button>
        <div>
          {!readOnly && (
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <button className="secondary" onClick={downloadReport}>
                <Download size={15} /> Download Excel report
              </button>
              <button className="secondary" onClick={resetBaseline}>
                <Sliders size={15} /> Recalibrate alerts
              </button>
            </div>
          )}
        </div>
      </div>

      {elderProfile && (
        <div className="card" style={{ padding: "18px 22px", marginBottom: 18 }}>
          <div className="spread" style={{ flexWrap: "wrap", gap: 14 }}>
            <div className="row" style={{ gap: 14 }}>
              <div className="elder-avatar-inline">
                {elderProfile.full_name ? elderProfile.full_name.substring(0, 2).toUpperCase() : "S"}
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: 19, fontWeight: 700 }}>{elderProfile.full_name}</h3>
                <span className="muted" style={{ fontSize: 14 }}>
                  {elderProfile.gender ? `${elderProfile.gender} · ` : ""}
                  {elderProfile.contact_number ? `Phone: ${elderProfile.contact_number}` : "No phone number saved"}
                </span>
              </div>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              {elderProfile.contact_number && (
                <a href={`tel:${elderProfile.contact_number}`} className="button blush-pill">
                  <Phone size={15} /> Call Senior
                </a>
              )}
              <span className="role-badge" style={{ padding: "6px 12px", fontSize: 13 }}>
                {elderProfile.is_assigned ? "Assigned Senior" : "Facility Resident"}
              </span>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="secondary" onClick={load}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="card">
          <LoadingSpinner label="Loading wellness summary and trend chart…" />
        </div>
      ) : (
        <>
          {/* Featured Forest-Green Summary Card (Words instead of raw numbers) */}
          <div className="green-summary-card">
            <div className="green-summary-grid">
              <div className="green-summary-item">
                <div className="green-summary-icon">
                  <Smile size={18} />
                </div>
                <div>
                  <div className="green-summary-label">Typical Mood</div>
                  <div className="green-summary-value">{formatMoodSummary(avgMood)}</div>
                </div>
              </div>

              <div className="green-summary-item">
                <div className="green-summary-icon">
                  <Footprints size={18} />
                </div>
                <div>
                  <div className="green-summary-label">Typical Activity</div>
                  <div className="green-summary-value">{formatActivitySummary(avgActivity)}</div>
                </div>
              </div>

              <div className="green-summary-item">
                <div className="green-summary-icon">
                  <CalendarHeart size={18} />
                </div>
                <div>
                  <div className="green-summary-label">Latest Check-in</div>
                  <div className="green-summary-value" style={{ fontSize: 14 }}>
                    {formatFriendlyDateTime(latestPoint?.time, "No check-ins yet")}
                  </div>
                </div>
              </div>

              <div className="green-summary-item">
                <div className="green-summary-icon">
                  <CheckCircle2 size={18} />
                </div>
                <div>
                  <div className="green-summary-label">Care Status</div>
                  <div className="green-summary-value" style={{ fontSize: 14 }}>
                    {openAlertsCount === 0
                      ? "All clear"
                      : `${formatCountInWords(openAlertsCount, "open alert")}`}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>Recent mood & activity trend</h2>
            <p className="muted">Shows how daily mood and activity have felt over recent check-ins, in plain words.</p>
            {trend && chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={isMobile ? 235 : 290}>
                <LineChart
                  data={chartData}
                  margin={isMobile ? { left: 0, right: 8, top: 8, bottom: 4 } : { left: 10, right: 16, top: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#efede7" />
                  <XAxis
                    dataKey="time"
                    fontSize={isMobile ? 11 : 12}
                    stroke="#5c6860"
                    interval={isMobile ? "preserveStartEnd" : 0}
                    minTickGap={16}
                  />
                  <YAxis
                    domain={[1, 5]}
                    width={isMobile ? 64 : 82}
                    fontSize={isMobile ? 11 : 12}
                    stroke="#5c6860"
                    ticks={[1, 2, 3, 4, 5]}
                    tickFormatter={(val) => formatMoodWord(Number(val))}
                  />
                  <Tooltip
                    formatter={(value: any, name: any) => {
                      const num = Number(value);
                      const word = name === "mood" ? formatMoodWord(num) : formatActivityWord(num);
                      return [word, name === "mood" ? "Mood" : "Activity"];
                    }}
                  />
                  <Legend
                    formatter={(value) => (value === "mood" ? "Mood" : "Activity level")}
                  />
                  {trend.baseline_mood > 0 && (
                    <ReferenceLine
                      y={trend.baseline_mood}
                      stroke="#156b3e"
                      strokeOpacity={0.45}
                      strokeDasharray="4 4"
                      label={{ value: "Usual Mood", fontSize: 11, fill: "#156b3e" }}
                    />
                  )}
                  <Line type="monotone" dataKey="mood" stroke="#156b3e" strokeWidth={2.75} dot={{ r: 3.5 }} name="mood" />
                  <Line
                    type="monotone"
                    dataKey="activity"
                    stroke="#b45309"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                    name="activity"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="empty-state">Not enough check-ins yet to show a trend chart.</div>
            )}
          </div>

          {readOnly ? (
            <div className="card">
              <h2>Alert history & routine changes</h2>
              <p className="muted">Helpful reminders when a senior's mood or daily routine changes noticeably.</p>
              {alerts.length === 0 && (
                <div className="empty-state">Everything looks steady, with no unusual pattern changes right now.</div>
              )}
              {alerts.length > 0 && (
                <>
                  <div className="alert-card-grid">
                    {paginatedAlerts.pageItems.map((a) => (
                      <ActionableAlertCard
                        key={a.anomaly_id}
                        alert={a}
                        onAck={ack}
                        onReview={review}
                        onLogIntervention={logIntervention}
                        readOnly={readOnly}
                      />
                    ))}
                  </div>
                  <PaginationBar
                    page={paginatedAlerts.page}
                    totalPages={paginatedAlerts.totalPages}
                    totalItems={paginatedAlerts.totalItems}
                    startItem={paginatedAlerts.startItem}
                    endItem={paginatedAlerts.endItem}
                    onPageChange={setAlertsPage}
                    ariaLabel="Alert history pagination"
                  />
                </>
              )}
            </div>
          ) : (
            <div className="detail-two-col">
              <div className="card">
                <h2>Alert history & routine changes</h2>
                <p className="muted">Helpful reminders when a senior's mood or daily routine changes noticeably.</p>
                {alerts.length === 0 && (
                  <div className="empty-state">Everything looks steady, with no unusual pattern changes right now.</div>
                )}
                {alerts.length > 0 && (
                  <>
                    <div className="alert-card-grid">
                      {paginatedAlerts.pageItems.map((a) => (
                        <ActionableAlertCard
                          key={a.anomaly_id}
                          alert={a}
                          onAck={ack}
                          onReview={review}
                          onLogIntervention={logIntervention}
                          readOnly={readOnly}
                        />
                      ))}
                    </div>
                    <PaginationBar
                      page={paginatedAlerts.page}
                      totalPages={paginatedAlerts.totalPages}
                      totalItems={paginatedAlerts.totalItems}
                      startItem={paginatedAlerts.startItem}
                      endItem={paginatedAlerts.endItem}
                      onPageChange={setAlertsPage}
                      ariaLabel="Alert history pagination"
                    />
                  </>
                )}
              </div>

              <HealthNotes userId={userId} token={token} alerts={alerts} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function ElderProfileCardsView({
  token,
  onSelectElder,
  onAssignElder,
  allowAssignment = true,
  searchQuery = "",
}: {
  token: string;
  onSelectElder: (userId: number) => void;
  onAssignElder?: () => void;
  allowAssignment?: boolean;
  searchQuery?: string;
}) {
  const [data, setData] = useState<PaginatedEldersResponse | null>(null);
  const [page, setPage] = useState(1);
  const [limit] = useState(6);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [assigningId, setAssigningId] = useState<number | null>(null);

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const isSearching = trimmedSearch.length > 0;

  async function loadElders(p: number, l = limit) {
    try {
      setIsLoading(true);
      setError("");
      const res = await api.paginatedElders(token, p, l);
      setData(res);
    } catch (err: any) {
      setError(err.message || "Failed to load senior profiles.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
  }, [trimmedSearch]);

  useEffect(() => {
    if (isSearching) {
      loadElders(1, 100);
    } else {
      loadElders(page, limit);
    }
  }, [token, page, isSearching]);

  async function handleAssign(elderId: number) {
    try {
      setAssigningId(elderId);
      await api.assignElder(token, elderId);
      await loadElders(isSearching ? 1 : page, isSearching ? 100 : limit);
      if (onAssignElder) onAssignElder();
    } catch (err: any) {
      setError(err.message || "Failed to assign senior.");
    } finally {
      setAssigningId(null);
    }
  }

  const allLoadedElders = data?.elders || [];
  const filteredElders = isSearching
    ? allLoadedElders.filter((elder) =>
        [elder.full_name, elder.highest_open_severity || ""]
          .join(" ")
          .toLowerCase()
          .includes(trimmedSearch)
      )
    : allLoadedElders;
  const clientPaginated = isSearching ? paginateItems(filteredElders, page, limit) : null;
  const displayedElders = clientPaginated ? clientPaginated.pageItems : allLoadedElders;
  const totalItems = clientPaginated ? clientPaginated.totalItems : data?.total ?? 0;
  const totalPages = clientPaginated ? clientPaginated.totalPages : data?.total_pages || 1;
  const currentPage = clientPaginated ? clientPaginated.page : data?.page ?? 1;
  const startItem = clientPaginated
    ? clientPaginated.startItem
    : totalItems === 0
    ? 0
    : (currentPage - 1) * limit + 1;
  const endItem = clientPaginated ? clientPaginated.endItem : Math.min(currentPage * limit, totalItems);

  return (
    <div className="card">
      <div className="spread" style={{ marginBottom: 16, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 19 }}>Senior Directory & Profiles</h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>
            Choose a senior's card to see how they have been feeling and review any care notes.
          </p>
        </div>
        {data && (
          <span className="role-badge" style={{ fontSize: 13 }}>
            {formatCountInWords(totalItems, "senior")}
          </span>
        )}
      </div>

      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

      {isLoading ? (
        <LoadingSpinner label="Loading senior profiles…" />
      ) : !data || displayedElders.length === 0 ? (
        <div className="empty-state">
          {isSearching ? "No seniors match your search." : "No seniors registered in the system yet."}
        </div>
      ) : (
        <>
          <div className="elder-cards-grid">
            {displayedElders.map((elder) => {
              const initials =
                elder.full_name
                  .split(" ")
                  .map((n) => n[0])
                  .join("")
                  .substring(0, 2)
                  .toUpperCase() || "S";

              return (
                <article className="elder-profile-card" key={elder.user_id}>
                  <div className="elder-profile-top">
                    <div className="elder-profile-avatar" aria-hidden="true">
                      {initials}
                    </div>
                    <div className="elder-profile-identity">
                      <h3 className="elder-card-name" title={elder.full_name}>
                        {elder.full_name}
                      </h3>
                      <div className="elder-profile-badge-row">
                        {elder.highest_open_severity ? (
                          <SeverityBadge severity={elder.highest_open_severity} />
                        ) : (
                          <span className="status-pill-good">
                            <CheckCircle2 size={12} aria-hidden="true" />
                            Doing Well
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="elder-summary-box">
                    <div className="elder-summary-heading">Care Summary</div>
                    <div className="elder-summary-cols">
                      <div className="elder-summary-stat">
                        <div className="elder-summary-stat-label">
                          <Clock size={13} className="elder-stat-icon-muted" aria-hidden="true" />
                          <span>Open Alerts</span>
                        </div>
                        <div className="elder-summary-stat-value">
                          <strong
                            style={{
                              color: elder.open_anomaly_count > 0 ? "var(--high)" : "var(--text)",
                            }}
                          >
                            {elder.open_anomaly_count}
                          </strong>
                          <span className="elder-summary-stat-sub">
                            {elder.open_anomaly_count === 0 ? "(All clear)" : "(Pending)"}
                          </span>
                        </div>
                      </div>

                      <div className="elder-summary-stat">
                        <div className="elder-summary-stat-label">
                          <CheckCircle2 size={13} className="elder-stat-icon-ok" aria-hidden="true" />
                          <span>Care Status</span>
                        </div>
                        <div className="elder-summary-stat-value">
                          <strong>{elder.is_assigned ? "Assigned" : allowAssignment ? "Open" : "Enrolled"}</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="elder-meta-list">
                    <div className="elder-meta-row">
                      <span className="elder-meta-label">Last Check-in</span>
                      <span className="elder-meta-val">
                        {formatFriendlyDateTime(elder.last_checkin, "No check-ins yet")}
                      </span>
                    </div>
                    <div className="elder-meta-row">
                      <span className="elder-meta-label">Contact</span>
                      <span className="elder-meta-val">
                        {elder.contact_number || "Not listed"}
                      </span>
                    </div>
                  </div>

                  <div className="elder-card-footer">
                    {elder.contact_number && (
                      <a
                        className="elder-call-icon-btn"
                        href={`tel:${elder.contact_number}`}
                        aria-label={`Call ${elder.full_name}`}
                        title={`Call ${elder.contact_number}`}
                      >
                        <Phone size={16} aria-hidden="true" />
                      </a>
                    )}
                    {elder.is_assigned || !allowAssignment ? (
                      <button
                        type="button"
                        className="elder-primary-cta"
                        onClick={() => onSelectElder(elder.user_id)}
                      >
                        <HeartPulse size={15} aria-hidden="true" />
                        {allowAssignment ? "Open Care Profile" : "View Profile"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="secondary elder-primary-cta"
                        disabled={assigningId === elder.user_id}
                        onClick={() => handleAssign(elder.user_id)}
                      >
                        {assigningId === elder.user_id ? "Assigning…" : "Assign to Me"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <PaginationBar
            page={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            startItem={startItem}
            endItem={endItem}
            isLoading={isLoading}
            onPageChange={setPage}
            ariaLabel="Senior directory pagination"
          />
        </>
      )}
    </div>
  );
}

export function AccessManagement({ token, searchQuery = "" }: { token: string; searchQuery?: string }) {
  const [assignForm, setAssignForm] = useState({ elder_user_id: "" });
  const [grantForm, setGrantForm] = useState({
    elder_user_id: "",
    full_name: "",
    relationship: "",
    email: "",
    password: "",
  });
  const [members, setMembers] = useState<any[]>([]);
  const [eldersList, setEldersList] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [granting, setGranting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [membersPage, setMembersPage] = useState(1);

  async function loadData() {
    try {
      setIsLoading(true);
      const [membersData, eldersData] = await Promise.all([
        api.familyMembers(token),
        api.paginatedElders(token, 1, 100),
      ]);
      setMembers(membersData || []);
      setEldersList(eldersData?.elders || []);
    } catch (err: any) {
      setError(err.message || "Failed to load data.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [token]);

  async function assign(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setAssigning(true);
    try {
      await api.assignElder(token, Number(assignForm.elder_user_id));
      setSuccess("Elder assigned successfully.");
      setAssignForm({ elder_user_id: "" });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAssigning(false);
    }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    setGranting(true);
    try {
      await api.grantFamily(token, {
        elder_user_id: Number(grantForm.elder_user_id),
        full_name: grantForm.full_name,
        relationship: grantForm.relationship,
        email: grantForm.email,
        password: grantForm.password,
      });
      setSuccess("Family access granted.");
      setGrantForm({ elder_user_id: "", full_name: "", relationship: "", email: "", password: "" });
      loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGranting(false);
    }
  }

  async function revoke(familyId: number) {
    setError("");
    setSuccess("");
    try {
      await api.revokeFamily(token, familyId);
      setSuccess("Access revoked.");
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filteredMembers = trimmedQuery
    ? members.filter((m) =>
        [m.full_name, m.relationship, m.email].join(" ").toLowerCase().includes(trimmedQuery)
      )
    : members;

  useEffect(() => {
    setMembersPage(1);
  }, [trimmedQuery]);

  const paginatedMembers = paginateItems(filteredMembers, membersPage, 6);

  const activeMembersCount = members.filter((m) => m.is_active).length;

  return (
    <div className="access-page-stack">
      {error && <div className="error-banner" style={{ marginBottom: 0 }}>{error}</div>}
      {success && <div className="checkin-success-banner" style={{ marginTop: 0 }}>{success}</div>}

      <div className="management-grid">
        <div className="card access-policy-card" style={{ marginBottom: 0 }}>
          <div>
            <h2>Caregiver Assignment Policy</h2>
            <p className="muted" style={{ marginBottom: 16 }}>
              To protect senior privacy, new caregiver-to-senior pairings are assigned by an administrator.
            </p>
            <div className="access-policy-callout">
              <div className="admin-mini-avatar" aria-hidden="true">
                <UserCheck size={16} />
              </div>
              <div>
                <strong style={{ color: "var(--text)", fontSize: 14, display: "block", marginBottom: 4 }}>
                  Assigned Seniors Only
                </strong>
                <span className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                  You can manage family viewer invitations here for the seniors currently assigned to your care. Contact your coordinator if a senior needs to be added to your roster.
                </span>
              </div>
            </div>
          </div>

          <div className="elder-summary-box">
            <div className="elder-summary-heading">Access Overview</div>
            <div className="elder-summary-cols">
              <div className="elder-summary-stat">
                <div className="elder-summary-stat-label">
                  <Users size={13} className="elder-stat-icon-muted" aria-hidden="true" />
                  <span>Family Viewers</span>
                </div>
                <div className="elder-summary-stat-value">
                  <strong>{activeMembersCount}</strong>
                  <span className="elder-summary-stat-sub">(Active)</span>
                </div>
              </div>
              <div className="elder-summary-stat">
                <div className="elder-summary-stat-label">
                  <CheckCircle2 size={13} className="elder-stat-icon-ok" aria-hidden="true" />
                  <span>Roster Seniors</span>
                </div>
                <div className="elder-summary-stat-value">
                  <strong>{eldersList.length}</strong>
                  <span className="elder-summary-stat-sub">(Available)</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: 0 }}>
          <h2>Invite a family member</h2>
          <p className="muted">Create a simple read-only login for a family member to check on their loved one.</p>
          <form className="stack access-invite-form" onSubmit={grant}>
            <div>
              <label htmlFor="grant-elder-id">Senior</label>
              <select
                id="grant-elder-id"
                required
                aria-label="Elder user ID for grant access"
                value={grantForm.elder_user_id}
                onChange={(e) => setGrantForm({ ...grantForm, elder_user_id: e.target.value })}
              >
                <option value="" disabled>
                  Select a senior
                </option>
                {eldersList.map((e) => (
                  <option key={e.user_id} value={e.user_id}>
                    {e.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="access-form-two-col">
              <div>
                <label htmlFor="grant-name">Family member's full name</label>
                <input
                  id="grant-name"
                  required
                  aria-label="Family member's full name"
                  value={grantForm.full_name}
                  onChange={(e) => setGrantForm({ ...grantForm, full_name: e.target.value })}
                  placeholder="e.g. Eleanor Vance"
                />
              </div>
              <div>
                <label htmlFor="grant-rel">Relationship to elder</label>
                <input
                  id="grant-rel"
                  aria-label="Relationship to elder"
                  value={grantForm.relationship}
                  onChange={(e) => setGrantForm({ ...grantForm, relationship: e.target.value })}
                  placeholder="e.g. daughter, spouse"
                />
              </div>
            </div>
            <div className="access-form-two-col">
              <div>
                <label htmlFor="grant-email">Email (login)</label>
                <input
                  id="grant-email"
                  type="email"
                  required
                  aria-label="Email (login)"
                  value={grantForm.email}
                  onChange={(e) => setGrantForm({ ...grantForm, email: e.target.value })}
                  placeholder="family@example.com"
                />
              </div>
              <div>
                <label htmlFor="grant-pw">Password (min 8 characters)</label>
                <input
                  id="grant-pw"
                  type="password"
                  required
                  minLength={8}
                  aria-label="Password (min 8 characters)"
                  value={grantForm.password}
                  onChange={(e) => setGrantForm({ ...grantForm, password: e.target.value })}
                  placeholder="Create a password"
                />
              </div>
            </div>
            <div className="access-form-submit-row">
              <button type="submit" disabled={granting}>
                {granting ? "Granting…" : "Grant access"}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 0 }}>
        <div className="spread" style={{ marginBottom: 16, flexWrap: "wrap", gap: 12 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>Family members you've granted access</h2>
            <p className="muted" style={{ margin: 0 }}>
              People who can currently view simple status updates for their loved one.
            </p>
          </div>
          {!isLoading && members.length > 0 && (
            <span className="triage-shelf-count">
              {filteredMembers.length} {filteredMembers.length === 1 ? "member" : "members"}
            </span>
          )}
        </div>
        {isLoading ? (
          <LoadingSpinner label="Loading family members…" />
        ) : members.length === 0 ? (
          <div className="empty-state">
            You haven't granted family access yet. Family members can be added with the form above.
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="empty-state">No family members match your search.</div>
        ) : (
          <>
            <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Family members with access">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Relationship</th>
                    <th>Email</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedMembers.pageItems.map((m) => {
                    const initials =
                      (m.full_name || "F")
                        .split(" ")
                        .map((p: string) => p[0])
                        .join("")
                        .substring(0, 2)
                        .toUpperCase() || "F";
                    return (
                      <tr key={m.id}>
                        <td data-label="Name">
                          <div className="table-person-cell">
                            <span className="admin-mini-avatar" aria-hidden="true">
                              {initials}
                            </span>
                            <strong>{m.full_name}</strong>
                          </div>
                        </td>
                        <td data-label="Relationship">
                          <span className="role-badge">{m.relationship || "Family"}</span>
                        </td>
                        <td data-label="Email" className="muted">{m.email}</td>
                        <td data-label="Status">
                          {m.is_active ? (
                            <span className="status-pill-good">
                              <CheckCircle2 size={12} aria-hidden="true" />
                              Active
                            </span>
                          ) : (
                            <span className="severity low">
                              <span className="severity-dot" aria-hidden="true" />
                              Removed
                            </span>
                          )}
                        </td>
                        <td className="table-actions-cell" style={{ textAlign: "right" }}>
                          {m.is_active && (
                            <button
                              type="button"
                              className="secondary btn-compact"
                              onClick={() => revoke(m.id)}
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={paginatedMembers.page}
              totalPages={paginatedMembers.totalPages}
              totalItems={paginatedMembers.totalItems}
              startItem={paginatedMembers.startItem}
              endItem={paginatedMembers.endItem}
              onPageChange={setMembersPage}
              ariaLabel="Family members pagination"
            />
          </>
        )}
      </div>
    </div>
  );
}

export default function CaregiverDashboard() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("triage");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [triage, setTriage] = useState<any[]>([]);
  const [triageQuery, setTriageQuery] = useState("");
  const [triagePage, setTriagePage] = useState(1);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notifFilter, setNotifFilter] = useState<"all" | "pending" | "ack">("all");
  const [notifPage, setNotifPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [isLoadingTriage, setIsLoadingTriage] = useState(true);
  const [isLoadingNotifs, setIsLoadingNotifs] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [topbarQuery, setTopbarQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!mobileOpen && !searchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (searchOpen) setSearchOpen(false);
        else if (mobileOpen) setMobileOpen(false);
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
  }, [mobileOpen, searchOpen]);

  async function loadTriage() {
    try {
      setIsLoadingTriage(true);
      setError("");
      const data = await api.triage(session.token);
      setTriage(data || []);
    } catch (err: any) {
      setError(err.message || "Failed to load care list.");
    } finally {
      setIsLoadingTriage(false);
    }
  }

  async function loadNotifications() {
    try {
      setIsLoadingNotifs(true);
      const data = await api.notifications(session.token);
      setNotifications(data || []);
    } catch (err: any) {
      setError(err.message || "Failed to load notifications.");
    } finally {
      setIsLoadingNotifs(false);
    }
  }

  useEffect(() => {
    loadTriage();
    loadNotifications();
  }, []);

  useEffect(() => {
    const base = import.meta.env.VITE_API_URL || "http://localhost:8080";
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    let socket: WebSocket | undefined;

    const connect = async () => {
      try {
        const { ticket } = await api.wsTicket(session.token);
        if (closed) return;
        const wsURL = base.replace(/^http/, "ws") + "/api/notifications/live?ticket=" + encodeURIComponent(ticket);
        socket = new WebSocket(wsURL);
        socket.onmessage = (event) => {
          try {
            const alert = JSON.parse(event.data);
            if (alert.type === "notification") {
              setError("");
              loadNotifications();
              loadTriage();
            }
          } catch {
            /* Ignore malformed live events */
          }
        };
        socket.onclose = () => {
          if (!closed) reconnectTimer = setTimeout(connect, 3000);
        };
        socket.onerror = () => socket?.close();
      } catch {
        if (!closed) reconnectTimer = setTimeout(connect, 5000);
      }
    };
    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [session.token]);

  const unreadCount = notifications.filter((n) => !n.IsRead).length;
  const urgentTriageItems = triage.filter((t) => t.open_anomaly_count > 0);
  const steadyTriageCount = Math.max(0, triage.length - urgentTriageItems.length);
  const totalOpenAlerts = triage.reduce((sum, t) => sum + Number(t.open_anomaly_count || 0), 0);

  const trimmedTopbarQuery = topbarQuery.trim().toLowerCase();
  const combinedTriageQuery = triageQuery.trim().toLowerCase();
  const filteredTriage = triage.filter((t) => {
    const name = (t.full_name || "").toLowerCase();
    const matchesTopbar = !trimmedTopbarQuery || name.includes(trimmedTopbarQuery);
    const matchesTable = !combinedTriageQuery || name.includes(combinedTriageQuery);
    return matchesTopbar && matchesTable;
  });

  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === "pending" && n.AcknowledgedAt) return false;
    if (notifFilter === "ack" && !n.AcknowledgedAt) return false;
    if (trimmedTopbarQuery && !(n.Message || "").toLowerCase().includes(trimmedTopbarQuery)) return false;
    return true;
  });

  const topbarSeniorMatches = trimmedTopbarQuery
    ? triage.filter((t) => (t.full_name || "").toLowerCase().includes(trimmedTopbarQuery)).slice(0, 6)
    : [];

  const paginatedTriage = paginateItems(filteredTriage, triagePage, 8);
  const paginatedNotifications = paginateItems(filteredNotifications, notifPage, 10);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="app-sidebar-layout">
      {/* Mobile Backdrop */}
      {mobileOpen && <div className="mobile-overlay" onClick={() => setMobileOpen(false)} />}

      {/* Sidebar Navigation */}
      <aside id="caregiver-sidebar" className={`sidebar ${mobileOpen ? "open" : ""}`} aria-label="Caregiver navigation">
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-logo-mark" style={{ width: 34, height: 34, borderRadius: 10 }} aria-hidden="true">
              <HeartPulse size={18} />
            </span>
            Baselium+
            <span className="sidebar-brand-badge">Caregiver</span>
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
          <div className="sidebar-section-label">Care Workspace</div>
          <button
            role="tab"
            aria-selected={tab === "triage"}
            className={`sidebar-item ${tab === "triage" ? "active" : ""}`}
            onClick={() => {
              setTab("triage");
              setSelectedUser(null);
              setMobileOpen(false);
            }}
          >
            <UserCheck size={18} />
            <span>Assigned Seniors</span>
          </button>

          <button
            role="tab"
            aria-selected={tab === "notifications"}
            className={`sidebar-item ${tab === "notifications" ? "active" : ""}`}
            onClick={() => {
              setTab("notifications");
              setSelectedUser(null);
              setMobileOpen(false);
            }}
          >
            <Bell size={18} />
            <span>Notifications</span>
            {unreadCount > 0 && <span className="sidebar-badge">{unreadCount} new</span>}
          </button>

          <div className="sidebar-section-label">Team & Access</div>
          <button
            role="tab"
            aria-selected={tab === "access"}
            className={`sidebar-item ${tab === "access" ? "active" : ""}`}
            onClick={() => {
              setTab("access");
              setSelectedUser(null);
              setMobileOpen(false);
            }}
          >
            <KeyRound size={18} />
            <span>Family & Access</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">{(session.full_name || session.email || "C")[0].toUpperCase()}</div>
            <div className="user-info">
              <span className="user-name">{session.full_name || session.email}</span>
              <span className="user-role">Caregiver Account</span>
            </div>
          </div>
          <button className="btn-logout" onClick={handleLogout}>
            <LogOut size={16} /> Log Out
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="main-workspace">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button
              type="button"
              className="mobile-nav-toggle"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Toggle Navigation"
              aria-expanded={mobileOpen}
              aria-controls="caregiver-sidebar"
            >
              {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
            <div className="workspace-title">
              <h1>
                {selectedUser
                  ? "Senior Wellness Profile"
                  : tab === "triage"
                  ? "My Assigned Seniors"
                  : tab === "notifications"
                  ? "Notifications & Alerts"
                  : "Family & Access Management"}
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
                  setTriagePage(1);
                  setNotifPage(1);
                  setSearchOpen(true);
                }}
                placeholder="Search seniors, alerts…"
                aria-label="Search seniors and alerts"
              />
              {topbarQuery && (
                <button
                  type="button"
                  className="topbar-search-clear"
                  onClick={() => {
                    setTopbarQuery("");
                    setTriagePage(1);
                    setNotifPage(1);
                    setSearchOpen(false);
                  }}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            {searchOpen && trimmedTopbarQuery && (
              <div className="topbar-search-dropdown" role="listbox" aria-label="Matching seniors">
                {topbarSeniorMatches.length > 0 ? (
                  <>
                    <div className="topbar-search-section-label">Assigned Seniors</div>
                    {topbarSeniorMatches.map((item) => (
                      <button
                        key={item.user_id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="topbar-search-option"
                        onClick={() => {
                          setSelectedUser(item.user_id);
                          setSearchOpen(false);
                        }}
                      >
                        <span>{item.full_name}</span>
                        <span className="topbar-search-option-meta">
                          {item.open_anomaly_count > 0
                            ? formatCountInWords(item.open_anomaly_count, "alert")
                            : "Doing well"}
                        </span>
                      </button>
                    ))}
                  </>
                ) : (
                  <div className="topbar-search-empty">No matching seniors found</div>
                )}
              </div>
            )}
          </div>
          <div className="topbar-actions">
            <button
              type="button"
              className="secondary btn-compact"
              onClick={() => {
                loadTriage();
                loadNotifications();
              }}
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
              <button
                className="secondary"
                onClick={() => {
                  loadTriage();
                  loadNotifications();
                }}
              >
                <RefreshCw size={14} /> Retry
              </button>
            </div>
          )}

          {selectedUser ? (
            <ElderDetail
              key={selectedUser}
              userId={selectedUser}
              token={session.token}
              onBack={() => {
                setSelectedUser(null);
                loadTriage();
                loadNotifications();
              }}
            />
          ) : (
            <>
              {tab === "triage" && (
                <>
                  {/* Caregiver Shift Summary KPIs */}
                  <div className="kpi-grid four-col" style={{ marginBottom: 22 }}>
                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--primary)", ["--kpi-soft" as any]: "var(--primary-light)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Assigned Seniors</span>
                        <span className="kpi-icon">
                          <Users size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">{triage.length}</strong>
                      <div className="kpi-caption">In your active care roster</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{
                        ["--kpi-accent" as any]: urgentTriageItems.length > 0 ? "var(--high)" : "var(--ok)",
                        ["--kpi-soft" as any]: urgentTriageItems.length > 0 ? "var(--high-bg)" : "var(--ok-bg)",
                      }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Needs Attention</span>
                        <span className="kpi-icon">
                          <ShieldAlert size={18} />
                        </span>
                      </div>
                      <strong
                        className="kpi-value"
                        style={{ color: urgentTriageItems.length > 0 ? "var(--high)" : "var(--ok)" }}
                      >
                        {urgentTriageItems.length}
                      </strong>
                      <div className="kpi-caption">
                        {totalOpenAlerts > 0
                          ? `${formatCountInWords(totalOpenAlerts, "open alert")} total`
                          : "No pending alerts"}
                      </div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{ ["--kpi-accent" as any]: "var(--ok)", ["--kpi-soft" as any]: "var(--ok-bg)" }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Doing Well</span>
                        <span className="kpi-icon">
                          <CheckCircle2 size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">{steadyTriageCount}</strong>
                      <div className="kpi-caption">Within usual daily baseline</div>
                    </div>

                    <div
                      className="kpi-card"
                      style={{
                        ["--kpi-accent" as any]: unreadCount > 0 ? "var(--medium)" : "#37433b",
                        ["--kpi-soft" as any]: unreadCount > 0 ? "var(--medium-bg)" : "#eff1ef",
                      }}
                    >
                      <div className="kpi-card-top">
                        <span className="kpi-label">Unread Alerts</span>
                        <span className="kpi-icon">
                          <Bell size={18} />
                        </span>
                      </div>
                      <strong className="kpi-value">{unreadCount}</strong>
                      <div className="kpi-caption">
                        {unreadCount > 0 ? "Waiting in Notifications" : "Inbox caught up"}
                      </div>
                    </div>
                  </div>

                  {/* Priority Attention Queue */}
                  {urgentTriageItems.length > 0 && (
                    <section className="triage-alert-shelf" aria-label="Needs attention">
                      <div className="triage-shelf-header">
                        <div className="triage-shelf-title">
                          <span className="triage-title-dot" aria-hidden="true" />
                          <span>Needs Attention</span>
                        </div>
                        <span className="triage-shelf-count">
                          {urgentTriageItems.length} {urgentTriageItems.length === 1 ? "senior" : "seniors"}
                        </span>
                      </div>
                      <div className="triage-shelf-list">
                        {urgentTriageItems.map((item) => (
                          <div className="triage-shelf-row" key={item.user_id}>
                            <div className="triage-row-person">
                              <strong>{item.full_name}</strong>
                            </div>
                            <div className="triage-row-meta">
                              <span>
                                {item.open_anomaly_count} {item.open_anomaly_count === 1 ? "open update" : "open updates"}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Last check-in {formatFriendlyDateTime(item.last_checkin, "None yet")}</span>
                            </div>
                            <div className="triage-row-severity">
                              {item.highest_open_severity && (
                                <SeverityBadge severity={item.highest_open_severity} />
                              )}
                            </div>
                            <div className="triage-row-action">
                              <button
                                type="button"
                                className="secondary btn-compact triage-review-btn"
                                onClick={() => setSelectedUser(item.user_id)}
                              >
                                Review
                                <ArrowRight size={13} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* View Mode Toggle Bar */}
                  <div className="view-toggle-bar">
                    <h2 style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>Senior Care Roster</h2>
                    <div className="segmented-toggle" role="group" aria-label="View format">
                      <button
                        type="button"
                        className={viewMode === "cards" ? "active" : ""}
                        onClick={() => setViewMode("cards")}
                        title="Card Directory View"
                      >
                        <LayoutGrid size={14} style={{ marginRight: 4 }} /> Grid
                      </button>
                      <button
                        type="button"
                        className={viewMode === "table" ? "active" : ""}
                        onClick={() => setViewMode("table")}
                        title="Priority List View"
                      >
                        <ListFilter size={14} style={{ marginRight: 4 }} /> Priority List
                      </button>
                    </div>
                  </div>

                  {viewMode === "cards" ? (
                    <ElderProfileCardsView
                      token={session.token}
                      searchQuery={topbarQuery}
                      onSelectElder={(id) => setSelectedUser(id)}
                      onAssignElder={() => loadTriage()}
                    />
                  ) : (
                    <div className="card">
                      <div className="spread" style={{ marginBottom: 14, flexWrap: "wrap", gap: 12 }}>
                        <div>
                          <h2 style={{ marginBottom: 4 }}>Your assigned seniors, highest priority first</h2>
                          <p className="muted" style={{ margin: 0 }}>
                            Seniors needing a follow-up appear at the top of this list.
                          </p>
                        </div>
                        {triage.length > 0 && (
                          <div className="search-input-box">
                            <div className="input-icon-wrapper">
                              <span className="input-icon-prefix">
                                <Search size={15} />
                              </span>
                              <input
                                className="input-with-prefix"
                                value={triageQuery}
                                onChange={(e) => {
                                  setTriageQuery(e.target.value);
                                  setTriagePage(1);
                                }}
                                placeholder="Filter by senior name..."
                                aria-label="Filter assigned seniors"
                                style={{ padding: "8px 12px 8px 36px", fontSize: 13.5 }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                      {isLoadingTriage ? (
                        <LoadingSpinner label="Loading assigned seniors..." />
                      ) : triage.length === 0 ? (
                        <div className="empty-state">
                          No seniors assigned to you yet. Contact an administrator to pair seniors with your account.
                        </div>
                      ) : filteredTriage.length === 0 ? (
                        <div className="empty-state">No assigned seniors match that filter.</div>
                      ) : (
                        <>
                          <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Assigned seniors priority list">
                            <table>
                              <thead>
                                <tr>
                                  <th>Senior</th>
                                  <th>Last check-in</th>
                                  <th>Open alerts</th>
                                  <th>Priority</th>
                                  <th></th>
                                </tr>
                              </thead>
                              <tbody>
                                {paginatedTriage.pageItems.map((t) => (
                                  <tr key={t.user_id}>
                                    <td data-label="Senior">
                                      <strong>{t.full_name}</strong>
                                    </td>
                                    <td data-label="Last check-in" className="muted">
                                      {formatFriendlyDateTime(t.last_checkin, "No check-ins yet")}
                                    </td>
                                    <td data-label="Open alerts">
                                      {t.open_anomaly_count > 0 ? (
                                        <span style={{ color: "var(--high)", fontWeight: 700 }}>
                                          {formatCountInWords(t.open_anomaly_count, "alert")}
                                        </span>
                                      ) : (
                                        <span style={{ color: "var(--ok)", fontWeight: 600 }}>All clear</span>
                                      )}
                                    </td>
                                    <td data-label="Priority">
                                      {t.highest_open_severity ? (
                                        <SeverityBadge severity={t.highest_open_severity} />
                                      ) : (
                                        <span className="status-pill-good">Doing Well</span>
                                      )}
                                    </td>
                                    <td className="table-actions-cell" style={{ textAlign: "right" }}>
                                      <button
                                        type="button"
                                        className="secondary btn-compact"
                                        onClick={() => setSelectedUser(t.user_id)}
                                      >
                                        View Details
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <PaginationBar
                            page={paginatedTriage.page}
                            totalPages={paginatedTriage.totalPages}
                            totalItems={paginatedTriage.totalItems}
                            startItem={paginatedTriage.startItem}
                            endItem={paginatedTriage.endItem}
                            onPageChange={setTriagePage}
                            ariaLabel="Assigned seniors priority list pagination"
                          />
                        </>
                      )}
                    </div>
                  )}
                </>
              )}

              {tab === "notifications" && (
                <div className="card">
                  <div className="spread" style={{ marginBottom: 16, flexWrap: "wrap", gap: 12 }}>
                    <div>
                      <h2 style={{ marginBottom: 4 }}>Recent notifications</h2>
                      <p className="muted" style={{ margin: 0 }}>
                        Live updates when a senior misses a check-in or needs extra care.
                      </p>
                    </div>
                    <div className="filter-pills" role="group" aria-label="Filter notifications">
                      {(
                        [
                          ["all", `All (${notifications.length})`],
                          ["pending", "Needs review"],
                          ["ack", "Acknowledged"],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          className={`filter-pill ${notifFilter === val ? "active" : ""}`}
                          onClick={() => {
                            setNotifFilter(val);
                            setNotifPage(1);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {isLoadingNotifs ? (
                    <LoadingSpinner label="Loading notifications..." />
                  ) : filteredNotifications.length === 0 ? (
                    <div className="empty-state">
                      {notifications.length === 0
                        ? "No notifications right now. Everyone is doing well within their normal routine."
                        : "No notifications match this filter."}
                    </div>
                  ) : (
                    <>
                      <div className="table-scroll responsive-cards" tabIndex={0} role="region" aria-label="Recent notifications">
                        <table>
                          <thead>
                            <tr>
                              <th>When</th>
                              <th>Update</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paginatedNotifications.pageItems.map((n) => (
                              <tr key={n.NotificationID}>
                                <td data-label="When" className="muted" style={{ whiteSpace: "nowrap" }}>
                                  {formatFriendlyDateTime(n.SentAt)}
                                </td>
                                <td data-label="Update" className="table-cell-stacked">{n.Message}</td>
                                <td data-label="Status">
                                  {n.AcknowledgedAt ? (
                                    <span className="status-pill-good">Acknowledged</span>
                                  ) : (
                                    <span className="severity high" style={{ fontSize: 12 }}>
                                      Needs review
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationBar
                        page={paginatedNotifications.page}
                        totalPages={paginatedNotifications.totalPages}
                        totalItems={paginatedNotifications.totalItems}
                        startItem={paginatedNotifications.startItem}
                        endItem={paginatedNotifications.endItem}
                        onPageChange={setNotifPage}
                        ariaLabel="Notifications pagination"
                      />
                    </>
                  )}
                </div>
              )}

              {tab === "access" && <AccessManagement token={session.token} searchQuery={topbarQuery} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
