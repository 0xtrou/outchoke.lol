"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Skull } from "lucide-react";
import { toast } from "sonner";
import { watchChoke } from "@/lib/chokeWatch";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { RankedProject } from "@/lib/types";

interface ChokeModalProps {
  project: RankedProject;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEngage?: (projectId: string, delta?: number) => void;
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

type Stage = "quiz" | "confirm" | "sending";

/**
 * CHOKE flow, in order: solve the server captcha → confirm you accept the
 * consequences → the choke lands, the victim's site opens in a new tab and
 * the app reloads. One choke per 30s per IP, enforced server-side.
 */
export function ChokeModal({ project, open, onOpenChange, onEngage }: ChokeModalProps) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [stage, setStage] = useState<Stage>("quiz");
  const [proof, setProof] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);

  const loadQuiz = useCallback(async () => {
    setQuiz(null);
    setProof(null);
    setStage("quiz");
    try {
      const res = await fetch("/api/choke", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setQuiz((await res.json()) as Quiz);
    } catch {
      toast.error("captcha machine broke. try again");
    }
  }, []);

  useEffect(() => {
    if (open) void loadQuiz();
  }, [open, loadQuiz]);

  function solve(option: number) {
    if (!quiz || stage !== "quiz") return;
    setStage("sending");
    (async () => {
      try {
        const res = await fetch("/api/choke/verify", {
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

  function choke() {
    if (!proof || stage !== "confirm") return;
    setStage("sending");
    // Form POST → server validates, writes the receipt and 302s straight to
    // the victim's site in a new tab. No client-side counting, no reload —
    // the live feed lands the choke event within ~1s.
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/api/choke";
    form.target = "_blank";
    const add = (k: string, v: string) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = k;
      input.value = v;
      form.appendChild(input);
    };
    add("projectId", project.id);
    if (proof) add("proof", proof);
    add("clientId", getClientIdSafe());
    document.body.appendChild(form);
    form.submit();
    form.remove();

    // Confirmation comes from the live feed: our own clicks event carries
    // forClient=clientId. Silence after 8s = it didn't land (cooldown race,
    // stale proof). Either way the popup is already on the victim's site.
    const clientId = getClientIdSafe();
    let confirmed = false;
    const unwatch = watchChoke(clientId, () => {
      confirmed = true;
      toast.success(`choked ${project.name}. price feels it. 🫳`);
    });
    setTimeout(() => {
      unwatch();
      if (!confirmed) toast.message("that choke didn't land — hands tired? solve again");
    }, 8000);

    onEngage?.(project.id);
    toast.info(`visiting ${project.name}… 🫳`);
    setTimeout(() => onOpenChange(false), 900);
  }

  const busy = stage === "sending";

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-sm rounded-3xl border-hot/50 p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-black uppercase tracking-tighter">
            <Skull className="size-5 text-hot" /> choke {project.name}?
          </DialogTitle>
          <DialogDescription className="text-[11px] font-bold uppercase tracking-widest">
            pushes their $ per choke DOWN. it costs you something too.
          </DialogDescription>
        </DialogHeader>

        {stage !== "confirm" ? (
          <div className="mt-2 rounded-2xl border border-border/60 p-4">
            <p className="text-center text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              🤖 prove you have hands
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
                    wrong. hands checked. new riddle. 💀
                  </p>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            <ul className="space-y-1.5 rounded-2xl border border-border/60 p-4 text-[11px] font-bold text-muted-foreground">
              <li>🫳 their $/choke drops — the candles bleed</li>
              <li>🚪 you get escorted to their site (they get the visit — win win)</li>
              <li>🔄 board updates live. no reload needed</li>
              <li>⏳ 30s cooldown before your next choke, same IP</li>
            </ul>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => onOpenChange(false)}
                className="h-12 flex-1 rounded-2xl font-black uppercase"
              >
                nvm 🏳️
              </Button>
              <Button
                onClick={choke}
                disabled={busy}
                className="h-12 flex-1 rounded-2xl border-2 border-hot/60 bg-hot/20 text-base font-black uppercase tracking-tight text-foreground hover:bg-hot/30 hover:text-foreground"
              >
                {busy ? <Loader2 className="size-5 animate-spin" /> : "choke it 🫳"}
              </Button>
            </div>
          </div>
        )}

        {stage !== "confirm" && (
          <ul className="mt-1 space-y-1 text-[11px] font-bold text-muted-foreground">
            <li>🫳 their $/choke drops — the candles bleed</li>
            <li>🚪 you get escorted to their site (they get the visit — win win)</li>
            <li>🔄 board updates live. no reload needed</li>
            <li>⏳ 30s cooldown before your next choke, same IP</li>
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
