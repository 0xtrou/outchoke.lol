import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { store } from "@/lib/store";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";
import { fmtInt, toPower } from "@/lib/power";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Transaction receipt",
  robots: { index: false, follow: false },
};

const MONEY = (storedCents: number) => `$${(storedCents / 100).toFixed(2)}`;

/** Formal, print-optimized transaction document. Session-owned: another
 *  account's rid resolves as 404. Replaces the generated-PDF approach —
 *  the browser's own print pipeline produces the paper/PDF artifact. */
export default async function ConsoleReceiptPage({
  params,
}: {
  params: Promise<{ rid: string }>;
}) {
  const jar = await cookies();
  const session = verifySessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!session) notFound();

  const { rid: ridRaw } = await params;
  if (!/^\d{1,12}$/.test(ridRaw)) notFound();
  const row = await store.powerLedgerRow(session.sub, Number(ridRaw)).catch(() => null);
  if (!row) notFound();

  const when = new Date(row.ts);
  const whenUtc = when.toISOString().slice(0, 19).replace("T", " ") + " UTC";
  const power = `${fmtInt(toPower(row.powerStored))} power`;
  const ref = `OCK-${String(row.rid).padStart(8, "0")}`;

  let title = "";
  type DocRow = [string, string];
  const details: DocRow[] = [];
  const terms: DocRow[] = [];

  if (row.kind === "pack") {
    title = "Receipt of Transfer — Account Credit Purchase";
    details.push(
      ["Description", "POWER account credit (top-up)"],
      ["Status", "Completed"],
      ["Credit issued", power],
      ["Amount charged", row.paidCentsStored > 0 ? MONEY(row.paidCentsStored) : "Per checkout"],
      ["Payment processor", "MoonPay Commerce — direct wallet/card settlement"],
    );
    terms.push(
      ["Nature of value", "Prepaid closed-loop site credit"],
      ["Refund policy", "Non-refundable; no cash value; does not expire"],
      ["Disputes", "Filing a payment dispute voids the remaining balance of this account"]
    );
  } else if (row.kind === "grant") {
    title = "Receipt of Transfer — Promotional Credit";
    details.push(
      ["Description", "POWER welcome grant"],
      ["Status", "Issued"],
      ["Credit issued", power],
      ["Consideration", "None; granted by the platform at no charge"],
      ["Expiry", "None"],
    );
    terms.push(
      ["Redeemability", "Usable exclusively to pump projects on OUTCHOKE.LOL"],
      ["Nature of value", "No cash value; non-transferable; non-refundable"]
    );
  } else {
    title = "Receipt of Transfer — Board Pump";
    details.push(
      ["Description", "Board pump (power expenditure)"],
      ["Status", "Final; applied instantly to the public leaderboard"],
      ["Project", row.projectId],
      ["Power spent", power],
      ["Credit pack", row.label ? row.label.toUpperCase() : "-"],
      ["Public record", `outchoke.lol/receipts/pump/${row.rid}`]
    );
    terms.push(
      ["Linked quote", row.msg ? `“${row.msg}”` : "Not attached"],
      ["Ledger entry", `Append-only receipts table, entry #${row.rid}`]
    );
  }

  return (
    <>
      <style
        // global print reset for THIS document: strip app chrome and tickers,
        // kill backgrounds — the article prints as a clean white sheet
        dangerouslySetInnerHTML={{
          __html: `@media print {
            nav, [data-chromehide="print"], .ticker-host,
            [role="dialog"], .print-chrome { display: none !important; }
            html, body { background: #ffffff !important; }
          }`,
        }}
      />
      <div className="print-chrome mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/console"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#666666] hover:text-black"
          >
            <ArrowLeft className="size-3.5" aria-hidden /> Back to console
          </Link>
          <PrintButton />
        </div>
      </div>

      <article className="print-root mx-auto max-w-2xl px-4 pb-24 sm:px-6">
        {/* formal document sheet */}
        <div className="rounded-sm border border-neutral-300 bg-white p-10 text-black shadow-sm print:border-0 print:shadow-none sm:p-14">
          {/* letterhead */}
          <header className="flex items-start justify-between border-b-2 border-black pb-6">
            <div>
              {/* official wordmark, unchanged — sits on its own ink tile so the
                  original colors stay exact on white paper */}
              <span className="inline-flex items-center rounded-lg bg-[#0a0a0f] px-3 py-2 text-white">
                <BrandLogo />
              </span>
              <p className="mt-1.5 text-[11px] uppercase tracking-widest text-neutral-500">
                The internet&apos;s scoreboard
              </p>
            </div>
            <div className="text-right text-[11px] leading-relaxed text-neutral-600">
              <p className="font-bold text-black">OUTCHOKE</p>
              <p>x.com/_trou3</p>
              <p>Document {ref}</p>
            </div>
          </header>

          <h1 className="mt-8 text-xl font-bold tracking-tight">{title}</h1>
          <table className="mt-2 w-full text-[11px] text-neutral-600">
            <tbody>
              <tr>
                <td className="py-0.5 pr-4 align-top">Issued to</td>
                <td className="py-0.5">@{session.handle}</td>
              </tr>
              <tr>
                <td className="py-0.5 pr-4 align-top">Issued at</td>
                <td className="py-0.5">{whenUtc}</td>
              </tr>
            </tbody>
          </table>

          {/* details */}
          <h2 className="mt-8 text-[11px] font-black uppercase tracking-widest text-neutral-500">
            Transaction details
          </h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {details.map(([k, v]) => (
                <tr key={k} className="border-b border-neutral-200 last:border-0">
                  <td className="w-44 py-2 pr-4 align-top text-neutral-500">{k}</td>
                  <td className="py-2 font-semibold break-words">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* terms */}
          <h2 className="mt-8 text-[11px] font-black uppercase tracking-widest text-neutral-500">Terms</h2>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {terms.map(([k, v]) => (
                <tr key={k} className="border-b border-neutral-200 last:border-0">
                  <td className="w-44 py-2 pr-4 align-top text-neutral-500">{k}</td>
                  <td className="py-2 break-words">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <footer className="mt-10 border-t border-neutral-300 pt-4 text-[11px] leading-relaxed text-neutral-500">
            This document is a system-generated record of an account activity on OUTCHOKE.LOL.
            POWER is a closed-loop prepaid site credit: it carries no cash value, cannot be redeemed,
            sold or transferred, and confers no ownership, equity or financial rights of any kind.
            Verify against ledger entry #{row.rid}.
          </footer>
        </div>
      </article>
    </>
  );
}
