import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../../shared/api/client";
import { useAuth } from "../auth.context";
import { AuthShell } from "../components/AuthShell";
import type { ApiPayload } from "../../../shared/types/models";
import {
  Mail,
  Lock,
  User,
  Users,
  Eye,
  EyeOff,
  AlertCircle,
  HeartHandshake,
  Stethoscope,
  SmilePlus,
  Bell,
  ShieldCheck,
  ArrowRight,
  Check,
} from "lucide-react";

const SIGNUP_FEATURES = [
  {
    icon: SmilePlus,
    title: "Built for every reading level",
    desc: "Plain words, high contrast, and clear reactions instead of noisy scores.",
  },
  {
    icon: Bell,
    title: "Stay ahead of routine shifts",
    desc: "Spot unusual mood or activity dips early with actionable alerts.",
  },
  {
    icon: ShieldCheck,
    title: "Invite family anytime",
    desc: "Grant read-only family peace-of-mind access whenever you are ready.",
  },
];

export default function Signup() {
  const [role, setRole] = useState<"elder" | "caregiver">("elder");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [relationship, setRelationship] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload: ApiPayload = { email, password, role, full_name: fullName };
      if (role === "caregiver") payload.relationship = relationship;
      const data = await api.signup(payload);
      login(data);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Failed to create account. Please check your information.");
    } finally {
      setLoading(false);
    }
  }

  const passwordLongEnough = password.length >= 8;

  return (
    <AuthShell
      mode="signup"
      headline="Create your account"
      description="Get started in under a minute as a senior or caregiver."
      panelTitle="Simple wellness check-ins, ready in under a minute."
      panelSubtitle="Choose the role that fits you best to set up your Baselium+ workspace."
      features={SIGNUP_FEATURES}
    >
      <form className="stack" onSubmit={handleSubmit} style={{ gap: 12 }}>
        <div>
          <label id="role-select-label">Account role</label>
          <div className="role-card-grid" role="radiogroup" aria-labelledby="role-select-label">
            <button
              type="button"
              role="radio"
              aria-checked={role === "elder"}
              className={`role-card ${role === "elder" ? "selected" : ""}`}
              onClick={() => setRole("elder")}
            >
              <div className="role-card-icon" aria-hidden="true">
                <HeartHandshake size={18} />
              </div>
              <div>
                <div className="role-card-title">Senior</div>
                <div className="role-card-desc">Daily check-ins</div>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={role === "caregiver"}
              className={`role-card ${role === "caregiver" ? "selected" : ""}`}
              onClick={() => setRole("caregiver")}
            >
              <div className="role-card-icon" aria-hidden="true">
                <Stethoscope size={18} />
              </div>
              <div>
                <div className="role-card-title">Caregiver</div>
                <div className="role-card-desc">Support & triage</div>
              </div>
            </button>
          </div>
        </div>

        <div className="auth-field-row">
          <div>
            <label htmlFor="signup-name">Full name</label>
            <div className="input-icon-wrapper">
              <span className="input-icon-prefix" aria-hidden="true">
                <User size={16} />
              </span>
              <input
                id="signup-name"
                name="full_name"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                className="input-with-prefix"
                placeholder="Jane Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="signup-email">Email address</label>
            <div className="input-icon-wrapper">
              <span className="input-icon-prefix" aria-hidden="true">
                <Mail size={16} />
              </span>
              <input
                id="signup-email"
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
        </div>

        <div className={role === "caregiver" ? "auth-field-row" : undefined}>
          <div>
            <label htmlFor="signup-password">Password</label>
            <div className="input-icon-wrapper">
              <span className="input-icon-prefix" aria-hidden="true">
                <Lock size={16} />
              </span>
              <input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                enterKeyHint={role === "caregiver" ? "next" : "done"}
                className="input-with-prefix"
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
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
            <span className={`auth-field-hint ${passwordLongEnough ? "valid" : ""}`}>
              <Check size={13} aria-hidden="true" />
              <span>At least 8 characters</span>
            </span>
          </div>

          {role === "caregiver" && (
            <div>
              <label htmlFor="signup-rel">Relationship (optional)</label>
              <div className="input-icon-wrapper">
                <span className="input-icon-prefix" aria-hidden="true">
                  <Users size={16} />
                </span>
                <input
                  id="signup-rel"
                  name="relationship"
                  enterKeyHint="done"
                  className="input-with-prefix"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="e.g. daughter, nurse"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="auth-error-alert" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" className="submit-btn-large" disabled={loading}>
          <span>{loading ? "Creating account…" : "Create account"}</span>
          {!loading && <ArrowRight size={17} aria-hidden="true" />}
        </button>
      </form>
    </AuthShell>
  );
}
