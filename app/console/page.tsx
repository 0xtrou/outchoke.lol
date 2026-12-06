import type { Metadata } from "next";
import { StageChrome } from "@/components/StageChrome";
import { SignInButton } from "@/components/SignInButton";
import { ConsoleProfile } from "@/components/ConsoleProfile";
import { AccountHistory } from "@/components/AccountHistory";
import { store } from "@/lib/store";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { cookies } from "next/headers";
import { toPower } from "@/lib/power";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "console",
  robots: { index: false },
};

/** The console — available balance, today's free POWER claim, the credit
 *  history with search and printable records, plus the account-wide action
 *  receipt history. */
export default async function ConsolePage() {
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);

  return (
    <>
      <StageChrome />
      <main className="page-shell flex h-[100dvh] flex-col overflow-y-auto no-scrollbar">
        <div className="content-wide pb-16 pt-24">
          {!session ? (
            <div className="glass mt-24 rounded-3xl border border-white/10 p-8 text-center">
              <h1 className="text-3xl font-black uppercase tracking-tighter">console</h1>
              <p className="mx-auto mt-3 max-w-md text-sm font-bold text-muted-foreground">
                Sign in to claim your free daily POWER, see your balance, and review the
                complete history with printable records.
              </p>
              <div className="mt-6 flex justify-center">
                <SignInButton label="Sign in" className="max-w-xs" />
              </div>
            </div>
          ) : (
            <ConsoleServer sub={session.sub} />
          )}
        </div>
      </main>
    </>
  );
}

async function ConsoleServer({ sub }: { sub: string }) {
  const [{ rows, total }, balance] = await Promise.all([
    store.powerLedger(sub, 1, 10, "in").catch(() => ({ rows: [], total: 0 })),
    store.powerBalance(sub).catch(() => 0),
  ]);

  return (
    <>
      <ConsoleProfile
        initialTotal={total}
        initialPower={toPower(balance)}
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

      <div className="glass mt-5 overflow-hidden rounded-3xl border border-white/10">
        <div className="border-b border-white/10 px-5 py-3.5 sm:px-6">
          <p className="text-[10px] font-black uppercase tracking-[0.28em] text-muted-foreground">
            Account history — every pump, choke and listing you minted, anon included
          </p>
        </div>
        {/* no fixed height: the table scales to its page of items, never scrolls */}
        <div className="px-2 py-3 sm:px-3">
          <AccountHistory />
        </div>
      </div>
    </>
  );
}
