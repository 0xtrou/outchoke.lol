import type { Metadata } from "next";
import { StageChrome } from "@/components/StageChrome";
import { TwitterButton } from "@/components/TwitterButton";
import { WalletProfile } from "@/components/WalletProfile";
import { store } from "@/lib/store";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { cookies } from "next/headers";
import { toPower } from "@/lib/power";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ur wallet",
  robots: { index: false },
};

/** Private profile — total power, welcome claim, own-ledger history w/
 *  receipt links and a downloadable statement. */
export default async function WalletPage() {
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);

  return (
    <>
      <StageChrome />
      <main className="page-shell flex h-[100dvh] flex-col overflow-y-auto no-scrollbar">
        <div className="mx-auto w-full max-w-2xl px-4 pb-16 pt-20 sm:px-6">
          {!session ? (
            <div className="glass mt-24 rounded-3xl border border-white/10 p-8 text-center">
              <h1 className="text-3xl font-black uppercase tracking-tighter">ur wallet</h1>
              <p className="mx-auto mt-3 max-w-sm text-sm font-bold text-muted-foreground">
                sign in to see ur power balance, spending history, receipts and ur downloadable statement.
              </p>
              <div className="mt-6 flex justify-center">
                <TwitterButton label="sign in to open ur wallet" />
              </div>
            </div>
          ) : (
            <WalletServer sub={session.sub} />
          )}
        </div>
      </main>
    </>
  );
}

async function WalletServer({ sub }: { sub: string }) {
  const [{ rows, total }, wallet] = await Promise.all([
    store.powerLedger(sub, 1, 25).catch(() => ({ rows: [], total: 0 })),
    store.powerWallet(sub).catch(() => ({ power: 0, claimed: true })),
  ]);

  return (
    <WalletProfile
      total={total}
      initialPower={toPower(wallet.power)}
      initialClaimed={wallet.claimed}
      initialRows={rows.map((r) => ({
        rid: r.rid,
        kind: r.kind,
        projectId: r.projectId,
        ts: r.ts,
        power: toPower(r.powerStored),
        flow: r.flow,
        label: r.label,
        msg: r.msg,
      }))}
    />
  );
}
