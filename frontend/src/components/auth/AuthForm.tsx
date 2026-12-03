"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Loader2, LogIn, UserPlus, Mail, Lock } from "lucide-react";
import AppLayout from "@/components/layout/AppLayout";
import { loginAction, registerAction } from "@/lib/auth-actions";

interface PasswordStrength {
  level: 0 | 1 | 2 | 3 | 4;
  label: string;
  barColor: string;
  textColor: string;
}

function getPasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return {
      level: 0,
      label: "",
      barColor: "bg-[#E5DFD6]",
      textColor: "text-[#8C837C]",
    };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  let level: 1 | 2 | 3 | 4;
  if (password.length < 8 || /^\d+$/.test(password) || points <= 1) {
    level = 1;
  } else if (points === 2) {
    level = 2;
  } else if (points === 3) {
    level = 3;
  } else {
    level = 4;
  }

  const meta: Record<
    1 | 2 | 3 | 4,
    { label: string; barColor: string; textColor: string }
  > = {
    1: { label: "Słabe", barColor: "bg-[#C24B36]", textColor: "text-[#C24B36]" },
    2: { label: "Średnie", barColor: "bg-amber-500", textColor: "text-amber-700" },
    3: { label: "Dobre", barColor: "bg-[#8CA86E]", textColor: "text-[#52733B]" },
    4: { label: "Silne", barColor: "bg-[#52733B]", textColor: "text-[#3F572E]" },
  };

  return {
    level,
    ...meta[level],
  };
}

interface AuthFormProps {
  initialMode?: "login" | "register";
}

export default function AuthForm({ initialMode = "login" }: AuthFormProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const showPasswordBar =
    mode === "register" && (passwordTouched || password.length > 0);
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = password === confirmPassword;

  const switchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setError("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setPasswordTouched(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Podaj adres e-mail.");
      return;
    }

    if (mode === "register") {
      if (password.length < 8) {
        setError("Hasło musi mieć co najmniej 8 znaków.");
        return;
      }
      if (!passwordsMatch) {
        setError("Hasła nie są identyczne.");
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const result =
        mode === "login"
          ? await loginAction(cleanEmail, password)
          : await registerAction(cleanEmail, password);

      if (result.ok) {
        setEmail("");
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        setPasswordTouched(false);
        setMode("login");
        window.location.assign("/");
        return;
      }

      setError(result.error || "Wystąpił błąd. Spróbuj ponownie.");
      setIsSubmitting(false);
    } catch {
      setError("Wystąpił błąd połączenia. Spróbuj ponownie.");
      setIsSubmitting(false);
    }
  };

  return (
    <AppLayout showBottomNav={false} showDesktopNav={false} showProfile={false}>
      <div className="max-w-md mx-auto pt-4 md:pt-10 pb-8">
        <div className="bg-white/95 border border-[#F2ECE4] rounded-[2rem] p-6 sm:p-8 shadow-sm">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FDFBF7] border border-[#F2ECE4] rounded-2xl mb-6">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                mode === "login"
                  ? "bg-white text-[#2D2623] shadow-xs border border-[#F2ECE4]"
                  : "text-[#8C837C] hover:text-[#2D2623]"
              }`}
            >
              Logowanie
            </button>
            <button
              type="button"
              onClick={() => switchMode("register")}
              className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                mode === "register"
                  ? "bg-white text-[#2D2623] shadow-xs border border-[#F2ECE4]"
                  : "text-[#8C837C] hover:text-[#2D2623]"
              }`}
            >
              Rejestracja
            </button>
          </div>

          <div className="mb-6">
            <h1 className="font-nunito text-2xl sm:text-3xl font-extrabold text-[#2D2623] tracking-tight">
              {mode === "login" ? "Witaj z powrotem!" : "Załóż konto"}
            </h1>
            <p className="text-sm text-[#8C837C] mt-1">
              {mode === "login"
                ? "Zaloguj się, aby zobaczyć swoją spiżarnię i plan posiłków."
                : "Planuj obiady z tego, co już masz w kuchni."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 text-sm font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl px-4 py-3 leading-snug"
            >
              {error}
            </div>
          )}

          <form key={mode} onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-bold uppercase tracking-wider text-[#6C5D53] mb-1.5"
              >
                Adres e-mail
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C837C] pointer-events-none"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jan@example.com"
                  className="w-full bg-[#FDFBF7] border border-[#E5DFD6] rounded-xl pl-10 pr-4 py-3 text-sm text-[#2D2623] placeholder:text-[#B5ABA3] focus:outline-none focus:border-[#C24B36]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#6C5D53] mb-1.5"
              >
                Hasło
              </label>
              <div className="relative">
                <Lock
                  size={17}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C837C] pointer-events-none"
                />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "register" ? 8 : undefined}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  value={password}
                  onFocus={() => {
                    if (mode === "register") setPasswordTouched(true);
                  }}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "Minimum 8 znaków" : "••••••••"}
                  className={`w-full bg-[#FDFBF7] border rounded-xl pl-10 pr-11 py-3 text-sm text-[#2D2623] placeholder:text-[#B5ABA3] focus:outline-none transition-colors ${
                    mode === "register" && strength.level >= 3
                      ? "border-[#8CA86E] focus:border-[#52733B]"
                      : "border-[#E5DFD6] focus:border-[#C24B36]"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ukryj hasło" : "Pokaż hasło"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8C837C] hover:text-[#2D2623]"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              {/* Password Strength Bar */}
              <AnimatePresence initial={false}>
                {showPasswordBar && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2.5 space-y-1.5 px-0.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#8C837C]">
                          Siła hasła
                        </span>
                        {strength.label && (
                          <span
                            className={`font-bold transition-colors ${strength.textColor}`}
                          >
                            {strength.label}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((segment) => {
                          const filled = strength.level >= segment;
                          return (
                            <div
                              key={segment}
                              className="h-1.5 rounded-full bg-[#EFE8DF] overflow-hidden"
                            >
                              <motion.div
                                initial={false}
                                animate={{ scaleX: filled ? 1 : 0 }}
                                transition={{ duration: 0.22, ease: "easeOut" }}
                                style={{ originX: 0 }}
                                className={`h-full w-full rounded-full ${strength.barColor}`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-bold uppercase tracking-wider text-[#6C5D53] mb-1.5"
                >
                  Powtórz hasło
                </label>
                <div className="relative">
                  <Lock
                    size={17}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C837C] pointer-events-none"
                  />
                  <input
                    id="auth-confirm-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Powtórz hasło"
                    className={`w-full bg-[#FDFBF7] border rounded-xl pl-10 pr-4 py-3 text-sm text-[#2D2623] placeholder:text-[#B5ABA3] focus:outline-none transition-colors ${
                      hasConfirmInput
                        ? passwordsMatch
                          ? "border-[#8CA86E] focus:border-[#52733B]"
                          : "border-red-300 focus:border-[#C24B36]"
                        : "border-[#E5DFD6] focus:border-[#C24B36]"
                    }`}
                  />
                </div>

                {hasConfirmInput && (
                  <p
                    className={`mt-1.5 text-xs font-semibold ${
                      passwordsMatch ? "text-[#3F572E]" : "text-[#C24B36]"
                    }`}
                  >
                    {passwordsMatch ? "Hasła są identyczne." : "Hasła nie są identyczne."}
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 bg-[#C24B36] hover:bg-[#AD402D] text-white rounded-xl py-3.5 px-4 flex items-center justify-center gap-2 font-semibold text-sm shadow-sm active:scale-95 transition-all disabled:opacity-70"
            >
              {isSubmitting ? (
                <Loader2 size={18} className="animate-spin" />
              ) : mode === "login" ? (
                <LogIn size={18} strokeWidth={2.4} />
              ) : (
                <UserPlus size={18} strokeWidth={2.4} />
              )}
              {mode === "login" ? "Zaloguj się" : "Załóż konto"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#8C837C]">
            {mode === "login" ? (
              <>
                Nie masz jeszcze konta?{" "}
                <Link
                  href="/register"
                  onClick={(e) => {
                    e.preventDefault();
                    switchMode("register");
                  }}
                  className="font-bold text-[#C24B36] hover:underline"
                >
                  Zarejestruj się
                </Link>
              </>
            ) : (
              <>
                Masz już konto?{" "}
                <Link
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    switchMode("login");
                  }}
                  className="font-bold text-[#C24B36] hover:underline"
                >
                  Zaloguj się
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </AppLayout>
  );
}