import { useState } from "react";
import { Eye, EyeOff, User, Lock, ShieldCheck } from "lucide-react";
import loginBg from "../assets/login-bg.jpg";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import "./Login.css";

// Static login credentials - no backend auth is wired up yet, so this is a
// hardcoded gate. Change these two values to update the login, or swap
// handleSubmit for a real API call later without touching the rest of the
// page.
const STATIC_USERNAME = "admin";
const STATIC_PASSWORD = "admin123";

// How long the "Welcome back" transition holds the screen before the app
// underneath actually swaps in - kept in one place so the JS timeout and
// the CSS animation duration in Login.css can't drift apart.
const WELCOME_DURATION_MS = 1700;
const WELCOME_DURATION_REDUCED_MS = 400;

function WelcomeTransition({ reduced }) {
  const letters = "CUE-TMS".split("");
  return (
    <div
      className={"login-welcome" + (reduced ? " login-welcome--static" : "")}
      style={{ animationDuration: `${reduced ? WELCOME_DURATION_REDUCED_MS : WELCOME_DURATION_MS}ms` }}
      role="status"
      aria-live="polite"
    >
      <div className="login-welcome__glow" aria-hidden="true" />
      <div className="login-welcome__scan" aria-hidden="true" />
      <div className="login-welcome__content">
        <span className="login-welcome__eyebrow">Welcome back</span>
        <h1 className="login-welcome__title">
          {letters.map((ch, i) => (
            <span key={i} className="login-welcome__letter" style={{ animationDelay: `${i * 55}ms` }}>
              {ch}
            </span>
          ))}
        </h1>
        <span className="login-welcome__sub">Transport Management System</span>
        <div className="login-welcome__bar">
          <span className="login-welcome__bar-fill" />
        </div>
      </div>
    </div>
  );
}

function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const handleSubmit = (e) => {
    e.preventDefault();

    if (!username.trim() || !password.trim()) {
      setError("Please enter both username and password.");
      return;
    }

    setError("");
    setSubmitting(true);

    // Small delay so the button's "Signing in..." state is visible - there's
    // no real network call here since credentials are static for now.
    setTimeout(() => {
      if (username.trim() === STATIC_USERNAME && password === STATIC_PASSWORD) {
        // Hold on a "Welcome back" transition before actually handing off
        // to the authenticated app - onLoginSuccess() is what flips App.jsx
        // over to the dashboard, so it's deliberately delayed until the
        // transition has had time to play out (shortened when the user
        // prefers reduced motion, never skipped outright so the flow still
        // feels intentional either way).
        setShowWelcome(true);
        setTimeout(onLoginSuccess, reducedMotion ? WELCOME_DURATION_REDUCED_MS : WELCOME_DURATION_MS);
      } else {
        setError("Invalid username or password.");
        setSubmitting(false);
      }
    }, 350);
  };

  return (
    <div className="login-page">
      {/* Left visual panel - the flag/soldiers photo the user supplied,
          used as a full-bleed background rather than an animated blob
          scene. The login form itself now lives entirely in the right
          panel. */}
      <div className="login-visual" aria-hidden="true">
        <img src={loginBg} alt="" className="login-visual__img" />
        <div className="login-visual__scrim" />
        <div className="login-visual__caption">
          <span className="login-visual__caption-title">CUE-TMS</span>
          <span className="login-visual__caption-sub">Transport Management System</span>
        </div>
      </div>

      <div className="login-panel">
        <div className="login-card">
          <div className="login-emblem">
            <ShieldCheck size={32} />
          </div>
          <h1 className="login-title">CUE-TMS</h1>
          <p className="login-subtitle">Transport Management System</p>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="login-field">
              <User size={16} className="login-field-icon" />
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
              />
            </div>

            <div className="login-field">
              <Lock size={16} className="login-field-icon" />
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
              <button
                type="button"
                className="login-toggle-password"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {error && <div className="login-error">{error}</div>}

            <button type="submit" className="login-submit" disabled={submitting}>
              {submitting ? "Signing in..." : "Login"}
            </button>
          </form>

          <p className="login-footer">Authorised Personnel Only</p>
        </div>
      </div>

      {showWelcome && <WelcomeTransition reduced={reducedMotion} />}
    </div>
  );
}

export default Login;
