"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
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

const EMOJI_PICKS = ["📦", "🚀", "🔮", "🧠", "🐸", "🍌", "🛠️", "🎧", "🐙", "💀"];

interface SubmitModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted: () => void;
}

export function SubmitModal({ open, onOpenChange, onSubmitted }: SubmitModalProps) {
  const [emoji, setEmoji] = useState("📦");
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [tagline, setTagline] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, domain, tagline, emoji }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "submit failed");
      blip();
      toast.success("on the board. now pump it or get pumped.");
      onOpenChange(false);
      setName("");
      setDomain("");
      setTagline("");
      setEmoji("📦");
      onSubmitted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "submit failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-black uppercase tracking-tight">
            submit ur .lol 🏕️
          </DialogTitle>
          <DialogDescription>
            auto-live on the board. no review. no mercy. 3/hour max.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sub-domain" className="text-xs text-muted-foreground">
              domain *
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="sub-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value.toLowerCase().slice(0, 40))}
                placeholder="godbless"
                className="h-10 rounded-xl"
              />
              <span className="text-sm font-black text-muted-foreground">.lol</span>
            </div>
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
              <Label className="text-xs text-muted-foreground">emoji</Label>
              <div className="flex flex-wrap gap-1">
                {EMOJI_PICKS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setEmoji(e)}
                    className={`rounded-lg border px-1.5 py-0.5 text-base transition-transform active:scale-90 ${
                      emoji === e ? "border-primary bg-primary/15 scale-110" : "border-transparent"
                    }`}
                    aria-label={`emoji ${e}`}
                  >
                    {e}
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

        <DialogFooter>
          <Button
            onClick={submit}
            disabled={loading || !domain.trim()}
            className="w-full rounded-xl font-black uppercase"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : "put me on the board"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
