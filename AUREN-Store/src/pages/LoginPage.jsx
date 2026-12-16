/**
 * =========================================================
 * src/pages/LoginPage.jsx (route: /login)
 * Sign in, create-account, and 3-step Forgot Password (OTP).
 * =========================================================
 */
import React, { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";
import {
  requestPasswordResetApi,
  resetPasswordApi,
  verifyResetCodeApi
} from "../services/api";
import {
  AVATAR_ALLOWED_TYPES,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  getPasswordChecks,
  isValidEmail,
  isValidName,
  isValidPassword,
  normalizeName,
  processAvatarFile
} from "../utils/validators";
import { ArrowIcon, UserIcon } from "../components/Icons";
import "./LoginPage.css";

/** Accept only internal paths such as "/checkout". Blocks "//evil.com" and "https://...". */
function getSafeRedirect(state) {
  const from = state?.from;
  return typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : "/";
}

const VALID_MODES = new Set(["login", "register", "forgot"]);

export default function LoginPage() {
  const { login, register, isAuthenticated } = useAuth();
  const { lang, t } = useSettings();
  const isAr = lang === "ar";
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  // mode: "login" | "register" | "forgot" (synced with ?mode= in URL for browser Back/Forward)
  const rawMode = searchParams.get("mode");
  const mode = VALID_MODES.has(rawMode) ? rawMode : "login";

  // forgotStep: 1 (email) | 2 (6-digit OTP) | 3 (new password)
  const [forgotStep, setForgotStep] = useState(1);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resendTimer, setResendTimer] = useState(0);

  const [avatar, setAvatar] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  const isRegister = mode === "register";
  const isForgot = mode === "forgot";

  usePageTitle(
    isForgot
      ? isAr
        ? "استعادة كلمة المرور"
        : "Reset Password"
      : isRegister
        ? t.registerTitle
        : t.loginTitle
  );

  // Countdown timer for resending OTP
  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setTimeout(() => setResendTimer((sec) => sec - 1), 1000);
    return () => clearTimeout(id);
  }, [resendTimer]);

  const redirectTo = getSafeRedirect(location.state);
  if (isAuthenticated) return <Navigate to={redirectTo} replace />;

  const pwChecks = getPasswordChecks(password);
  const nameInitial = normalizeName(name).charAt(0).toUpperCase();
  const needsStrongPassword = isRegister || (isForgot && forgotStep === 3);

  const validateField = (field, value, currentPassword = password) => {
    if (field === "name" && isRegister) {
      if (!normalizeName(value)) return t.authErrName;
      if (!isValidName(value)) return t.authErrNameInvalid;
      return "";
    }

    if (field === "email") {
      return isValidEmail(value) ? "" : t.authErrEmail;
    }

    if (field === "otp" && isForgot && forgotStep === 2) {
      return /^\d{6}$/.test(String(value).trim())
        ? ""
        : isAr
          ? "أدخل كود التحقق المكون من 6 أرقام."
          : "Enter the 6-digit verification code.";
    }

    if (field === "password") {
      if (!value) return t.authErrPasswordRequired;
      const checks = getPasswordChecks(value);
      if (checks.hasInvalidChars) return t.authErrPasswordEnglish;
      if (needsStrongPassword && !isValidPassword(value)) return t.authErrPasswordRules;
      return "";
    }

    if (field === "confirmPassword" && needsStrongPassword) {
      if (!value || value !== currentPassword) return t.authErrConfirmPassword;
      return "";
    }

    return "";
  };

  const handleBlur = (field, value) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setFieldErrors((prev) => ({ ...prev, [field]: validateField(field, value) }));
  };

  const handleNameChange = (value) => {
    setName(value);
    setServerError("");
    if (touched.name) {
      setFieldErrors((prev) => ({ ...prev, name: validateField("name", value) }));
    }
  };

  const handleEmailChange = (value) => {
    setEmail(value);
    setServerError("");
    if (touched.email) {
      setFieldErrors((prev) => ({ ...prev, email: validateField("email", value) }));
    }
  };

  const handleOtpChange = (value) => {
    const digitsOnly = value.replace(/\D/g, "").slice(0, 6);
    setOtpCode(digitsOnly);
    setServerError("");
    if (touched.otp) {
      setFieldErrors((prev) => ({ ...prev, otp: validateField("otp", digitsOnly) }));
    }
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    setServerError("");
    const checks = getPasswordChecks(value);

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (checks.hasInvalidChars) {
        next.password = t.authErrPasswordEnglish;
      } else if (touched.password) {
        next.password = validateField("password", value);
      } else {
        next.password = "";
      }

      if (needsStrongPassword && touched.confirmPassword) {
        next.confirmPassword = validateField("confirmPassword", confirmPassword, value);
      }
      return next;
    });
  };

  const handleConfirmChange = (value) => {
    setConfirmPassword(value);
    setServerError("");
    if (touched.confirmPassword) {
      setFieldErrors((prev) => ({
        ...prev,
        confirmPassword: validateField("confirmPassword", value, password)
      }));
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const resized = await processAvatarFile(file);
      setAvatar(resized);
      setFieldErrors((prev) => ({ ...prev, avatar: "" }));
    } catch (err) {
      const msg =
        err?.message === "tooLarge"
          ? t.avatarErrSize
          : err?.message === "invalidType"
            ? t.avatarErrType
            : t.avatarErrLoad;
      setFieldErrors((prev) => ({ ...prev, avatar: msg }));
    }
  };

  const handleRemoveAvatar = () => {
    setAvatar(null);
    setFieldErrors((prev) => ({ ...prev, avatar: "" }));
  };

  const resetFormState = (nextMode, { preserveMessage = false } = {}) => {
    const targetMode = VALID_MODES.has(nextMode) ? nextMode : "login";
    if (targetMode === "login") {
      setSearchParams({});
    } else {
      setSearchParams({ mode: targetMode });
    }

    setForgotStep(1);
    setPassword("");
    setConfirmPassword("");
    setOtpCode("");
    setResetToken("");
    setResendTimer(0);
    setAvatar(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setServerError("");
    if (!preserveMessage) setStatusMessage("");
    setFieldErrors({});
    setTouched({});
  };

  const handleResendOtp = async () => {
    if (loading || resendTimer > 0) return;
    setServerError("");
    setLoading(true);
    try {
      await requestPasswordResetApi({ email, lang });
      setResendTimer(60);
      setStatusMessage(
        isAr
          ? "تم إعادة إرسال كود التحقق إلى بريدك الإلكتروني."
          : "A new verification code has been sent to your email."
      );
    } catch (err) {
      setServerError(
        err?.status === 429
          ? isAr
            ? "تم تجاوز عدد المحاولات المسموح بها، حاول بعد قليل."
            : "Too many requests. Please wait a moment and try again."
          : t.authErrGeneric
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    // ---------- FORGOT PASSWORD FLOW (3 STEPS) ----------
    if (isForgot) {
      if (forgotStep === 1) {
        const emailErr = validateField("email", email);
        setTouched({ email: true });
        setFieldErrors({ email: emailErr });
        if (emailErr) return;

        setServerError("");
        setLoading(true);
        try {
          await requestPasswordResetApi({ email, lang });
          setForgotStep(2);
          setResendTimer(60);
          setStatusMessage(
            isAr
              ? "إذا كان البريد الإلكتروني مسجلاً لدينا، فقد أرسلنا إليه كود تحقق من 6 أرقام."
              : "If this email is registered, we have sent a 6-digit verification code to it."
          );
          setFieldErrors({});
          setTouched({});
        } catch (err) {
          setServerError(
            err?.status === 429
              ? isAr
                ? "تم تجاوز عدد المحاولات، حاول بعد قليل."
                : "Too many requests. Please try again later."
              : t.authErrGeneric
          );
        } finally {
          setLoading(false);
        }
        return;
      }

      if (forgotStep === 2) {
        const otpErr = validateField("otp", otpCode);
        setTouched({ otp: true });
        setFieldErrors({ otp: otpErr });
        if (otpErr) return;

        setServerError("");
        setLoading(true);
        try {
          const res = await verifyResetCodeApi({ email, code: otpCode });
          if (!res?.resetToken) throw new Error("MISSING_RESET_TOKEN");
          setResetToken(res.resetToken);
          setForgotStep(3);
          setStatusMessage(
            isAr
              ? "تم التحقق من الكود بنجاح. أدخل كلمة المرور الجديدة."
              : "Code verified. Choose your new password."
          );
          setPassword("");
          setConfirmPassword("");
          setFieldErrors({});
          setTouched({});
        } catch (err) {
          if (err?.status === 400) {
            setServerError(isAr ? "كود التحقق غير صحيح." : "Incorrect verification code.");
          } else if (err?.status === 410) {
            setServerError(
              isAr
                ? "انتهت صلاحية الكود، اطلب كوداً جديداً."
                : "This code has expired. Please request a new one."
            );
          } else if (err?.status === 429) {
            setServerError(
              isAr
                ? "محاولات خاطئة كثيرة، اطلب كوداً جديداً لاحقاً."
                : "Too many failed attempts. Please try again later."
            );
          } else {
            setServerError(t.authErrGeneric);
          }
        } finally {
          setLoading(false);
        }
        return;
      }

      if (forgotStep === 3) {
        const pwErr = validateField("password", password);
        const confirmErr = validateField("confirmPassword", confirmPassword, password);
        setTouched({ password: true, confirmPassword: true });
        setFieldErrors({ password: pwErr, confirmPassword: confirmErr });
        if (pwErr || confirmErr) return;

        setServerError("");
        setLoading(true);
        try {
          await resetPasswordApi({ email, resetToken, newPassword: password });
          resetFormState("login", { preserveMessage: true });
          setStatusMessage(
            isAr
              ? "تم تغيير كلمة المرور بنجاح! يمكنك تسجيل الدخول الآن."
              : "Password updated successfully! You can sign in now."
          );
        } catch (err) {
          if (err?.status === 400 || err?.status === 410) {
            setServerError(
              isAr
                ? "انتهت صلاحية جلسة الاستعادة، يرجى البدء من جديد."
                : "Reset session expired. Please start again."
            );
          } else {
            setServerError(t.authErrGeneric);
          }
        } finally {
          setLoading(false);
        }
        return;
      }
    }

    // ---------- LOGIN / REGISTER FLOW ----------
    const nextErrors = {
      email: validateField("email", email),
      password: validateField("password", password)
    };
    const nextTouched = { email: true, password: true };

    if (isRegister) {
      nextErrors.name = validateField("name", name);
      nextErrors.confirmPassword = validateField("confirmPassword", confirmPassword, password);
      nextTouched.name = true;
      nextTouched.confirmPassword = true;
    }

    setTouched((prev) => ({ ...prev, ...nextTouched }));
    setFieldErrors((prev) => ({ ...prev, ...nextErrors }));

    if (Object.values(nextErrors).some(Boolean)) {
      setServerError("");
      return;
    }

    setServerError("");
    setStatusMessage("");
    setLoading(true);
    try {
      if (isRegister) await register(name, email, password, avatar);
      else await login(email, password);
    } catch (err) {
      if (err?.status === 401) setServerError(t.authErrInvalid);
      else if (err?.status === 409) setServerError(t.authErrEmailTaken);
      else setServerError(t.authErrGeneric);
      setLoading(false);
    }
  };

  const passwordRules = [
    { key: "length", label: t.pwRuleLength, met: pwChecks.minLength, fail: false },
    {
      key: "english",
      label: t.pwRuleEnglish,
      met: pwChecks.englishOnly,
      fail: pwChecks.hasInvalidChars
    },
    { key: "upper", label: t.pwRuleUpper, met: pwChecks.hasUpper, fail: false },
    { key: "lower", label: t.pwRuleLower, met: pwChecks.hasLower, fail: false },
    { key: "number", label: t.pwRuleNumber, met: pwChecks.hasNumber, fail: false }
  ];

  const headingTitle = isForgot
    ? isAr
      ? "استعادة كلمة المرور"
      : "Reset Password"
    : isRegister
      ? t.registerTitle
      : t.loginTitle;

  const headingSub = isForgot
    ? forgotStep === 1
      ? isAr
        ? "أدخل بريدك الإلكتروني وسنرسل لك كود تحقق من 6 أرقام."
        : "Enter your email and we'll send you a 6-digit verification code."
      : forgotStep === 2
        ? isAr
          ? `أدخل الكود المرسل إلى ${email}`
          : `Enter the 6-digit code sent to ${email}`
        : isAr
          ? "اختر كلمة مرور جديدة قوية لحسابك."
          : "Choose a strong new password for your account."
    : isRegister
      ? t.registerSub
      : t.loginSub;

  const submitLabel = isForgot
    ? forgotStep === 1
      ? loading
        ? isAr
          ? "جاري الإرسال…"
          : "Sending…"
        : isAr
          ? "إرسال كود التحقق"
          : "Send verification code"
      : forgotStep === 2
        ? loading
          ? isAr
            ? "جاري التحقق…"
            : "Verifying…"
          : isAr
            ? "تحقق من الكود"
            : "Verify code"
        : loading
          ? isAr
            ? "جاري الحفظ…"
            : "Updating…"
          : isAr
            ? "تغيير كلمة المرور"
            : "Reset password"
    : loading
      ? isRegister
        ? t.creatingAcc
        : t.signingIn
      : isRegister
        ? t.createAcc
        : t.signIn;

  return (
    <section className="section-pad page-offset auth-section">
      <div className="container">
        <div className="row justify-content-center">
          <div className="col-lg-5 col-md-8">
            <div className="auren-card auth-card">
              <span className="eyebrow eyebrow-left">{t.brand}</span>
              <h1 className="sec-title auth-title">{headingTitle}</h1>
              <p className="sec-desc mb-4">{headingSub}</p>

              <form onSubmit={handleSubmit} className="form-stack" noValidate>
                {/* ---------- Avatar (Register only) ---------- */}
                {isRegister && (
                  <div className="avatar-picker">
                    <button
                      type="button"
                      className="avatar-preview"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={t.aUploadAvatar}
                    >
                      {avatar ? (
                        <img src={avatar} alt="" className="avatar-preview-img" />
                      ) : nameInitial ? (
                        <span className="avatar-preview-initial">{nameInitial}</span>
                      ) : (
                        <UserIcon size={24} />
                      )}
                    </button>

                    <div className="avatar-controls">
                      <span className="field-label mb-1">{t.avatarLabel}</span>
                      <div className="avatar-actions">
                        <button
                          type="button"
                          className="avatar-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          {avatar ? t.avatarChange : t.avatarAdd}
                        </button>
                        {avatar && (
                          <button
                            type="button"
                            className="avatar-btn avatar-btn-remove"
                            onClick={handleRemoveAvatar}
                          >
                            {t.avatarRemove}
                          </button>
                        )}
                      </div>
                      <span className="avatar-hint">{t.avatarHint}</span>
                      {fieldErrors.avatar && (
                        <p className="field-error" role="alert">
                          {fieldErrors.avatar}
                        </p>
                      )}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={AVATAR_ALLOWED_TYPES.join(",")}
                      onChange={handleAvatarChange}
                      hidden
                    />
                  </div>
                )}

                {/* ---------- Name (Register only) ---------- */}
                {isRegister && (
                  <div>
                    <label htmlFor="auth-name" className="field-label">
                      {t.fullName}
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      className={`auren-input ${fieldErrors.name ? "is-invalid" : ""}`}
                      autoComplete="name"
                      maxLength={NAME_MAX_LENGTH}
                      value={name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      onBlur={(e) => handleBlur("name", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? "auth-name-err" : undefined}
                    />
                    {fieldErrors.name && (
                      <p id="auth-name-err" className="field-error" role="alert">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                )}

                {/* ---------- Email (Login, Register, Forgot Step 1) ---------- */}
                {(!isForgot || forgotStep === 1) && (
                  <div>
                    <label htmlFor="auth-email" className="field-label">
                      {t.email}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      inputMode="email"
                      className={`auren-input ${fieldErrors.email ? "is-invalid" : ""}`}
                      autoComplete="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      onBlur={(e) => handleBlur("email", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.email)}
                      aria-describedby={fieldErrors.email ? "auth-email-err" : undefined}
                    />
                    {fieldErrors.email && (
                      <p id="auth-email-err" className="field-error" role="alert">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                )}

                {/* ---------- OTP Code (Forgot Step 2) ---------- */}
                {isForgot && forgotStep === 2 && (
                  <div>
                    <label htmlFor="auth-otp" className="field-label">
                      {isAr ? "كود التحقق (6 أرقام)" : "Verification code (6 digits)"}
                    </label>
                    <input
                      id="auth-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      dir="ltr"
                      maxLength={6}
                      placeholder="123456"
                      className={`auren-input ${fieldErrors.otp ? "is-invalid" : ""}`}
                      value={otpCode}
                      onChange={(e) => handleOtpChange(e.target.value)}
                      onBlur={(e) => handleBlur("otp", e.target.value)}
                      aria-invalid={Boolean(fieldErrors.otp)}
                      aria-describedby={fieldErrors.otp ? "auth-otp-err" : undefined}
                    />
                    {fieldErrors.otp && (
                      <p id="auth-otp-err" className="field-error" role="alert">
                        {fieldErrors.otp}
                      </p>
                    )}

                    <p className="avatar-hint mt-2">
                      {isAr
                        ? "الكود بيظهر في تيرمنال السيرفر (npm run server)."
                        : "The code is printed in the server terminal (npm run server)."}
                    </p>

                    <div className="d-flex justify-content-between align-items-center mt-2">
                      <button
                        type="button"
                        className="link-button"
                        disabled={resendTimer > 0 || loading}
                        onClick={handleResendOtp}
                      >
                        {resendTimer > 0
                          ? isAr
                            ? `إعادة الإرسال بعد ${resendTimer} ثانية`
                            : `Resend code in ${resendTimer}s`
                          : isAr
                            ? "إعادة إرسال الكود"
                            : "Resend code"}
                      </button>

                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setForgotStep(1);
                          setOtpCode("");
                          setServerError("");
                          setStatusMessage("");
                        }}
                      >
                        {isAr ? "تغيير الإيميل" : "Change email"}
                      </button>
                    </div>
                  </div>
                )}

                {/* ---------- Password (Login, Register, Forgot Step 3) ---------- */}
                {(!isForgot || forgotStep === 3) && (
                  <div>
                    <div className="d-flex justify-content-between align-items-center">
                      <label htmlFor="auth-password" className="field-label mb-1">
                        {isForgot
                          ? isAr
                            ? "كلمة المرور الجديدة"
                            : "New password"
                          : t.password}
                      </label>
                      {mode === "login" && (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => resetFormState("forgot")}
                        >
                          {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                        </button>
                      )}
                    </div>

                    <div className="input-with-action">
                      <input
                        id="auth-password"
                        type={showPassword ? "text" : "password"}
                        className={`auren-input ${fieldErrors.password ? "is-invalid" : ""}`}
                        autoComplete={needsStrongPassword ? "new-password" : "current-password"}
                        maxLength={PASSWORD_MAX_LENGTH}
                        value={password}
                        onChange={(e) => handlePasswordChange(e.target.value)}
                        onBlur={(e) => handleBlur("password", e.target.value)}
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={
                          needsStrongPassword
                            ? "auth-pw-rules"
                            : fieldErrors.password
                              ? "auth-pw-err"
                              : undefined
                        }
                      />
                      <button
                        type="button"
                        className="input-action"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-pressed={showPassword}
                      >
                        {showPassword ? t.hidePassword : t.showPassword}
                      </button>
                    </div>
                    {fieldErrors.password && (
                      <p id="auth-pw-err" className="field-error" role="alert">
                        {fieldErrors.password}
                      </p>
                    )}

                    {needsStrongPassword && (
                      <ul id="auth-pw-rules" className="pw-rules">
                        {passwordRules.map((rule) => (
                          <li
                            key={rule.key}
                            className={`pw-rule ${rule.fail ? "is-fail" : rule.met ? "is-met" : ""}`}
                          >
                            <span className="pw-rule-dot" aria-hidden="true">
                              {rule.fail ? "✕" : rule.met ? "✓" : "•"}
                            </span>
                            <span>{rule.label}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* ---------- Confirm Password (Register, Forgot Step 3) ---------- */}
                {needsStrongPassword && (
                  <div>
                    <label htmlFor="auth-confirm" className="field-label">
                      {t.confirmPassword}
                    </label>
                    <div className="input-with-action">
                      <input
                        id="auth-confirm"
                        type={showConfirmPassword ? "text" : "password"}
                        className={`auren-input ${fieldErrors.confirmPassword ? "is-invalid" : ""}`}
                        autoComplete="new-password"
                        maxLength={PASSWORD_MAX_LENGTH}
                        value={confirmPassword}
                        onChange={(e) => handleConfirmChange(e.target.value)}
                        onBlur={(e) => handleBlur("confirmPassword", e.target.value)}
                        aria-invalid={Boolean(fieldErrors.confirmPassword)}
                        aria-describedby={
                          fieldErrors.confirmPassword ? "auth-confirm-err" : undefined
                        }
                      />
                      <button
                        type="button"
                        className="input-action"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-pressed={showConfirmPassword}
                      >
                        {showConfirmPassword ? t.hidePassword : t.showPassword}
                      </button>
                    </div>
                    {fieldErrors.confirmPassword && (
                      <p id="auth-confirm-err" className="field-error" role="alert">
                        {fieldErrors.confirmPassword}
                      </p>
                    )}
                  </div>
                )}

                {statusMessage && (
                  <p className="form-status is-success" role="status">
                    {statusMessage}
                  </p>
                )}

                {serverError && (
                  <p className="form-status is-error" role="alert">
                    {serverError}
                  </p>
                )}

                <button
                  type="submit"
                  className="btn-primary-auren justify-content-between"
                  disabled={loading}
                >
                  <span>{submitLabel}</span>
                  <span className="btn-icon">
                    <ArrowIcon size={18} />
                  </span>
                </button>
              </form>

              <div className="auth-switch">
                {isForgot ? (
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => resetFormState("login")}
                  >
                    {isAr ? "العودة إلى تسجيل الدخول" : "Back to sign in"}
                  </button>
                ) : (
                  <>
                    <span>{isRegister ? t.haveAccount : t.noAccount} </span>
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => resetFormState(isRegister ? "login" : "register")}
                    >
                      {isRegister ? t.signIn : t.createAcc}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}