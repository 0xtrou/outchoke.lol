import { ImageResponse } from "next/og";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { ReceiptOg, OG_SIZE } from "@/components/og/ReceiptOg";
import { store } from "@/lib/store";
import { loadOgData } from "@/lib/ogData";
import { getOgFonts } from "@/lib/og-font";

// lib/time is a client module ("use client") — invoking timeAgo() during this
// server render throws at runtime, so format the delta here instead.
dayjs.extend(relativeTime);
const agoText = (ts: number) => dayjs(ts).fromNow();

// D1 is only reachable per request (never at build): render on demand.
export const dynamic = "force-dynamic";
export const alt = "receipt on OUTCHOKE.LOL";
export const size = OG_SIZE;

function NotFoundCard() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#060608",
          color: "#a1a1aa",
          fontSize: 48,
          fontWeight: 900,
          letterSpacing: "-0.02em",
        }}
      >
        receipt not found
      </div>
    ),
    { ...OG_SIZE }
  );
}

// flat URL shape: /receipts/:rid/opengraph-image — kind resolved off the ledger.
export default async function ReceiptOgImage({
  params,
}: {
  params: Promise<{ rid: string }>;
}) {
  const { rid } = await params;

  if (!/^\d{1,12}$/.test(rid)) return NotFoundCard();
  const num = Number(rid);
  if (num < 1) return NotFoundCard();

  const receipt = await store.receiptPublicById(num).catch(() => null);
  if (!receipt) return NotFoundCard();

  const who = receipt.twHandle
    ? `@${receipt.twHandle}`
    : receipt.who || "anon";
  const logoDataUri = await loadOgData(receipt.projectId).then((d) => d.logoDataUri);

  return new ImageResponse(
    <ReceiptOg
      projectId={receipt.projectId}
      kind={receipt.kind}
      rid={receipt.rid}
      who={who}
      amountCents={receipt.amountCents}
      msg={receipt.msg ?? ""}
      ts={receipt.ts}
      ago={agoText(receipt.ts)}
      logoDataUri={logoDataUri}
    />,
    { ...OG_SIZE, fonts: await getOgFonts() }
  );
}
