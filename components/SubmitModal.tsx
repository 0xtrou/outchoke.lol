"use client";

import { useEffect, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { blip } from "@/lib/sfx";
import { Logo } from "@/components/Logo";
import { ProjectGlyph } from "@/components/IconGlyph";
import { SignInButton } from "@/components/SignInButton";
import { useSession } from "@/components/SessionProvider";
import { PROJECT_ICON_KEYS, type ProjectIconKey } from "@/lib/icons";

const ICON_PICKS = PROJECT_ICON_KEYS;

interface SubmitModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}

export function SubmitModal({ open, onOpenChange, onSubmitted }: SubmitModalProps) {
  const [icon, setIcon] = useState<ProjectIconKey>("package");
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [tagline, setTagline] = useState("");
  const [loading, setLoading] = useState(false);
  const [crawling, setCrawling] = useState(false);
  const [fetched, setFetched] = useState(false);
  // Identity is seeded server-side (no post-mount fetch → no flicker).
  const { user: sessionUser, refresh } = useSession();
  const authed = Boolean(sessionUser);

  // Re-check once per open so a login in another tab unlocks the dialog.
  useEffect(() => {
    if (!open) return;
    void refresh();
  }, [open, refresh]);

  // Crawler: fetch the site and prefill name + tagline for confirmation.
  async function crawl() {
    if (crawling || !domain.trim()) return;
    setCrawling(true);
    try {
      const res = await fetch(BASE_PATH + "/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain }),
      });
      const data = (await res.json()) as { ok?: boolean; name?: string; tagline?: string; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "crawl failed");
      if (data.name) setName(data.name.slice(0, 16));
      if (data.tagline) setTagline(data.tagline.slice(0, 80));
      setFetched(true);
      blip();
      toast.success("fetched — confirm or edit before submitting.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "crawl failed");
    } finally {
      setCrawling(false);
    }
  }

  async function submit() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch(BASE_PATH + "/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, domain, tagline, icon }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; rid?: number | null };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "submit failed");
      blip();
      toast.success(
        data.rid ? `on the board — receipt #${data.rid} minted. now pump it or get pumped.` : "on the board. now pump it or get pumped."
      );
      onOpenChange(false);
      setName("");
      setDomain("");
      setTagline("");
      setIcon("package");
      onSubmitted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "submit failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed inset-0 z-[999] h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 rounded-none border-0 overflow-y-auto sm:inset-auto sm:left-[50%] sm:top-[50%] sm:h-auto sm:max-h-[90dvh] sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl sm:overflow-visible">
        <DialogHeader>
          <DialogTitle className="font-black uppercase tracking-tight">
            submit your site
          </DialogTitle>
          <DialogDescription>
            auto-live on the board. no review. no mercy. site must be online over https — dead links get bounced. 3/hour max.
          </DialogDescription>
        </DialogHeader>

        {!authed ? (
          // Same sign-in card pattern as the choke modal — one visual
          // language for "account required" across the app.
          <div className="mt-2 space-y-3">
            <div className="rounded-2xl border border-border/60 p-4 text-center">
              <p className="text-sm font-black uppercase tracking-tight text-glow text-primary">
                account required
              </p>
              <p className="mt-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                no anon submissions — sign in with email, then list your site
              </p>
            </div>
            <SignInButton label="sign in to submit" intent="submit" />
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-11 w-full rounded-2xl font-black uppercase"
            >
              nvm
            </Button>
          </div>
        ) : (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sub-domain" className="text-xs text-muted-foreground">
              domain *
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="sub-domain"
                value={domain}
                onChange={(e) => {
                  setDomain(e.target.value.toLowerCase().slice(0, 60));
                  setFetched(false);
                }}
                placeholder="godbless.lol — any domain works"
                className="h-10 rounded-xl"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={crawl}
                disabled={crawling || !domain.trim()}
                className="h-10 shrink-0 rounded-xl font-black uppercase"
                aria-label="fetch site info"
              >
                {crawling ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                fetch
              </Button>
            </div>
            {fetched && (
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
                fetched from the site — review + confirm below
              </p>
            )}
            <p className="text-[10px] text-muted-foreground/70">
              must load over https — offline sites can&apos;t ride the wave
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="sub-name" className="text-xs text-muted-foreground">
                name
              </Label>
              <Input
                id="sub-name"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 16))}
                placeholder="auto from domain"
                className="h-10 rounded-xl"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">logo</Label>
              <div className="flex items-center gap-3">
                <Logo
                  key={domain || "empty"}
                  projectId={domain || "outchoke.lol"}
                  icon={icon}
                  alt="logo preview"
                  className="h-16 w-16 shrink-0"
                />
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    live preview from the domain
                  </p>
                  <p className="text-[10px] text-muted-foreground/70">
                    no favicon? the fallback icon below ships instead
                  </p>
                </div>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {ICON_PICKS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setIcon(e)}
                    className={`rounded-lg border px-1.5 py-1 transition-transform active:scale-90 ${
                      icon === e ? "border-primary bg-primary/15 scale-110" : "border-transparent"
                    }`}
                    aria-label={`icon ${e}`}
                    aria-pressed={icon === e}
                  >
                    <ProjectGlyph icon={e} aria-hidden className="size-4" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sub-tagline" className="text-xs text-muted-foreground">
              tagline (80 max)
            </Label>
            <Input
              id="sub-tagline"
              value={tagline}
              onChange={(e) => setTagline(e.target.value.slice(0, 80))}
              placeholder="it's like x but for y"
              className="h-10 rounded-xl"
            />
          </div>
        </div>
        )}

        <DialogFooter>
          {authed && (
            <Button
              onClick={submit}
              disabled={loading || !domain.trim()}
              className="w-full rounded-xl font-black uppercase"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : "put me on the board"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
