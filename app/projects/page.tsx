import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronLeft, ChevronRight, Eye, FolderKanban } from "lucide-react";
import { StageChrome } from "@/components/StageChrome";
import { SignInButton } from "@/components/SignInButton";
import { Logo } from "@/components/Logo";
import { OpenSubmitButton } from "@/components/OpenSubmitButton";
import { store } from "@/lib/store";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { fmtInt, toPower } from "@/lib/power";
import { TimeStamp } from "@/lib/time";
import { receiptHref } from "@/lib/receipts";
import { projectIconKey } from "@/lib/icons";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PER_PAGE = 10;

export const metadata: Metadata = {
  title: "my projects",
  robots: { index: false, follow: false },
};

/** Session-owned listings — private to the signed-in account. Reads ride
 *  the session sub server-side (fail-closed); no session renders sign-in. */
export default async function MyProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);

  if (!session) {
    return (
      <>
        <StageChrome />
        <main className="page-shell flex h-[100dvh] flex-col overflow-y-auto no-scrollbar">
          <div className="content-wide pb-16 pt-24">
            <div className="glass mt-24 rounded-3xl border border-white/10 p-8 text-center">
              <h1 className="text-3xl font-black uppercase tracking-tighter">my projects</h1>
              <p className="mx-auto mt-3 max-w-md text-sm font-bold text-muted-foreground">
                Sign in to see the listings you put on the board and how each one is doing.
              </p>
              <div className="mt-6 flex justify-center">
                <SignInButton label="Sign in" className="max-w-xs" />
              </div>
            </div>
          </div>
        </main>
      </>
    );
  }

  const sp = await searchParams;
  const rawPage = Number.parseInt(sp.page ?? "1", 10);
  let data;
  try {
    data = await store.myProjects(session.sub, Number.isFinite(rawPage) ? rawPage : 1, PER_PAGE);
  } catch {
    data = { total: 0, pages: 1, page: 1, rows: [] };
  }
  // trust the RPC's clamped page (it re-clamps against real page count)
  const page = Math.min(Math.max(data.page || 1, 1), Math.max(1, data.pages));

  return (
    <>
      <StageChrome />
      <main className="page-shell">
        <div className="content-wide pb-16 pt-24">
          <div className="rounded-3xl border border-border/60 bg-background/40 p-6 text-center sm:p-8">
            <div className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              <FolderKanban className="size-3.5" aria-hidden />
              private console
            </div>
            <h1 className="mt-2 text-3xl font-black uppercase tracking-tighter">my projects</h1>
            <p className="mt-2 text-sm font-bold text-muted-foreground">
              {data.total > 0
                ? `${fmtInt(data.total)} listing${data.total === 1 ? "" : "s"} on the board · only you can see this page`
                : "only you can see this page"}
            </p>
          </div>

          {data.rows.length > 0 ? (
            <>
              <h2 className="mt-8 text-xs font-black uppercase tracking-widest text-muted-foreground">
                your listings ({fmtInt(data.total)})
              </h2>
              <div className="mt-3 overflow-x-auto rounded-2xl border border-border/60">
                <table className="w-full table-fixed min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground">
                      <th className="px-3 py-2.5 font-black">project</th>
                      <th className="w-20 px-2 py-2.5 text-right font-black">power</th>
                      <th className="w-16 px-2 py-2.5 text-right font-black">pumps</th>
                      <th className="w-16 px-2 py-2.5 text-right font-black">chokes</th>
                      <th className="w-16 px-2 py-2.5 text-right font-black">
                        <span className="inline-flex items-center gap-1">
                          <Eye aria-hidden className="size-3" /> views
                        </span>
                      </th>
                      <th className="w-24 px-2 py-2.5 text-right font-black">listed</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {data.rows.map((r) => (
                      <tr key={r.id} className="border-b border-border/40 last:border-0">
                        <td className="px-3 py-2.5">
                          <Link
                            href={`/product/${r.id}/details`}
                            className="flex items-center gap-2 font-black uppercase hover:text-primary"
                          >
                            <Logo
                              projectId={r.id}
                              icon={projectIconKey(r.icon)}
                              alt={`${r.name} logo`}
                              className="h-6 w-6"
                            />
                            <span>
                              {r.name}
                              <span className="ml-1.5 text-[10px] font-bold normal-case text-muted-foreground">
                                {r.domain}
                              </span>
                            </span>
                          </Link>
                          {r.tagline && (
                            <p className="mt-0.5 max-w-[280px] truncate pl-8 text-[11px] font-bold text-muted-foreground">
                              {r.tagline}
                            </p>
                          )}
                        </td>
                        <td className="w-20 px-2 py-2.5 text-right font-black text-primary">
                          {fmtInt(toPower(Number(r.usdCents)))}
                        </td>
                        <td className="w-16 px-2 py-2.5 text-right">{Number(r.votes).toLocaleString("en-US")}</td>
                        <td className="w-16 px-2 py-2.5 text-right">{Number(r.chokes).toLocaleString("en-US")}</td>
                        <td className="w-16 px-2 py-2.5 text-right">{Number(r.views).toLocaleString("en-US")}</td>
                        <td className="w-24 px-2 py-2.5 text-right">
                          {receiptHref("submit", r.rid) ? (
                            <Link
                              href={receiptHref("submit", r.rid)!}
                              className="font-bold hover:text-primary"
                            >
                              <TimeStamp ts={r.ts} />
                            </Link>
                          ) : (
                            <TimeStamp ts={r.ts} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {data.pages > 1 && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  {page > 1 && (
                    <Link
                      href={`/projects?page=${page - 1}`}
                      aria-label="previous page"
                      prefetch={false}
                      className="glass flex size-9 items-center justify-center rounded-full border"
                    >
                      <ChevronLeft className="size-4" />
                    </Link>
                  )}
                  {Array.from({ length: data.pages }).map((_, i) => (
                    <Link
                      key={i}
                      href={`/projects?page=${i + 1}`}
                      prefetch={false}
                      aria-label={`page ${i + 1}`}
                      aria-current={i + 1 === page}
                      className={cn(
                        "flex size-9 items-center justify-center rounded-full border text-xs font-black tabular-nums transition-colors",
                        i + 1 === page
                          ? "border-primary bg-primary text-black"
                          : "glass border-border text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {i + 1}
                    </Link>
                  ))}
                  {page < data.pages && (
                    <Link
                      href={`/projects?page=${page + 1}`}
                      aria-label="next page"
                      prefetch={false}
                      className="glass flex size-9 items-center justify-center rounded-full border"
                    >
                      <ChevronRight className="size-4" />
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mx-auto mt-8 max-w-xl rounded-3xl border border-dashed border-border/60 p-8 text-center">
              <p className="text-sm font-bold text-muted-foreground">
                nothing here yet — your submissions land on this board once you list them.
              </p>
              <div className="mt-5 flex justify-center">
                <OpenSubmitButton />
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-xs text-muted-foreground">
            every row is yours alone: identity rides your email sign-in, counts fold live off the ledger.
          </p>
        </div>
      </main>
    </>
  );
}
