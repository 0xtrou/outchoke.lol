import type { Metadata } from "next";
import { StageChrome } from "@/components/StageChrome";
import { PumperRanks } from "@/components/PumperRanks";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PUMPER RANKS — certified hands only",
  description:
    "the hands behind the wave, ranked. truncated emails only, handles optional, zero financial advice — just leaderboard chaos.",
};

export default async function DonorRanksPage() {
  const donors = await store.donorBoard(100).catch(() => []);

  return (
    <>
      <StageChrome />
      <main className="page-shell">
        <div className="content-wide flex flex-col pb-8 pt-24" style={{ minHeight: "100dvh" }}>
          <h1 className="text-glow shrink-0 text-center text-3xl font-black uppercase tracking-tighter">
            certified pumpers 🤝
          </h1>
          <p className="mt-1 shrink-0 text-center text-sm font-bold text-muted-foreground">
            same board energy, human edition. hands get ranked too.
          </p>
          <div className="mt-4 min-h-0 flex-1">
            <PumperRanks donors={donors} />
          </div>
        </div>
      </main>
    </>
  );
}
