import type { Project } from "@/lib/types";
import { HAND_URI } from "@/lib/brand-image";
import { OG_FAMILY } from "@/lib/og-font";

export const OG_SIZE = { width: 1200, height: 630 };

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const HOT = "#ff2e78";
const INK = "#060608";

function verb(kind: string): string {
  return kind === "choke" ? "choked" : "pumped";
}

function ReceiptBadge({ kind }: { kind: string }) {
  const isChoke = kind === "choke";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        borderRadius: 999,
        border: `2px solid ${isChoke ? "rgba(255,46,120,0.6)" : "rgba(204,255,0,0.6)"}`,
        background: isChoke
          ? "linear-gradient(135deg, rgba(255,46,120,0.25) 0%, rgba(255,46,120,0.10) 100%)"
          : "linear-gradient(135deg, rgba(204,255,0,0.25) 0%, rgba(204,255,0,0.10) 100%)",
        color: isChoke ? "#ff7eb3" : LIME,
        padding: "8px 20px",
        fontSize: 22,
        fontWeight: 900,
        letterSpacing: "0.14em",
        textTransform: "uppercase",
      }}
    >
      <span style={{ fontSize: 24 }}>{isChoke ? "🫳" : "💸"}</span>
      <span>{verb(kind)}</span>
    </div>
  );
}

function GlassTile({
  logoDataUri,
  emoji,
}: {
  logoDataUri: string | null;
  emoji: string;
}) {
  return (
    <div
      style={{
        position: "relative",
        width: 88,
        height: 88,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: 24,
        border: "1px solid rgba(255,255,255,0.16)",
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
      }}
    >
      {logoDataUri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoDataUri}
          width={66}
          height={66}
          style={{ objectFit: "contain" }}
        />
      ) : (
        <span style={{ fontSize: 44, lineHeight: 1 }}>{emoji}</span>
      )}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "50%",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0) 100%)",
          borderRadius: "24px 24px 0 0",
        }}
      />
    </div>
  );
}

export interface ReceiptOgProps {
  projectId: string;
  kind: string;
  rid: number;
  who: string;
  amountCents: number;
  msg: string;
  projectEmoji: string;
  logoDataUri: string | null;
}

export function ReceiptOg({
  projectId,
  kind,
  rid,
  who,
  amountCents,
  msg,
  projectEmoji,
  logoDataUri,
}: ReceiptOgProps) {
  const usd = (amountCents / 100).toLocaleString("en-US");
  const isPump = kind === "vote";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: INK,
        backgroundImage:
          "radial-gradient(640px 420px at 8% 108%, rgba(204,255,0,0.10), transparent 60%)",
        fontFamily: OG_FAMILY,
      }}
    >
      <div
        style={{
          width: 1060,
          height: 566,
          display: "flex",
          flexDirection: "column",
          borderRadius: 36,
          border: "2px solid rgba(255,255,255,0.10)",
          background: "linear-gradient(180deg, #121217 0%, #0b0b10 100%)",
          padding: "34px 38px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <GlassTile logoDataUri={logoDataUri} emoji={projectEmoji} />
          <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1 }}>
            <ReceiptBadge kind={kind} />
            <div
              style={{
                fontSize: 42,
                fontWeight: 900,
                letterSpacing: "-0.04em",
                color: "#fafafa",
                textTransform: "uppercase",
                lineHeight: 1.1,
              }}
            >
              {who}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, color: ZINC }}>
              {projectId}
            </div>
          </div>
          {isPump && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
              <div
                style={{
                  fontSize: 56,
                  fontWeight: 900,
                  color: LIME,
                  letterSpacing: "-0.03em",
                  lineHeight: 1,
                  textShadow: "0 0 30px rgba(204,255,0,0.45)",
                }}
              >
                {`$${usd}`}
              </div>
            </div>
          )}
        </div>

        {msg && (
          <div
            style={{
              display: "flex",
              marginTop: 24,
              padding: "20px 24px",
              borderRadius: 20,
              border: "1px solid rgba(255,255,255,0.10)",
              background: "rgba(255,255,255,0.03)",
              flexShrink: 0,
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 700,
                color: "#fafafa",
                lineHeight: 1.4,
                fontStyle: "italic",
              }}
            >
              {`"${msg.length > 120 ? msg.slice(0, 117) + "..." : msg}"`}
            </div>
          </div>
        )}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: "auto",
            paddingTop: 16,
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 900, color: ZINC, letterSpacing: "0.12em" }}>
            {`RECEIPT #${rid}`}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HAND_URI} width={28} height={28} />
            <span style={{ display: "flex", alignItems: "center", fontSize: 20, fontWeight: 900, color: "#fafafa", letterSpacing: "-0.02em" }}>
              OUTCHOKE<span style={{ display: "flex", color: LIME }}>.LOL</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
