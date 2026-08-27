"use client";

import { useEffect, useState } from "react";
import { Loader2, Check, X, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MessageField } from "@/components/MessageField";
import { StarPicker } from "@/components/StarPicker";
import { TIERS } from "@/lib/tiers";
import { TIER_PERKS } from "@/lib/tier-perks";
import { ProjectGlyph, TierGlyph } from "@/components/IconGlyph";
import { TwitterButton } from "@/components/TwitterButton";
import type { Project, TierKey } from "@/lib/types";
import { blip, buzz } from "@/lib/sfx";
import { WHALE_WORD } from "@/lib/tiers";
import { cn } from "@/lib/utils";

interface GiftBarProps {
  project: Project | null;
  clientId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

/**
 * The pump panel. Opened straight from a slide's PUMP button (no floating
 * trigger). Prices live in server config — the client only sends {tier}.
 */
export function GiftBar({ project, clientId, onOpenChange, open }: GiftBarProps) {
  const [selected, setSelected] = useState<TierKey>("fire");
  const [prompt, setPrompt] = useState<{ promptId: number; text: string } | null>(null);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(false);
  const [security, setSecurity] = useState("");
  const [captcha, setCaptcha] = useState<{ id: string; question: string } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaNonce, setCaptchaNonce] = useState(0);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [me, setMe] = useState<{ handle: string } | null>(null);
  const [showIdentity, setShowIdentity] = useState(false);
  const tier = TIERS.find((t) => t.key === selected)!;
  const whaleGate = tier.amount >= 100;

  // Pumps ride an X identity like every action here; display stays anon
  // unless flipped per pump. Re-checks each open so cross-tab logins unlock.
  useEffect(() => {
    if (!open) return;
    let dead = false;
    setAuthed(null);
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d: { user: { handle: string } | null }) => {
        if (dead) return;
        setAuthed(Boolean(d.user));
        setMe(d.user);
      })
      .catch(() => {
        if (!dead) setAuthed(false);
      });
    return () => {
      dead = true;
    };
  }, [open]);

  useEffect(() => {
    if (!whaleGate) {
      setCaptcha(null);
      setCaptchaAnswer("");
      return;
    }
    let dead = false;
    setCaptcha(null);
    setCaptchaAnswer("");
    fetch("/api/captcha", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!dead && c) setCaptcha(c);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [whaleGate, selected, open, captchaNonce]);

  async function send() {
    if (!project || loading) return;
    if (whaleGate && (!captcha || !security.trim() || !captchaAnswer.trim())) return;
    if (!prompt) {
      toast.error("tap the deck for a message first");
      return;
    }
    if (!rating) {
      toast.error("tap some stars first");
      return;
    }
    setLoading(true);
    blip();
    buzz(30);
    let ref = "";
    try {
      ref = localStorage.getItem("outchoke-ref") ?? "";
    } catch {
      /* private mode */
    }
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          tier: selected,
          show: showIdentity,
          clientId,
          ref,
          promptId: prompt.promptId,
          rating,
          ...(whaleGate ? { security, captchaId: captcha?.id, captchaAnswer } : {}),
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        if (whaleGate) {
          setCaptcha(null);
          setCaptchaNonce((n) => n + 1); // re-run the fetch — fresh question
        }
        throw new Error(data.error ?? "checkout failed");
      }
      onOpenChange(false);
      try {
        localStorage.setItem("outchoke-last-vote", project.id);
      } catch {
        /* private mode */
      }
      window.location.href = data.url;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "checkout failed. try again.");
      setLoading(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-[1.75rem] border-white/10 px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2 sm:px-8 sm:pt-3 max-h-[92dvh] overflow-y-auto no-scrollbar max-sm:h-[100dvh] max-sm:max-h-none max-sm:rounded-t-none">
        <div className="mx-auto mb-2 h-0.5 w-8 rounded-full bg-muted-foreground/40 max-sm:hidden" aria-hidden />
        <SheetHeader className="space-y-1 pb-0 text-left">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">pump the wave</p>
          <SheetTitle className="flex items-center gap-2.5 pt-0.5 text-2xl font-black uppercase tracking-tighter max-sm:text-xl">
            {project ? <ProjectGlyph icon={project.icon} aria-hidden className="size-7 shrink-0 text-primary" /> : null}
            <span className="text-primary">{project?.name ?? "it"}</span>
          </SheetTitle>
        </SheetHeader>

        {authed === null ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : authed === false ? (
          <div className="space-y-4 px-1 py-6">
            <p className="text-center text-sm font-bold text-muted-foreground">
              pumps ride an x identity now. ur payment stays polar-private — the
              display is up to u: anon by default.
            </p>
            <TwitterButton label="sign in to pump" />
          </div>
        ) : (
        <div className="space-y-4 px-1">
          {/* tier cards — price is the hero, glass surfaces, honest labels */}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {TIERS.map((t) => {
              const isSel = selected === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => {
                    setSelected(t.key);
                    blip([520], 0.08, 0.04);
                  }}
                  className={cn(
                    "group relative flex flex-col items-center gap-1.5 rounded-2xl p-3 pt-4 transition-all duration-200 active:scale-95",
                    isSel
                      ? "bg-primary/12 ring-2 ring-primary shadow-[0_8px_32px_-8px_var(--color-primary)]"
                      : "glass-hint border border-white/10 hover:-translate-y-0.5 hover:border-white/25"
                  )}
                  aria-pressed={isSel}
                >
                  {isSel && (
                    <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-black shadow-sm">
                      <Check className="size-2.5" strokeWidth={4} />
                    </span>
                  )}
                  <TierGlyph
                    tier={t.key}
                    aria-hidden
                    className="size-6 transition-transform duration-200 group-hover:scale-110"
                  />
                  <span className="text-base font-black tabular-nums leading-none">${t.amount}</span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* exactly what you get — no surprises, no fine print games */}
          <div className="glass rounded-2xl border border-white/10 p-4">
            <p className="mb-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
              <ShieldCheck className="size-3.5 shrink-0 text-primary" />
              exactly what u get for ${tier.amount}
            </p>
            <ul className="space-y-2 text-xs font-semibold leading-relaxed">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                +${tier.amount} hits {project?.name ?? "the project"}&apos;s public total &amp; rank the second ur payment confirms — live for everyone
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                {TIER_PERKS[selected]}
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                ride anon by default — flip the switch below to front ur @handle on feed + receipt
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 size-3.5 shrink-0 text-hot" strokeWidth={3} />
                nothing else. no equity, no tokens, no refunds. it&apos;s a pump — a final leaderboard donation.
              </li>
            </ul>
          </div>

          {/* whale gate — $100+ needs the security word + a human check */}
          {whaleGate && (
            <div className="space-y-2.5 rounded-2xl border-2 border-hot/60 bg-hot/5 p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-hot">
                <ShieldCheck className="size-3.5" aria-hidden />
                whale check — {tier.label} · ${tier.amount} is a big one
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  type "{WHALE_WORD}" — pumps are final, no refunds
                </Label>
                <Input
                  value={security}
                  onChange={(e) => setSecurity(e.target.value)}
                  placeholder={WHALE_WORD}
                  autoCapitalize="none"
                  autoComplete="off"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">quick human check</Label>
                <div className="flex items-center gap-2">
                  {captcha ? (
                    <span className="glass shrink-0 rounded-full border px-3 py-1.5 text-xs font-black tabular-nums">
                      {captcha.question}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setCaptchaNonce((n) => n + 1)}
                      className="glass shrink-0 rounded-full border px-3 py-1.5 text-xs font-black text-muted-foreground transition-colors hover:text-foreground"
                    >
                      ↻ load a new check
                    </button>
                  )}
                  <Input
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    placeholder="?"
                    inputMode="numeric"
                    className="w-24"
                    autoComplete="off"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <StarPicker kind="pump" value={rating} onChange={setRating} />
          </div>

          <div className="space-y-1.5">
            <MessageField
              kind="pump"
              promptId={prompt?.promptId ?? null}
              onChange={setPrompt}
              label="pick a line from the deck (required — hits the receipt)"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="pump-show-id"
              className="flex cursor-pointer items-center justify-between rounded-xl border border-border/60 bg-card/60 px-3 py-3"
            >
              <span className="text-xs font-bold text-muted-foreground">
                show me as{" "}
                <span className="text-foreground">{me?.handle ? `@${me.handle}` : "…"}</span>{" "}
                on feed + receipt
              </span>
              <input
                id="pump-show-id"
                type="checkbox"
                checked={showIdentity}
                onChange={(e) => setShowIdentity(e.target.checked)}
                className="size-4 accent-primary"
              />
            </label>
            {!showIdentity && (
              <p className="text-[10px] text-muted-foreground/70">
                staying anon — u ride as ur stable anon# tag, nothing else
              </p>
            )}
          </div>

          <Button
            onClick={send}
            disabled={loading || !project}
            className="h-14 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-base font-black uppercase tracking-wide text-black shadow-[0_10px_36px_-10px_var(--color-primary)] transition-all hover:brightness-110 active:scale-[0.98]"
            size="lg"
          >
            {loading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <>
                <TierGlyph tier={tier.key} aria-hidden className="size-4" /> send ${tier.amount} {tier.label} →
              </>
            )}
          </Button>
          <p className="text-center text-[10px] leading-snug text-muted-foreground">
            one-time payment via polar. no subscriptions. 18+.{" "}
            <a href="/terms" className="underline hover:text-foreground">terms</a> ·{" "}
            <a href="/privacy" className="underline hover:text-foreground">privacy</a> ·{" "}
            <a href="/disclaimer" className="underline hover:text-foreground">disclaimer</a>
          </p>
        </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
