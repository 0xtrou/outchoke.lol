"use client";

import { useCallback, useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { DoorOpen, Hand, Hourglass, Loader2, Lock, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignInButton } from "@/components/SignInButton";
import { Logo } from "@/components/Logo";
import { useSession } from "@/components/SessionProvider";
import { MessageField, type QuotePick } from "@/components/MessageField";
import { StarPicker } from "@/components/StarPicker";
import { cn } from "@/lib/utils";
import type { RankedProject } from "@/lib/types";

interface ChokeModalProps {
  project: RankedProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEngage?: (projectId: string, delta?: number, kind?: "view" | "link" | "pump") => void;
}

function getClientIdSafe(): string {
  try {
    return localStorage.getItem("outchoke-client") ?? "";
  } catch {
    return "";
  }
}

interface Quiz {
  challengeId: string;
  question: string;
  options: number[];
}

type Stage = "auth" | "quiz" | "confirm" | "sending";

const CONSEQUENCES = (
  <ul className="space-y-1.5 rounded-2xl border border-border/60 p-4 text-[11px] font-bold text-muted-foreground">
    <li className="flex items-start gap-1.5"><Hand aria-hidden className="mt-0.5 size-3 shrink-0" /> their outchoke power drains — the candles bleed</li>
    <li className="flex items-start gap-1.5"><DoorOpen aria-hidden className="mt-0.5 size-3 shrink-0" /> you get escorted to their site (they get the visit — win win)</li>
    <li className="flex items-start gap-1.5"><RotateCcw aria-hidden className="mt-0.5 size-3 shrink-0" /> board updates live. no reload needed</li>
    <li className="flex items-start gap-1.5"><Hourglass aria-hidden className="mt-0.5 size-3 shrink-0" /> 30s cooldown before your next choke, same IP</li>
  </ul>
);

/**
 * CHOKE flow, in order: sign-in gate (fail-closed server-side too) → solve
 * the server captcha → pick your quote + confirm → the choke lands and
 * this tab is escorted onto the victim's site via location.assign (CSP
 * form-action blocks cross-domain 302s on form navigations — see choke()).
 * Back-button returns to a live board. One choke per 30s per IP.
 */
export function ChokeModal({ project, open, onOpenChange, onEngage }: ChokeModalProps) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [stage, setStage] = useState<Stage>("quiz");
  const [proof, setProof] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const [prompt, setPrompt] = useState<QuotePick | null>(null);
  const [rating, setRating] = useState(0);
  const [showIdentity, setShowIdentity] = useState(false);
  // Identity is seeded server-side (no post-mount fetch → no flicker).
  const { user: sessionUser, refresh } = useSession();
  const me = sessionUser ? { handle: sessionUser.handle } : null;

  // Captcha leg only — the sign-in gate is decided from the session context
  // (re-checked fresh on open below), never from a per-mount /me fetch.
  const loadQuiz = useCallback(async () => {
    setQuiz(null);
    setProof(null);
    setStage("quiz");
    try {
      const res = await fetch(BASE_PATH + "/api/choke", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setQuiz((await res.json()) as Quiz);
    } catch {
      toast.error("captcha machine broke. try again");
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    let dead = false;
    (async () => {
      // refresh() returns the FRESH identity — covers logins that happened in
      // another tab between renders without a second render round-trip.
      const u = await refresh();
      if (dead) return;
      if (!(u ?? sessionUser)) {
        setStage("auth");
        return;
      }
      void loadQuiz();
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function solve(option: number) {
    if (!quiz || stage !== "quiz") return;
    setStage("sending");
    (async () => {
      try {
        const res = await fetch(BASE_PATH + "/api/choke/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId: quiz.challengeId, answer: option }),
        });
        if (!res.ok) {
          setWrong(true);
          void loadQuiz(); // attempt burned — fresh riddle
          return;
        }
        const data = (await res.json()) as { proof: string };
        setProof(data.proof);
        setWrong(false);
        setStage("confirm");
      } catch {
        toast.error("network choked. try again");
        setStage("quiz");
      }
    })();
  }

  async function choke() {
    if (!proof || stage !== "confirm") return;
    if (prompt === null) {
      toast.error("tap the deck for a quote first — or ride bare");
      return;
    }
    if (!rating) {
      toast.error("tap some stars first");
      return;
    }
    setStage("sending");
    // JSON fetch + separate visit tab, NOT a form POST navigation. Prod CSP
    // is form-action 'self' — and form navigations are re-checked on EVERY
    // redirect hop, so a server 302 to the victim's domain gets blocked
    // after the receipt already wrote: choke recorded, browser never left.
    // The visit tab is claimed synchronously INSIDE this click gesture
    // (about:blank — popup blockers allow that), then aimed at the victim
    // once the receipt lands; script-initiated navigation carries no CSP
    // restriction, and the board tab stays alive for another round.
    // If opening was blocked entirely, fall back to same-tab assign.
    const visit = window.open("about:blank", "_blank");
    let data: { ok?: boolean; url?: string; error?: string; retryAfter?: number };
    try {
      const res = await fetch(BASE_PATH + "/api/choke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          proof,
          clientId: getClientIdSafe(),
          ...(prompt === "none" ? { noQuote: true } : { promptId: prompt.promptId }),
          rating,
          show: !!(showIdentity && me?.handle),
        }),
      });
      data = (await res.json()) as typeof data;
    } catch {
      visit?.close();
      toast.error("network choked. try again");
      setStage("confirm");
      return;
    }
    if (data.ok && data.url) {
      // receipt is already in the ledger + events feed — SSE shows it live
      // to everyone (this tab included); the victim's tab delivers the visit
      onEngage?.(project.id, 1, "link");
      if (visit) {
        visit.location.href = data.url;
      } else {
        window.location.assign(data.url);
      }
      onOpenChange(false);
      return;
    }
    visit?.close();
    toast.error(data.error || "choke failed");
    if (data.error === "sign in first") {
      setStage("auth");
      return;
    }
    // tired / hands: the one-time proof is burned server-side — fresh riddle
    void loadQuiz();
  }

  const busy = stage === "sending";

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-sm rounded-3xl border-hot/50 p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tighter">
            <Logo projectId={project.id} icon={project.icon} alt="" className="size-6 shrink-0" /> choke{" "}
            {project.name}?
          </DialogTitle>
          <DialogDescription className="text-[11px] font-bold uppercase tracking-widest">
            drains their OUTCHOKE POWER. it costs you something too.
          </DialogDescription>
        </DialogHeader>

        {stage === "auth" ? (
          <div className="mt-2 space-y-3">
            <div className="rounded-2xl border border-border/60 p-4 text-center">
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                chokes need receipts now
              </p>
              <p className="mt-1.5 text-xs font-bold leading-relaxed">
                sign in with your email to throw hands. you choose anon or front your pumper handle —
                default keeps you ghost.
              </p>
            </div>
            <SignInButton />
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
              className="h-11 w-full rounded-2xl font-black uppercase"
            >
              nvm
            </Button>
          </div>
        ) : stage === "sending" ? (
          <div className="flex flex-col items-center gap-3 py-10" aria-live="polite">
            <Loader2 className="size-7 animate-spin text-hot" />
            <p className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">
              locking in your choke…
            </p>
          </div>
        ) : stage !== "confirm" ? (
          <div className="mt-2 rounded-2xl border border-border/60 p-4">
            <p className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              prove you have hands
            </p>
            {!quiz ? (
              <div className="flex h-20 items-center justify-center">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <>
                <p
                  className={cn(
                    "mt-1 text-center text-3xl font-black tabular-nums",
                    wrong ? "shake-hard" : ""
                  )}
                >
                  {quiz.question}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {quiz.options.map((o) => (
                    <Button
                      key={o}
                      variant="outline"
                      disabled={busy}
                      onClick={() => solve(o)}
                      className="h-11 rounded-xl text-lg font-black tabular-nums"
                    >
                      {o}
                    </Button>
                  ))}
                </div>
                {wrong && (
                  <p className="mt-3 text-center text-[10px] font-black uppercase tracking-widest text-hot">
                    wrong. hands checked. new riddle.
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            {CONSEQUENCES}
            <StarPicker kind="choke" value={rating} onChange={setRating} />
            <MessageField
              kind="choke"
              onChange={setPrompt}
              label="lore for the receipt — deck it or ride bare"
            />
            {me?.handle && (
              <label
                htmlFor="choke-show-id"
                className="flex cursor-pointer items-center justify-between rounded-xl border border-border/60 px-3 py-2.5"
              >
                <span className="text-xs font-bold text-muted-foreground">
                  ride public as{" "}
                  <span className="text-foreground">@{me.handle}</span> — feed + receipt
                </span>
                <input
                  id="choke-show-id"
                  type="checkbox"
                  checked={showIdentity}
                  onChange={(e) => setShowIdentity(e.target.checked)}
                  className="size-4 accent-hot"
                />
              </label>
            )}
            {!showIdentity && (
              <p className="text-center text-[10px] text-muted-foreground/70">
                staying anon — the choke lands tagged anon#, your name doesn&apos;t
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onOpenChange(false)}
                className="h-12 flex-1 rounded-2xl font-black uppercase"
              >
                nvm
              </Button>
              <Button
                onClick={choke}
                disabled={busy}
                className="h-12 flex-1 rounded-2xl border-2 border-hot/60 bg-hot/20 text-base font-black uppercase tracking-tight text-foreground hover:bg-hot/30 hover:text-foreground disabled:opacity-50"
              >
                {busy ? <Loader2 className="size-5 animate-spin" /> : "choke it"}
              </Button>
            </div>
            {me?.handle && (
              <p className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                choking as <span className="text-foreground">@{me.handle}</span>
              </p>
            )}
          </div>
        )}

        {stage === "quiz" && <div className="mt-1">{CONSEQUENCES}</div>}
      </DialogContent>
    </Dialog>
  );
}
