import { ImageResponse } from "next/og";
import { ReceiptOg, OG_SIZE } from "@/components/og/ReceiptOg";
import { store } from "@/lib/store";
import { getOgFonts } from "@/lib/og-font";

const KINDS = new Set(["pump", "choke"]);

export const revalidate = 300;
export const alt = "receipt on OUTCHOKE.LOL";
export const size = OG_SIZE;

export default async function ReceiptOgImage({
  params,
}: {
  params: Promise<{ kind: string; rid: string }>;
}) {
  const { kind, rid } = await params;

  if (!KINDS.has(kind) || !/^\d{1,12}$/.test(rid)) {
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
            color: "#fafafa",
            fontSize: 48,
            fontWeight: 900,
          }}
        >
          receipt not found
        </div>
      ),
      { ...size, fonts: await getOgFonts() }
    );
  }

  const receipt = await store.receiptPublic(kind as "pump" | "choke", Number(rid)).catch(() => null);

  if (!receipt) {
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
            color: "#fafafa",
            fontSize: 48,
            fontWeight: 900,
          }}
        >
          receipt not found
        </div>
      ),
      { ...size, fonts: await getOgFonts() }
    );
  }

  const who = receipt.twHandle
    ? `@${receipt.twHandle}`
    : receipt.name || receipt.donor || "anon";

  let logoDataUri: string | null = null;
  try {
    const { headers } = await import("next/headers");
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    const origin = host ? `${h.get("x-forwarded-proto") ?? "http"}://${host}` : "http://localhost:3000";
    const logoRes = await fetch(`${origin}/api/logo/${encodeURIComponent(receipt.projectId)}`, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 300 },
    });
    if (logoRes.ok) {
      const type = (logoRes.headers.get("content-type") ?? "").split(";")[0];
      if (/^image\/(png|jpeg|jpg|webp|gif)$/.test(type)) {
        const buf = Buffer.from(await logoRes.arrayBuffer());
        if (buf.byteLength > 0 && buf.byteLength <= 900_000) {
          logoDataUri = `data:${type};base64,${buf.toString("base64")}`;
        }
      }
    }
  } catch {
  }

  return new ImageResponse(
    <ReceiptOg
      projectId={receipt.projectId}
      kind={receipt.kind}
      rid={receipt.rid}
      who={who}
      amountCents={receipt.amountCents}
      msg={receipt.msg ?? ""}
      projectEmoji="📦"
      logoDataUri={logoDataUri}
    />,
    { ...size, fonts: await getOgFonts() }
  );
}
