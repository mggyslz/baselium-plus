import { useEffect, useState } from "react";
import { api } from "../../../shared/api/client";
import { useAuth } from "../../auth/auth.context";
import {
  formatActivityWord,
  formatCountInWords,
  formatFriendlyDateTime,
  formatMoodWord,
} from "../../../shared/utils/humanize";
import {
  Frown,
  Meh,
  Smile,
  SmilePlus,
  Sparkles,
  Bed,
  Footprints,
  Home,
  Activity as ActivityIcon,
  Zap,
  CheckCircle2,
  Mic,
  History,
  WifiOff,
  HeartHandshake,
  CalendarHeart,
  Watch,
  X,
} from "lucide-react";

const MOOD_OPTIONS = [
  { value: 1, label: "Very Low", icon: Frown, color: "#be123c" },
  { value: 2, label: "Low", icon: Meh, color: "#b45309" },
  { value: 3, label: "Okay", icon: Smile, color: "#0f766e" },
  { value: 4, label: "Good", icon: SmilePlus, color: "#156b3e" },
  { value: 5, label: "Great", icon: Sparkles, color: "#156b3e" },
];

const ACTIVITY_OPTIONS = [
  { value: 1, label: "Resting", icon: Bed, color: "#5c6860" },
  { value: 2, label: "Light Walk", icon: Footprints, color: "#0f766e" },
  { value: 3, label: "Moderate", icon: Home, color: "#156b3e" },
  { value: 4, label: "Active", icon: ActivityIcon, color: "#156b3e" },
  { value: 5, label: "Very Active", icon: Zap, color: "#156b3e" },
];

type CheckinResult = import("../../../shared/types/models").CheckinResult;
type CheckinRecord = import("../../../shared/types/models").Checkin;

export default function ElderCheckin() {
  const { session } = useAuth();
  const [mood, setMood] = useState<number>(3);
  const [activity, setActivity] = useState<number>(3);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CheckinResult | null>(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<CheckinRecord[]>([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [pendingQueueLength, setPendingQueueLength] = useState(0);
  const [showWatchConcept, setShowWatchConcept] = useState(false);

  useEffect(() => {
    if (!showWatchConcept && !isHistoryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showWatchConcept) setShowWatchConcept(false);
        else if (isHistoryOpen) setIsHistoryOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showWatchConcept, isHistoryOpen]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      syncPendingCheckins();
    };
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const queued = JSON.parse(localStorage.getItem("pending_checkins") || "[]");
    setPendingQueueLength(queued.length);
    if (navigator.onLine && queued.length > 0) {
      syncPendingCheckins();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [session.token]);

  async function syncPendingCheckins() {
    const queued = JSON.parse(localStorage.getItem("pending_checkins") || "[]");
    if (queued.length === 0) return;

    let remaining = [...queued];
    for (const q of queued) {
      try {
        await api.submitCheckin(session.token, q.payload);
        remaining = remaining.filter((r) => r.id !== q.id);
        localStorage.setItem("pending_checkins", JSON.stringify(remaining));
        setPendingQueueLength(remaining.length);
      } catch {
        break;
      }
    }
    loadHistory();
  }

  useEffect(() => {
    const SpeechRecognition =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    if (SpeechRecognition) {
      setSpeechSupported(true);
    }
    loadHistory();
  }, []);

  async function loadHistory() {
    try {
      const data = await api.checkinHistory(session.token);
      setHistory(data || []);
    } catch {
      // non-fatal
    }
  }

  function handleVoiceNote() {
    const SpeechRecognition =
      (window as unknown as Record<string, any>).SpeechRecognition ||
      (window as unknown as Record<string, any>).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setNote((prev) => (prev ? `${prev} ${transcript}` : transcript));
      };

      recognition.start();
    } catch {
      setIsListening(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setResult(null);
    setSubmitting(true);

    const payload = {
      mood: Number(mood),
      activity_level: Number(activity),
      notes: note,
      client_timestamp: new Date().toISOString(),
      timezone_offset_minutes: new Date().getTimezoneOffset(),
    };

    if (isOffline || !navigator.onLine) {
      const queued = JSON.parse(localStorage.getItem("pending_checkins") || "[]");
      queued.push({ id: Date.now(), payload });
      localStorage.setItem("pending_checkins", JSON.stringify(queued));
      setPendingQueueLength(queued.length);
      setNote("");
      setSubmitting(false);
      setResult({
        checkin_id: 0,
        checkin_time: new Date().toISOString(),
        anomalies_raised: [],
        queued: true,
      } as any);
      return;
    }

    try {
      const data = await api.submitCheckin(session.token, payload);
      setResult(data);
      setNote("");
      loadHistory();
    } catch (err: any) {
      setError(err.message || "Failed to submit check-in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function renderMoodIcon(val: number, size = 20) {
    const opt = MOOD_OPTIONS.find((m) => m.value === val);
    if (!opt) return null;
    const IconComp = opt.icon;
    return <IconComp size={size} color={opt.color} />;
  }

  function renderActivityIcon(val: number, size = 20) {
    const opt = ACTIVITY_OPTIONS.find((a) => a.value === val);
    if (!opt) return null;
    const IconComp = opt.icon;
    return <IconComp size={size} color={opt.color} />;
  }

  const firstName = session?.full_name ? session.full_name.split(" ")[0] : "Friend";
  const latestCheckin = history.length > 0 ? history[0] : null;

  return (
    <div className="container">
      <div className="elder-single-shell">
        {/* Ambient Offline Banner */}
        {(isOffline || !navigator.onLine) && (
          <div className="offline-status-banner" role="status">
            <WifiOff size={20} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div>
              <strong>You are currently offline.</strong> You can still fill out your check-in below. We will keep it safe and send it automatically when your internet reconnects.
            </div>
          </div>
        )}

        {/* Top Live Summary Banner & On-Demand Option Popups */}
        <div className="green-summary-card">
          <div className="green-summary-header">
            <span className="green-summary-title">Your check-in summary right now</span>
            <div className="summary-action-pills">
              <button
                type="button"
                className="summary-action-btn"
                onClick={() => setIsHistoryOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={isHistoryOpen}
              >
                <History size={15} aria-hidden="true" />
                <span>Your recent check-ins</span>
                {history.length > 0 && <span className="summary-action-count">{history.length}</span>}
              </button>
              <button
                type="button"
                className="summary-action-btn"
                onClick={() => setShowWatchConcept(true)}
                aria-haspopup="dialog"
                aria-expanded={showWatchConcept}
              >
                <Watch size={15} aria-hidden="true" />
                <span>Preview Watch</span>
              </button>
            </div>
          </div>

          <div className="green-summary-grid">
            <div className="green-summary-item">
              <div className="green-summary-icon" aria-hidden="true">
                <HeartHandshake size={18} />
              </div>
              <div>
                <div className="green-summary-label">Selected mood</div>
                <div className="green-summary-value">{formatMoodWord(mood)}</div>
              </div>
            </div>

            <div className="green-summary-item">
              <div className="green-summary-icon" aria-hidden="true">
                <Footprints size={18} />
              </div>
              <div>
                <div className="green-summary-label">Selected activity</div>
                <div className="green-summary-value">{formatActivityWord(activity)}</div>
              </div>
            </div>

            <div className="green-summary-item">
              <div className="green-summary-icon" aria-hidden="true">
                <CalendarHeart size={18} />
              </div>
              <div>
                <div className="green-summary-label">Last saved check-in</div>
                <div className="green-summary-value" style={{ fontSize: 14 }}>
                  {latestCheckin ? formatFriendlyDateTime(latestCheckin.checkin_time) : "First check-in"}
                </div>
              </div>
            </div>

            <div className="green-summary-item">
              <div className="green-summary-icon" aria-hidden="true">
                <CheckCircle2 size={18} />
              </div>
              <div>
                <div className="green-summary-label">Saved check-ins</div>
                <div className="green-summary-value" style={{ fontSize: 14 }}>
                  {history.length === 0 ? "None yet" : formatCountInWords(history.length, "entry", "entries")}
                </div>
              </div>
            </div>
          </div>
        </div>

        {pendingQueueLength > 0 && (
          <div className="offline-status-banner" role="status">
            <ActivityIcon size={18} style={{ flexShrink: 0 }} aria-hidden="true" />
            <div>
              <strong>
                {pendingQueueLength} pending check-in{pendingQueueLength > 1 ? "s" : ""}
              </strong>{" "}
              — Saved safely offline. They will be sent automatically once you reconnect.
            </div>
          </div>
        )}

        {/* Primary Daily Check-in Form */}
        <div className="card">
          <div style={{ marginBottom: 18 }}>
            <span className="role-badge" style={{ marginBottom: 8, display: "inline-block" }}>
              Daily Wellness Check-in
            </span>
            <h2 className="card-hero-heading">How are you feeling today?</h2>
            <p className="rating-hint">
              Pick a reaction for your mood and activity, {firstName}. Your care team is always here for you.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="stack" style={{ maxWidth: "100%", gap: 20 }}>
            {/* Mood Reaction Bar */}
            <div className="rating-section">
              <div className="reaction-header">
                <label id="mood-label">How is your mood today?</label>
                <span className="reaction-selected-badge">{formatMoodWord(mood)}</span>
              </div>
              <div className="reaction-dock" role="radiogroup" aria-labelledby="mood-label">
                {MOOD_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = mood === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={`${opt.value} - ${opt.label}`}
                      className={`reaction-btn ${isSelected ? "selected" : ""}`}
                      style={{ ["--reaction-color" as string]: opt.color }}
                      onClick={() => setMood(opt.value)}
                    >
                      <span className="reaction-circle" aria-hidden="true">
                        <Icon size={21} color={isSelected ? "#ffffff" : opt.color} />
                      </span>
                      <span className="reaction-label">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Activity Reaction Bar */}
            <div className="rating-section">
              <div className="reaction-header">
                <label id="activity-label">How active were you today?</label>
                <span className="reaction-selected-badge">{formatActivityWord(activity)}</span>
              </div>
              <div className="reaction-dock" role="radiogroup" aria-labelledby="activity-label">
                {ACTIVITY_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = activity === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={`${opt.value} - ${opt.label}`}
                      className={`reaction-btn ${isSelected ? "selected" : ""}`}
                      style={{ ["--reaction-color" as string]: opt.color }}
                      onClick={() => setActivity(opt.value)}
                    >
                      <span className="reaction-circle" aria-hidden="true">
                        <Icon size={21} color={isSelected ? "#ffffff" : opt.color} />
                      </span>
                      <span className="reaction-label">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Notes Input */}
            <div className="rating-section">
              <div className="voice-note-bar">
                <label htmlFor="checkin-note">Anything you'd like to share? (optional)</label>
                {speechSupported && (
                  <button
                    type="button"
                    className={`btn-voice ${isListening ? "listening" : ""}`}
                    onClick={handleVoiceNote}
                    title="Speak your note aloud"
                  >
                    <Mic size={15} aria-hidden="true" /> {isListening ? "Listening…" : "Speak a Note"}
                  </button>
                )}
              </div>
              <textarea
                id="checkin-note"
                rows={2}
                placeholder="For example: Went for a gentle walk, had tea in the garden, slept well..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                style={{ fontSize: 15, padding: "12px 14px", minHeight: 74 }}
              />
            </div>

            {error && (
              <div className="error" style={{ fontSize: 15 }}>
                {error}
              </div>
            )}

            <button type="submit" className="submit-btn-large" disabled={submitting}>
              {submitting ? "Saving Check-in…" : "Submit Check-in"}
            </button>
          </form>

          {result && (
            <div
              className={`checkin-success-banner ${(result as any).queued ? "queued" : ""}`}
              role="alert"
            >
              <div className="checkin-success-title">
                <CheckCircle2
                  size={24}
                  color={(result as any).queued ? "var(--medium)" : "var(--ok)"}
                />
                {(result as any).queued
                  ? "Check-in queued (offline)!"
                  : (result as any).updated
                  ? "Today's check-in updated!"
                  : "Check-in saved successfully!"}
              </div>
              {(result as any).queued ? (
                <div style={{ marginTop: 6, fontSize: 15 }}>
                  Your check-in is saved safely on this device and will send automatically when your internet returns.
                </div>
              ) : (result as any).updated ? (
                <div style={{ marginTop: 6, fontSize: 15 }}>
                  Your check-in for today has been updated. You can still adjust it anytime before 11:59 PM.
                </div>
              ) : (
                <div style={{ marginTop: 6, fontSize: 15 }}>
                  Thank you for sharing how you feel today! Have a calm and restful day.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Recent Check-ins Popup Modal */}
      {isHistoryOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recent-checkins-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsHistoryOpen(false);
          }}
        >
          <div className="modal-card modal-wide">
            <div className="modal-header">
              <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                <h2 id="recent-checkins-title" style={{ fontSize: 18, margin: 0 }}>
                  Your recent check-ins
                </h2>
                {history.length > 0 && (
                  <span className="role-badge" style={{ fontSize: 12 }}>
                    {formatCountInWords(history.length, "entry", "entries")}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="link-btn"
                onClick={() => setIsHistoryOpen(false)}
                aria-label="Close recent check-ins"
                autoFocus
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {history.length === 0 ? (
              <div className="empty-state">No check-ins saved yet.</div>
            ) : (
              <div className="modal-scroll-list">
                {history.map((h) => (
                  <div
                    key={h.checkin_id}
                    style={{
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: 14,
                      padding: "13px 15px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <div className="spread" style={{ flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 14, color: "var(--text)" }}>
                        {formatFriendlyDateTime(h.checkin_time)}
                      </strong>
                      <div className="row" style={{ gap: 12 }}>
                        <span className="row" style={{ gap: 5, fontSize: 14, fontWeight: 600 }}>
                          {renderMoodIcon(h.mood, 17)}
                          <span>{formatMoodWord(h.mood)}</span>
                        </span>
                        <span className="row" style={{ gap: 5, fontSize: 14, fontWeight: 600 }}>
                          {renderActivityIcon(h.activity_level, 17)}
                          <span>{formatActivityWord(h.activity_level)}</span>
                        </span>
                      </div>
                    </div>
                    {h.notes && (
                      <div
                        className="elder-quote-box"
                        style={{
                          padding: "9px 13px",
                          background: "#ffffff",
                          display: "flex",
                          gap: 6,
                          alignItems: "flex-start",
                        }}
                      >
                        <span className="elder-quote-mark" aria-hidden="true" style={{ fontSize: 18 }}>
                          “
                        </span>
                        <span style={{ fontSize: 14, color: "var(--text-secondary)" }}>{h.notes}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Smartwatch Companion Concept Modal */}
      {showWatchConcept && (
        <div
          className="watch-prototype-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Smartwatch Concept Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowWatchConcept(false);
          }}
        >
          <div className="watch-prototype-modal">
            <div className="spread">
              <strong style={{ fontSize: 16 }}>Smartwatch Concept</strong>
              <button
                type="button"
                className="link-btn"
                onClick={() => setShowWatchConcept(false)}
                aria-label="Close watch preview"
                autoFocus
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
              High-fidelity conceptual layout (non-functional wearable prototype).
            </p>
            <div className="watch-bezel" aria-hidden="true">
              <div className="watch-screen">
                <div style={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}>Baselium+ Watch</div>
                <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.25 }}>
                  How are you feeling today?
                </div>
                <div className="watch-chip-row">
                  <div className="watch-chip">
                    <SmilePlus size={18} />
                    <span>{formatMoodWord(mood)}</span>
                  </div>
                  <div className="watch-chip">
                    <Footprints size={18} />
                    <span>{formatActivityWord(activity)}</span>
                  </div>
                </div>
                <div
                  style={{
                    background: "var(--blush)",
                    color: "var(--blush-text)",
                    borderRadius: 999,
                    padding: "6px 14px",
                    fontSize: 12,
                    fontWeight: 700,
                    width: "100%",
                  }}
                >
                  Tap to Check In
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
