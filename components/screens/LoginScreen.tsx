"use client";

import { useState, type FormEvent } from "react";
import { LoginView } from "@/components/views/auth/LoginView";
import { api, ApiFailure } from "@/lib/client/api";

export function LoginScreen({ next }: { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot" | "sent">("login");

  async function sendReset() {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("יש להזין כתובת מייל תקינה");
    setBusy(true);
    setError("");
    try {
      await api("/api/app/auth/forgot-password", { email: email.trim() });
      setMode("sent");
    } catch (failure) {
      setError(failure instanceof ApiFailure && failure.code === "rate_limited" ? failure.message : "משהו השתבש. נסה/י שוב.");
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: "login" | "forgot") {
    setMode(next);
    setError("");
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (mode === "forgot") return sendReset();
    if (mode === "sent" || busy || locked) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ next: string }>("/api/app/auth/login", { email, password, next });
      window.location.assign(result.next);
    } catch (failure) {
      setBusy(false);
      if (failure instanceof ApiFailure && failure.code === "locked") setLocked(true);
      else setError(failure instanceof ApiFailure && failure.code === "wrong_credentials" ? failure.message : "משהו השתבש. נסה/י שוב.");
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <LoginView
        v={{
          email,
          onEmail: (event: { target: { value: string } }) => setEmail(event.target.value),
          pw: password,
          onPw: (event: { target: { value: string } }) => setPassword(event.target.value),
          pwType: showPassword ? "text" : "password",
          pwIcon: showPassword ? "eye-off" : "eye",
          togglePw: () => setShowPassword(!showPassword),
          loginFieldErr: error ? " " : undefined,
          loginErr: error,
          locked,
          busy,
          loginCta: busy ? "מתחבר..." : locked ? "נסה שוב בעוד 5 דקות" : "כניסה",
          submitLogin: () => submit(),
          forgot: mode === "forgot",
          sent: mode === "sent",
          signIn: mode === "login",
          openForgot: () => switchMode("forgot"),
          backToLogin: () => switchMode("login"),
        }}
      />
    </form>
  );
}
