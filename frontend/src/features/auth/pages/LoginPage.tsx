import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../../../shared/api/client";
import { useAuth } from "../auth.context";
import {
  HeartPulse,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  KeyRound,
  SmilePlus,
  Bell,
  ShieldCheck,
} from "lucide-react";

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

  return (
    <div className="auth-page">
      <div className="auth-desktop-grid">
        {/* Left Welcoming Panel for Desktop */}
        <div className="auth-welcome-panel">
          <div>
            <div className="row" style={{ gap: 10, marginBottom: 24 }}>
              <span
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: "rgba(255,255,255,0.18)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <HeartPulse size={22} />
              </span>
              <strong style={{ fontSize: 20 }}>Baselium+</strong>
            </div>
            <h2>Warm, simple daily wellness check-ins for seniors & caregivers.</h2>
            <p>
              Designed for seniors, caregivers, and families to share how each day feels in plain, friendly words.
            </p>

            <div className="auth-feature-list">
              <div className="auth-feature-item">
                <SmilePlus size={19} />
                <span>Easy picture-and-word daily check-ins</span>
              </div>
              <div className="auth-feature-item">
                <Bell size={19} />
                <span>Gentle early alerts when routines change</span>
              </div>
              <div className="auth-feature-item">
                <ShieldCheck size={19} />
                <span>Peace-of-mind updates for family members</span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.9, marginTop: 24 }}>
            Baselium+: Gentle daily care, built around your loved ones.
          </div>
        </div>

        {/* Right Login Form Card */}
        <div className="auth-card">
          <div className="auth-brand">
            <div className="auth-brand-logo">
              <HeartPulse size={28} />
            </div>
            <h1>Welcome back to Baselium+</h1>
            <p>Sign in to check in or care for your loved ones</p>
          </div>

          <form className="stack" onSubmit={handleSubmit} style={{ gap: 16 }}>
            <div>
              <label htmlFor="login-email">Email Address</label>
              <div className="input-icon-wrapper">
                <span className="input-icon-prefix">
                  <Mail size={16} />
                </span>
                <input
                  id="login-email"
                  type="email"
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
                <span className="input-icon-prefix">
                  <Lock size={16} />
                </span>
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  className="input-with-prefix"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  style={{ paddingRight: 42 }}
                />
                <button
                  type="button"
                  className="btn-eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="error" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="submit-btn-large" disabled={loading}>
              {loading ? "Signing in…" : "Log In"}
            </button>
          </form>

          {/* 1-Click Demo Credentials Helper */}
          <div className="demo-creds-box">
            <div className="demo-creds-title">
              <KeyRound size={14} /> Try a sample account:
            </div>
            <div className="demo-creds-buttons">
              <button type="button" className="btn-demo-tag" onClick={() => fillDemo("elder1@test.com")}>
                Senior
              </button>
              <button type="button" className="btn-demo-tag" onClick={() => fillDemo("caregiver1@test.com")}>
                Caregiver
              </button>
              <button type="button" className="btn-demo-tag" onClick={() => fillDemo("family1@test.com")}>
                Family
              </button>
              <button type="button" className="btn-demo-tag" onClick={() => fillDemo("admin1@test.com")}>
                Admin
              </button>
            </div>
          </div>

          <p className="muted" style={{ marginTop: 22, textAlign: "center", fontSize: 14 }}>
            New to Baselium+?{" "}
            <Link to="/signup" style={{ fontWeight: 700, color: "var(--primary)", textDecoration: "none" }}>
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
