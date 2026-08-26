import { ImageResponse } from "next/og";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { ReceiptOg, OG_SIZE } from "@/components/og/ReceiptOg";
import { store } from "@/lib/store";
import { loadOgData, loadAvatarDataUri } from "@/lib/ogData";
import { TIERS } from "@/lib/tiers";
import { getOgFonts } from "@/lib/og-font";

// lib/time is a client module ("use client") — invoking timeAgo() during this
// server render throws at runtime, so format the delta here instead.
dayjs.extend(relativeTime);
const agoText = (ts: number) => dayjs(ts).fromNow();

const KINDS = new Set(["pump", "choke"]);

export const revalidate = 300;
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

export default async function ReceiptOgImage({
  params,
}: {
  params: Promise<{ kind: string; rid: string }>;
}) {
  const { kind, rid } = await params;

  if (!KINDS.has(kind) || !/^\d{1,12}$/.test(rid)) return NotFoundCard();

  const receipt = await store
    .receiptPublic(kind as "pump" | "choke", Number(rid))
    .catch(() => null);
  if (!receipt) return NotFoundCard();

  const who = receipt.twHandle
    ? `@${receipt.twHandle}`
    : receipt.name || receipt.donor || "anon";
  const tierLabel =
    TIERS.find((t) => t.key === receipt.tier)?.label ?? receipt.tier;
  // same identity face the live page header shows (twAvatar wins over legacy)
  const [logoDataUri, whoAvatarDataUri] = await Promise.all([
    loadOgData(receipt.projectId).then((d) => d.logoDataUri),
    loadAvatarDataUri(receipt.twAvatar || receipt.avatar),
  ]);

  return new ImageResponse(
    <ReceiptOg
      projectId={receipt.projectId}
      kind={receipt.kind}
      rid={receipt.rid}
      who={who}
      amountCents={receipt.amountCents}
      tierLabel={tierLabel}
      msg={receipt.msg ?? ""}
      ts={receipt.ts}
      ago={agoText(receipt.ts)}
      whoAvatarDataUri={whoAvatarDataUri}
      logoDataUri={logoDataUri}
    />,
    { ...OG_SIZE, fonts: await getOgFonts() }
  );
}
