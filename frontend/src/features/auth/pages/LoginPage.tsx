import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../../shared/api/client";
import { useAuth } from "../auth.context";
import { AuthShell } from "../components/AuthShell";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  KeyRound,
  SmilePlus,
  Bell,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";

const DEMO_ACCOUNTS = [
  { label: "Senior", email: "elder1@test.com" },
  { label: "Caregiver", email: "caregiver1@test.com" },
  { label: "Family", email: "family1@test.com" },
  { label: "Admin", email: "admin1@test.com" },
] as const;

const LOGIN_FEATURES = [
  {
    icon: SmilePlus,
    title: "Calm daily check-ins",
    desc: "Quick mood and activity reactions designed for everyday comfort.",
  },
  {
    icon: Bell,
    title: "Early routine alerts",
    desc: "Timely notifications help caregivers follow up before small changes grow.",
  },
  {
    icon: ShieldCheck,
    title: "Reassurance without intrusion",
    desc: "Family members receive clear peace-of-mind updates while privacy stays intact.",
  },
];

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await api.login({ email, password });
      login(data);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Invalid credentials. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoEmail: string) {
    setEmail(demoEmail);
    setPassword("secret123");
    setError("");
  }

  const activeDemo = DEMO_ACCOUNTS.find((d) => d.email === email);

  return (
    <AuthShell
      mode="login"
      headline="Welcome back"
      description="Sign in to check in or stay connected with your care circle."
      panelTitle="Calm daily wellness tracking for seniors and care teams."
      panelSubtitle="One shared workspace for daily check-ins, caregiver triage, and family peace of mind."
      features={LOGIN_FEATURES}
    >
      <form className="stack" onSubmit={handleSubmit} style={{ gap: 16 }}>
        <div>
          <label htmlFor="login-email">Email address</label>
          <div className="input-icon-wrapper">
            <span className="input-icon-prefix" aria-hidden="true">
              <Mail size={16} />
            </span>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              className="input-with-prefix"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <label htmlFor="login-password">Password</label>
          <div className="input-icon-wrapper">
            <span className="input-icon-prefix" aria-hidden="true">
              <Lock size={16} />
            </span>
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              className="input-with-prefix"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{ paddingRight: 52 }}
            />
            <button
              type="button"
              className="btn-eye-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="auth-error-alert" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="submit-btn-large" disabled={loading}>
          <span>{loading ? "Signing in…" : "Log in"}</span>
          {!loading && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>

      <div className="demo-creds-box">
        <div className="demo-creds-title">
          <span className="demo-creds-title-left">
            <KeyRound size={13} aria-hidden="true" />
            <span>Quick demo fill</span>
          </span>
          {activeDemo && (
            <span style={{ color: "var(--primary-dark)", textTransform: "none", letterSpacing: 0 }}>
              {activeDemo.label} selected
            </span>
          )}
        </div>
        <div className="demo-creds-buttons">
          {DEMO_ACCOUNTS.map((demo) => (
            <button
              key={demo.email}
              type="button"
              className={`btn-demo-tag ${email === demo.email ? "active" : ""}`}
              onClick={() => fillDemo(demo.email)}
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
