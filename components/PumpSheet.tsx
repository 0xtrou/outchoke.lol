"use client";

import { useEffect, useState } from "react";
import { BASE_PATH, withBase } from "@/lib/base-path";
import { Loader2, Check, X, ShieldCheck, Zap, Download, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { LegalNote } from "@/components/LegalNote";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSession } from "@/components/SessionProvider";
import { MessageField, type QuotePick } from "@/components/MessageField";
import { StarPicker } from "@/components/StarPicker";
import { Logo } from "@/components/Logo";
import { SignInButton } from "@/components/SignInButton";
import { DailyClaimButton, useDailyClaim } from "@/components/DailyClaim";
import type { Project } from "@/lib/types";
import {
  BANDS,
  MIN_SPEND_POWER,
  MAX_SPEND_POWER,
  POWER_MULTIPLE,
  CONFIRM_THRESHOLD_POWER,
  CONFIRM_WORD,
  CLAIM_RESET_LABEL,
  DAILY_CLAIM_POWER,
  fmtInt,
} from "@/lib/power";
import { blip, buzz } from "@/lib/sfx";
import { cn } from "@/lib/utils";

interface PumpSheetProps {
  project: Project | null;
  clientId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

/**
 * The pump panel. Balance chip + today's free claim up top, chipped spends
 * land instantly via /api/pump. A dry wallet points at the daily claim —
 * POWER is free, there is nothing to buy.
 */
export function PumpSheet({ project, clientId, onOpenChange, open }: PumpSheetProps) {
  const [power, setPower] = useState(30);
  const [custom, setCustom] = useState("");
  const [prompt, setPrompt] = useState<QuotePick | null>(null);
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(false);
  const [security, setSecurity] = useState("");
  const [captcha, setCaptcha] = useState<{ id: string; question: string } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaNonce, setCaptchaNonce] = useState(0);
  // balance is null when the 402 lands before /api/power/balance ever resolved
  const [shortfall, setShortfall] = useState<{ balance: number | null; needed: number } | null>(null);
  const { user: sessionUser, refresh, wallet, refreshWallet, patchWallet } = useSession();
  const claim = useDailyClaim();
  const authed = Boolean(sessionUser);
  const me = sessionUser?.handle ? { handle: sessionUser.handle } : null;
  const [showIdentity, setShowIdentity] = useState(false);

  // custom field wins when it parses to a legal amount
  const parsedCustom = Math.round(Number(custom));
  const usingCustom =
    Number.isFinite(parsedCustom) &&
    parsedCustom >= MIN_SPEND_POWER &&
    parsedCustom <= MAX_SPEND_POWER &&
    parsedCustom % POWER_MULTIPLE === 0;
  const spendPower = usingCustom ? parsedCustom : power;

  const needConfirm = spendPower >= CONFIRM_THRESHOLD_POWER;

  useEffect(() => {
    if (!open || !authed) return;
    void refresh();
    void refreshWallet();
  }, [open, authed, refresh, refreshWallet]);

  useEffect(() => {
    if (open) return;
    setShortfall(null);
  }, [open]);

  useEffect(() => {
    if (!needConfirm) {
      setCaptcha(null);
      setCaptchaAnswer("");
      return;
    }
    let dead = false;
    setCaptcha(null);
    setCaptchaAnswer("");
    fetch(BASE_PATH + "/api/captcha", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!dead && c) setCaptcha(c);
      })
      .catch(() => {});
    return () => {
      dead = true;
    };
  }, [needConfirm, spendPower, open, captchaNonce]);

  async function send() {
    if (!project || loading) return;
    // broke checks outrank field validation — the money problem IS the banner
    if (wallet !== null && wallet.power < spendPower) {
      setShortfall({ balance: wallet.power, needed: spendPower });
      return;
    }
    if (needConfirm && (!captcha || !security.trim() || !captchaAnswer.trim())) {
      toast.error("confirm the big pour below first");
      return;
    }
    if (prompt === null) {
      toast.error("tap the deck for a quote first");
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
      const res = await fetch(BASE_PATH + "/api/pump", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          power: spendPower,
          nonce: crypto.randomUUID(),
          ...(needConfirm ? { security, captchaId: captcha?.id, captchaAnswer } : {}),
          show: showIdentity,
          clientId,
          ref,
          ...(prompt === "none" ? { noQuote: true } : { promptId: prompt.promptId }),
          rating,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; code?: string; balance?: number; rid?: number };
      if (!res.ok || !data.ok) {
        if (data.code === "broke") {
          setShortfall({ balance: typeof data.balance === "number" ? data.balance : (wallet?.power ?? null), needed: spendPower });
          void refreshWallet();
          return;
        }
        if (needConfirm) {
          setCaptcha(null);
          setCaptchaNonce((n) => n + 1);
        }
        throw new Error(data.error ?? "pump failed");
      }
      patchWallet((w) => ({
        power: typeof data.balance === "number" ? data.balance : (w?.power ?? 0),
        claimed: w?.claimed ?? false,
        nextResetAt: w?.nextResetAt ?? 0,
      }));
      onOpenChange(false);
      try {
        localStorage.setItem("outchoke-last-vote", project.id);
      } catch {
        /* private mode */
      }
      toast.success(`dropped ${fmtInt(spendPower)} power on ${project.name}`, {
        description: data.rid ? "receipt is live" : undefined,
      });
      buzz([60, 80, 60]);
      blipBig();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "pump failed. try again.");
    } finally {
      setLoading(false);
    }
  }

  function blipBig() {
    buzz([50, 60, 120]);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-[1.75rem] border-white/10 px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2 sm:px-8 sm:pt-3 max-h-[92dvh] overflow-y-auto no-scrollbar max-sm:h-[100dvh] max-sm:max-h-none max-sm:rounded-t-none">
        <div className="mx-auto mb-2 h-0.5 w-8 rounded-full bg-muted-foreground/40 max-sm:hidden" aria-hidden />
        <SheetHeader className="space-y-1 pb-0 text-left">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">spend power · move the board</p>
          <SheetTitle className="flex items-center gap-2.5 pt-0.5 text-2xl font-black uppercase tracking-tighter max-sm:text-xl">
            {project ? <Logo projectId={project.id} icon={project.icon} alt="" className="size-8 shrink-0" /> : null}
            <span className="text-primary">{project?.name ?? "it"}</span>
          </SheetTitle>
        </SheetHeader>

        {shortfall && (
          <div className="fixed inset-0 z-[140] flex items-center justify-center bg-background/80 px-6 backdrop-blur-sm">
            <div className="glass w-full max-w-sm rounded-3xl border border-hot/40 p-6 text-center shadow-2xl shadow-black/30">
              <Zap className="mx-auto size-8 text-hot" aria-hidden />
              <h2 className="mt-2 text-xl font-black uppercase tracking-tighter">not enough power</h2>
              {shortfall.balance !== null ? (
                <p className="mt-1 text-xs font-bold text-muted-foreground">
                  your balance <span className="tabular-nums text-foreground">{fmtInt(shortfall.balance)}</span> · this move
                  needs <span className="tabular-nums text-foreground">{fmtInt(shortfall.needed)}</span>
                </p>
              ) : (
                <p className="mt-1 text-xs font-bold text-muted-foreground">grab today&apos;s free power and come back swinging.</p>
              )}
              {claim.available ? (
                <Button
                  onClick={async () => {
                    await claim.claim();
                    setShortfall(null);
                  }}
                  disabled={claim.claiming}
                  className="mt-5 h-12 w-full rounded-full bg-gradient-to-r from-primary to-hot text-sm font-black uppercase tracking-widest text-black shadow-[0_10px_36px_-10px_var(--color-primary)] transition-all hover:brightness-110 active:scale-[0.98]"
                  size="lg"
                >
                  {claim.claiming ? <Loader2 className="size-4 animate-spin" /> : <>claim today&apos;s {DAILY_CLAIM_POWER} power</>}
                </Button>
              ) : (
                <p className="mt-5 flex items-center justify-center gap-1.5 text-xs font-black uppercase tracking-widest text-muted-foreground">
                  <Timer className="size-3.5" aria-hidden />
                  {claim.resetIn ? `fresh power in ${claim.resetIn}` : `fresh power at ${CLAIM_RESET_LABEL}`}
                </p>
              )}
              <button
                type="button"
                onClick={() => setShortfall(null)}
                className="mt-3 block w-full text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
              >
                maybe later
              </button>
            </div>
          </div>
        )}

        {!authed ? (
          <div className="space-y-4 px-1 py-6">
            <p className="text-center text-sm font-bold text-muted-foreground">
              pumps need an account. sign in with your email, then claim {DAILY_CLAIM_POWER} free power every day — anon by default.
            </p>
            <SignInButton label="sign in to pump" />
          </div>
        ) : (
        <div className="space-y-4 px-1">
          {/* wallet strip — balance + today's free claim */}
          <div className="glass flex items-center justify-between gap-2 rounded-2xl border border-white/10 p-3">
            <span className="flex min-w-0 items-center gap-2">
              <Zap className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="truncate text-xs font-bold uppercase tracking-widest text-muted-foreground">your power</span>
              <span className="text-lg font-black tabular-nums">{wallet ? fmtInt(wallet.power) : "…"}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <DailyClaimButton variant="chip" onClaimed={() => blipBig()} />
            </span>
          </div>

          {/* power amount chips */}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {BANDS.map((b) => {
              const isSel = !usingCustom && spendPower === b.power;
              const dry = wallet !== null && wallet.power < b.power;
              return (
                <button
                  key={b.key}
                  onClick={() => {
                    setPower(b.power);
                    setCustom("");
                    blip([520], 0.08, 0.04);
                  }}
                  className={cn(
                    "group relative flex flex-col items-center gap-1.5 rounded-2xl p-3 pt-4 transition-all duration-200 active:scale-95",
                    isSel
                      ? "bg-primary/12 ring-2 ring-primary shadow-[0_8px_32px_-8px_var(--color-primary)]"
                      : "glass-hint border border-white/10 hover:-translate-y-0.5 hover:border-white/25",
                    dry && "opacity-70"
                  )}
                  aria-pressed={isSel}
                >
                  {isSel && (
                    <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-black shadow-sm">
                      <Check className="size-2.5" strokeWidth={4} />
                    </span>
                  )}
                  <Zap
                    aria-hidden
                    className="size-6 transition-transform duration-200 group-hover:scale-110"
                  />
                  <span className="text-base font-black tabular-nums leading-none">{fmtInt(b.power)}</span>
                  <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">power</span>
                </button>
              );
            })}
          </div>

          {/* custom pour — any multiple of 5 within range */}
          <div className="space-y-1">
            <Label htmlFor="pump-custom-power" className="text-[11px] text-muted-foreground">
              or pour your own amount — multiples of 5, max {fmtInt(MAX_SPEND_POWER)}
            </Label>
            <Input
              id="pump-custom-power"
              value={custom}
              onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ""))}
              onFocus={() => setPower(0)}
              placeholder={`${MIN_SPEND_POWER} – ${fmtInt(MAX_SPEND_POWER)}`}
              inputMode="numeric"
              autoComplete="off"
            />
          </div>

          {/* exactly what you get — no surprises, no fine print games */}
          <div className="glass rounded-2xl border border-white/10 p-4">
            <p className="mb-3 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">
              <ShieldCheck className="size-3.5 shrink-0 text-primary" />
              exactly what you get for {fmtInt(spendPower)} power
            </p>
            <ul className="space-y-2 text-xs font-semibold leading-relaxed">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                +{fmtInt(spendPower)} hits {project?.name ?? "the project"}&apos;s public total &amp; rank instantly — live for everyone
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                fires the effect storm on the live feed — scaled to your pour
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={3} />
                ride anon by default — flip the switch below to front your pumper handle on feed + receipt
              </li>
              <li className="flex items-start gap-2">
                <X className="mt-0.5 size-3.5 shrink-0 text-hot" strokeWidth={3} />
                nothing else. no equity, no tokens, no cash value. it&apos;s a pump — a final entry on the board.
              </li>
            </ul>
          </div>

          {/* consent gate — big pours need the word + a human check */}
          {(needConfirm) && (
            <div className="space-y-2.5 rounded-2xl border-2 border-hot/60 bg-hot/5 p-3">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-hot">
                <ShieldCheck className="size-3.5" aria-hidden />
                big pour — {fmtInt(spendPower)} power at once
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">
                  type "{CONFIRM_WORD}" — pumps are final, no take-backs
                </Label>
                <Input
                  value={security}
                  onChange={(e) => setSecurity(e.target.value)}
                  placeholder={CONFIRM_WORD}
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
              onChange={setPrompt}
              label="lore for the receipt — deck it or ride bare"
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
                staying anon — you ride as your stable anon# tag, nothing else
              </p>
            )}
          </div>

          <Button
            onClick={send}
            disabled={loading || !project || spendPower < MIN_SPEND_POWER}
            className="h-14 w-full rounded-2xl bg-gradient-to-r from-primary to-hot text-base font-black uppercase tracking-wide text-black shadow-[0_10px_36px_-10px_var(--color-primary)] transition-all hover:brightness-110 active:scale-[0.98]"
            size="lg"
          >
            {loading ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <>
                <Zap aria-hidden className="size-4" /> send {fmtInt(spendPower)} power →
              </>
            )}
          </Button>
          <div className="text-center">
            <a
              href={withBase("/console")}
              className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-muted-underline transition-colors hover:text-foreground"
            >
              <Download className="size-3" aria-hidden /> your console &amp; records
            </a>
            <LegalNote className="mt-1" />
          </div>
        </div>
        )}
      </SheetContent>

    </Sheet>
  );
}
