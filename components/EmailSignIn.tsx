"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { ArrowLeft, Loader2, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Step = "email" | "code";

/**
 * Email sign-in: address → 6-digit code → session. No passwords, no third
 * parties. Every gate (expiry, attempts, single use, rate limits) is
 * enforced server-side; this is UX only.
 */
export function EmailSignIn({ next, signedInAs }: { next: string; signedInAs: string | null }) {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === "code") codeRef.current?.focus();
  }, [step]);

  async function requestCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(BASE_PATH + "/api/auth/email/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "couldn't send a code. try again.");
      setStep("code");
      setCode("");
      setCooldown(30);
      toast.success("code sent — check your inbox");
    } catch (err) {
      setError(err instanceof Error ? err.message : "couldn't send a code. try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(e?: React.FormEvent) {
    e?.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(BASE_PATH + "/api/auth/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "that code didn't work.");
      window.location.assign(`${BASE_PATH}${next}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "that code didn't work.");
      setBusy(false);
    }
  }

  return (
    <section className="glass w-full max-w-sm rounded-3xl border border-white/10 p-6" aria-labelledby="signin-title">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/15">
        <Mail className="size-6 text-primary" aria-hidden />
      </span>
      <h1 id="signin-title" className="mt-4 text-3xl font-black uppercase tracking-tighter">
        sign in
      </h1>
      {signedInAs ? (
        <p className="mt-1 text-xs font-bold text-muted-foreground">
          you&apos;re signed in as <span className="text-foreground">{signedInAs}</span>.{" "}
          <a href={`${BASE_PATH}/api/auth/logout`} className="text-primary underline-offset-4 hover:underline">
            log out
          </a>{" "}
          to switch.
        </p>
      ) : step === "email" ? (
        <p className="mt-1 text-xs font-bold text-muted-foreground">
          drop your email, get a 6-digit code. no passwords. new here? same steps — your account
          appears the first time a code checks out.
        </p>
      ) : (
        <p className="mt-1 text-xs font-bold text-muted-foreground">
          if <span className="text-foreground">{email}</span> can sign in, a code is on its way. it
          works once and expires in 10 minutes.
        </p>
      )}

      {!signedInAs && step === "email" && (
        <form onSubmit={requestCode} className="mt-5 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="signin-email" className="text-[11px] text-muted-foreground">
              email
            </Label>
            <Input
              id="signin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <Button
            type="submit"
            disabled={busy || !email.includes("@")}
            className="h-12 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-sm font-black uppercase tracking-wide text-black"
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : "email me a code →"}
          </Button>
        </form>
      )}

      {!signedInAs && step === "code" && (
        <form onSubmit={verify} className="mt-5 space-y-3">
          <div className="space-y-1">
            <Label htmlFor="signin-code" className="text-[11px] text-muted-foreground">
              6-digit code
            </Label>
            <Input
              id="signin-code"
              ref={codeRef}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              className="text-center text-2xl font-black tracking-[0.4em] tabular-nums"
            />
          </div>
          <Button
            type="submit"
            disabled={busy || code.length !== 6}
            className="h-12 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-sm font-black uppercase tracking-wide text-black"
          >
            {busy ? <Loader2 className="size-5 animate-spin" /> : "sign in →"}
          </Button>
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setError(null);
              }}
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <ArrowLeft className="size-3" aria-hidden /> different email
            </button>
            <button
              type="button"
              disabled={cooldown > 0 || busy}
              onClick={() => void requestCode()}
              className="hover:text-foreground disabled:opacity-50"
            >
              {cooldown > 0 ? `resend in ${cooldown}s` : "resend code"}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-xl border border-hot/40 bg-hot/5 px-3 py-2 text-xs font-bold text-hot">
          {error}
        </p>
      )}

      <p className="mt-5 flex items-start gap-1.5 text-[10px] leading-snug text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3 shrink-0 text-primary" aria-hidden />
        we only use your email to sign you in. it never shows on the board — public receipts use
        anon or your pumper handle, your call per action.
      </p>
    </section>
  );
}
