import type { Metadata } from "next";
import { StageChrome } from "@/components/StageChrome";
import { PumperRanks } from "@/components/PumperRanks";
import { store } from "@/lib/store";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "PUMPER RANKS — certified hands only",
  description:
    "the hands behind the wave, ranked. handles optional, anon riders wear a stable anon# tag — just leaderboard chaos.",
  alternates: { canonical: "/u" },
};

export default async function DonorRanksPage() {
  const donors = await store.donorBoard(100).catch(() => []);

  return (
    <>
      <StageChrome />
      <main className="page-shell flex h-[100dvh] flex-col overflow-hidden">
        <div className="h-full">
          <div className="mx-auto h-full w-full max-w-5xl px-4 pb-3 pt-20 sm:px-6">
            <PumperRanks donors={donors} />
          </div>
        </div>
      </main>
    </>
  );
}
