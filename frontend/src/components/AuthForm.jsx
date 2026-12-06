import { useEffect, useState } from "react";
import AuthField from "./AuthField.jsx";
import { translate } from "../i18n.js";

export default function AuthForm({
  mode,
  onModeChange,
  language,
  onLanguageToggle,
  theme,
  onThemeToggle,
  onSubmit,
  onGoogleSignIn,
  error,
  loading
}) {
  const [values, setValues] = useState({
    username: "",
    email: "",
    identity: "",
    password: "",
    confirmPassword: "",
    role: "customer",
    serviceType: "",
    city: "",
    inviteCode: "",
    document: null
  });
  const [showPassword, setShowPassword] = useState(false);
  const isSignUp = mode === "signup";
  const t = (key) => translate(language, key);
  const passwordChecks = {
    length: values.password.length >= 8,
    case: /[a-z]/.test(values.password) && /[A-Z]/.test(values.password),
    number: /\d/.test(values.password),
    symbol: /[^A-Za-z0-9]/.test(values.password)
  };
  const passwordScore = values.password
    ? Object.values(passwordChecks).filter(Boolean).length
    : 0;
  const passwordStrength = ["", "Weak", "Fair", "Good", "Strong"][passwordScore];

  useEffect(() => {
    setValues({
      username: "",
      email: "",
      identity: "",
      password: "",
      confirmPassword: "",
      role: "customer",
      serviceType: "",
      city: "",
      inviteCode: "",
      document: null
    });
  }, [mode]);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (isSignUp && values.password !== values.confirmPassword) {
      onSubmit({ error: "Your passwords don't match." });
      return;
    }

    onSubmit(isSignUp
      ? {
          username: values.username,
          email: values.email,
          password: values.password,
          role: values.role,
          serviceType: values.serviceType,
          city: values.city,
          inviteCode: values.inviteCode,
          document: values.document
        }
      : { identity: values.identity, password: values.password });
  }

  const passwordAdornment = (
    <button
      className="password-toggle"
      type="button"
      onClick={() => setShowPassword((visible) => !visible)}
      aria-label={t(showPassword ? "Hide password" : "Show password")}
    >
      {t(showPassword ? "Hide password" : "Show password")}
    </button>
  );

  return (
    <section className="form-panel" aria-labelledby="form-title">
      <button
        className="theme-toggle"
        type="button"
        onClick={onThemeToggle}
        aria-label={`Switch to ${t(theme === "light" ? "Dark mode" : "Light mode")}`}
      >
        <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
        {t(theme === "light" ? "Dark mode" : "Light mode")}
      </button>
      <button className="language-toggle auth-language-toggle" type="button" onClick={onLanguageToggle} aria-label={t("Switch language")}>
        {language === "en" ? "اردو" : "English"}
      </button>
      <div className="auth-mode-tabs" role="tablist" aria-label={t("Account access")}>
        <button
          type="button"
          role="tab"
          aria-selected={isSignUp}
          className={isSignUp ? "active" : ""}
          onClick={() => onModeChange("signup")}
        >
          {t("Create account")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isSignUp}
          className={!isSignUp ? "active" : ""}
          onClick={() => onModeChange("login")}
        >
          {t("Sign in")}
        </button>
      </div>
      <div className="form-heading">
        <p className="eyebrow">{t(isSignUp ? "WELCOME TO SAHULAT" : "GOOD TO HAVE YOU BACK")}</p>
        <h1 id="form-title">{t(isSignUp ? "Create your account" : "Welcome back")}</h1>
        <p className="form-subtitle">
          {isSignUp
            ? t("Book trusted services and manage everything in one place.")
            : t("Sign in to continue to your Sahulat dashboard.")}
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate={false}>
        {isSignUp ? (
          <>
            <AuthField
              id="username"
              label={t("Username")}
              value={values.username}
              onChange={updateField}
              placeholder={t("Choose a username")}
              autoComplete="username"
              minLength={2}
            />
            <AuthField
              id="email"
              label={t("Email address")}
              type="email"
              value={values.email}
              onChange={updateField}
              placeholder="you@example.com"
              autoComplete="email"
            />
            <div className="field">
              <label htmlFor="role">{t("I want to join as")}</label>
              <select
                id="role"
                name="role"
                value={values.role}
                onChange={updateField}
              >
                <option value="customer">{t("Customer")}</option>
                <option value="provider">{t("Service provider")}</option>
                <option value="admin">{t("Admin")}</option>
              </select>
            </div>
            {values.role === "provider" && (
              <>
                <AuthField
                  id="serviceType"
                  label={t("Primary service")}
                  value={values.serviceType}
                  onChange={updateField}
                  placeholder="Plumbing, health, tutoring..."
                  required
                />
                <AuthField
                  id="city"
                  label={t("City")}
                  value={values.city}
                  onChange={updateField}
                  placeholder="Your city"
                  required
                />
                <div className="field">
                  <label htmlFor="document">Verification document</label>
                  <input
                    id="document"
                    name="document"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={(event) =>
                      setValues((current) => ({
                        ...current,
                        document: event.target.files?.[0] || null
                      }))
                    }
                    required
                  />
                  <small>PDF, JPG or PNG · up to 5 MB</small>
                </div>
              </>
            )}
            {values.role === "admin" && (
              <AuthField
                id="inviteCode"
                label="Admin invite code"
                type="password"
                value={values.inviteCode}
                onChange={updateField}
                placeholder="Enter invite code"
              />
            )}
          </>
        ) : (
          <AuthField
            id="identity"
            label={t("Username or email")}
            value={values.identity}
            onChange={updateField}
            placeholder="Your username or email"
            autoComplete="username"
          />
        )}

        <AuthField
          id="password"
          label={t("Password")}
          type={showPassword ? "text" : "password"}
          value={values.password}
          onChange={updateField}
          placeholder={isSignUp ? "At least 8 characters" : "Enter your password"}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          minLength={isSignUp ? 8 : undefined}
          endAdornment={passwordAdornment}
        />

        {isSignUp && values.password && (
          <div className="password-strength" aria-live="polite">
            <div className="strength-bars" aria-hidden="true">
              {[1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className={level <= passwordScore ? `active strength-${passwordScore}` : ""}
                />
              ))}
            </div>
            <p className={`strength-label strength-${passwordScore}`}>
              Password strength: <strong>{passwordStrength}</strong>
            </p>
          </div>
        )}

        {isSignUp && (
          <AuthField
            id="confirmPassword"
            label={t("Confirm password")}
            type={showPassword ? "text" : "password"}
            value={values.confirmPassword}
            onChange={updateField}
            placeholder="Enter your password again"
            autoComplete="new-password"
            minLength={8}
          />
        )}

        {error && (
          <p className="form-error" role="alert">
            <span aria-hidden="true">!</span>
            {error}
          </p>
        )}

        <button
          className="google-button"
          type="button"
          onClick={onGoogleSignIn}
          disabled={loading}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.24-.2-1.78H12v3.4h5.52a4.73 4.73 0 0 1-2.05 3.1v2.44h3.31c1.94-1.79 2.82-4.42 2.82-7.16Z"/>
            <path fill="#34A853" d="M12 22c2.76 0 5.08-.91 6.78-2.47l-3.31-2.44c-.92.62-2.1.99-3.47.99-2.66 0-4.92-1.8-5.73-4.22H2.87v2.52A10.22 10.22 0 0 0 12 22Z"/>
            <path fill="#FBBC05" d="M6.27 13.86A6.12 6.12 0 0 1 5.94 12c0-.65.12-1.28.33-1.86V7.62H2.87A10 10 0 0 0 2 12c0 1.6.38 3.12 1.06 4.38l3.21-2.52Z"/>
            <path fill="#EA4335" d="M12 5.92c1.5 0 2.84.52 3.9 1.54l2.91-2.91A9.78 9.78 0 0 0 12 2a10.22 10.22 0 0 0-9.13 5.62l3.4 2.52C7.08 7.72 9.34 5.92 12 5.92Z"/>
          </svg>
          {t("Continue with Google")}
        </button>

        <div className="auth-divider" aria-hidden="true">
          <span>or</span>
        </div>

        <button className="submit-button" type="submit" disabled={loading}>
          {loading ? (
            <>
              <span className="loading-spinner" aria-hidden="true" />
              <span className="loading-text">
                {isSignUp ? "Creating account…" : "Signing in…"}
              </span>
            </>
          ) : (
            <>
              {t(isSignUp ? "Create account" : "Sign in")}
              <span aria-hidden="true">↗</span>
            </>
          )}
        </button>
      </form>

      <p className="switch-mode">
        {t(isSignUp ? "Already have an account?" : "New around here?")}
        <button
          type="button"
          onClick={() => onModeChange(isSignUp ? "login" : "signup")}
        >
          {t(isSignUp ? "Sign in" : "Create an account")}
        </button>
      </p>

      <p className="terms">
        By continuing, you agree to our <a href="#terms">Terms</a> and{" "}
        <a href="#privacy">Privacy Policy</a>.
      </p>
    </section>
  );
}
