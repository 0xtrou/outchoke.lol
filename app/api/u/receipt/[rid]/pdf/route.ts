import { store } from "@/lib/store";
import { rateLimit, clientIp } from "@/lib/ratelimit";
import { sessionFromCookieHeader } from "@/lib/session";
import { fmtInt, toPower } from "@/lib/power";
import { buildPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MONEY = (storedCents: number) =>
  `$${(storedCents / 100).toFixed(2)}`;

/** Formal transaction receipt PDF for ONE of the account's own ledger rows.
 *  Session-scoped: rows belonging to other accounts resolve as 404. */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ rid: string }> }
) {
  const session = sessionFromCookieHeader(req.headers.get("cookie"));
  if (!session) {
    return Response.json({ error: "sign in" }, { status: 401 });
  }
  if (!(await rateLimit("receiptpdf", clientIp(req), 20, 60))) {
    return Response.json({ error: "slow down" }, { status: 429 });
  }
  const { rid: ridRaw } = await ctx.params;
  if (!/^\d{1,12}$/.test(ridRaw)) {
    return Response.json({ error: "bad id" }, { status: 400 });
  }
  const row = await store.powerLedgerRow(session.sub, Number(ridRaw)).catch(() => null);
  if (!row) {
    return Response.json({ error: "not found" }, { status: 404 });
  }

  const when = new Date(row.ts);
  const whenUtc = when.toISOString().slice(0, 19).replace("T", " ") + " UTC";
  const power = fmtInt(toPower(row.powerStored));

  let title: string;
  const sections: { heading?: string; pairs: [string, string][] }[] = [];

  if (row.kind === "pack") {
    title = "POWER TOP-UP RECEIPT";
    sections.push({
      heading: "Transaction details",
      pairs: [
        ["TYPE", "Account credit purchase (POWER top-up)"],
        ["STATUS", "Completed"],
        ["POWER CREDITED", `${power} PWR`],
        ["AMOUNT CHARGED", row.paidCentsStored > 0 ? MONEY(row.paidCentsStored) : "Per checkout"],
        ["PAYMENT PROCESSOR", "Polar (polar.sh) — merchant of record"],
      ],
    });
    sections.push({
      heading: "Settlement",
      pairs: [
        ["VALUE", "Prepaid site credit, applied in full at purchase"],
        ["REFUNDS", "Non-refundable · no cash value · never expires"],
        ["CHARGEBACKS", "Filing a payment dispute voids the remaining balance on this account"],
      ],
    });
  } else if (row.kind === "grant") {
    title = "POWER GRANT CERTIFICATE";
    sections.push({
      heading: "Grant details",
      pairs: [
        ["TYPE", "Promotional account credit (welcome grant)"],
        ["POWER GRANTED", `${power} PWR`],
        ["CONSIDERATION", "None — issued by the platform at no charge"],
        ["EXPIRY", "None"],
      ],
    });
    sections.push({
      heading: "Terms",
      pairs: [
        ["REDEEMABILITY", "Usable exclusively for pumping projects on OUTCHOKE.LOL"],
        ["VALUE", "No cash value · non-transferable · non-refundable"],
      ],
    });
  } else {
    title = "PUMP TRANSACTION RECEIPT";
    sections.push({
      heading: "Transaction details",
      pairs: [
        ["TYPE", "Board pump (power spend)"],
        ["STATUS", "Final — applied instantly to the public leaderboard"],
        ["PROJECT", row.projectId],
        ["POWER SPENT", `${power} PWR`],
        ["SIZE BAND", row.label ? row.label.toUpperCase() : "-"],
        ["PUBLIC RECEIPT", `https://outchoke.lol/receipts/pump/${row.rid}`],
      ],
    });
    sections.push({
      heading: "Linked public record",
      pairs: [
        ["QUOTE", row.msg ? `"${row.msg}"` : "Not attached"],
        ["LEDGER ENTRY", `Append-only receipts table, entry #${row.rid}`],
      ],
    });
  }

  const pdf = buildPdf({
    brand: "OUTCHOKE.LOL",
    title,
    sublines: [
      `Issued to: @${session.handle}`,
      `Issued at: ${whenUtc}`,
      `Document reference: OCK-${String(row.rid).padStart(8, "0")}`,
      "",
    ],
    columns: [],
    rows: [],
    sections,
    footerLines: [
      "This document is a system-generated record of an account activity on OUTCHOKE.LOL.",
      "POWER is a closed-loop prepaid site credit: it has no cash value, cannot be redeemed,",
      "sold or transferred, and confers no ownership, equity or financial rights of any kind.",
      "Verify against ledger entry #" + row.rid + " · support: x.com/_trou3",
    ],
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="outchoke-receipt-${row.rid}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

