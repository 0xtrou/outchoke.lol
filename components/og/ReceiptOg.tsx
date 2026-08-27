import { HAND_URI } from "@/lib/brand-image";
import { OG_FAMILY } from "@/lib/og-font";
import { toPower } from "@/lib/power";

export const OG_SIZE = { width: 1200, height: 630 };

const ZINC = "#a1a1aa";
const LIME = "#ccff00";
const INK = "#060608";
const HAIR = "rgba(255,255,255,0.08)";
const CARD_BG = "#0e0e13";

function verb(kind: string): string {
  if (kind === "choke") return "choked";
  if (kind === "submit") return "listed";
  return "pumped";
}

function LogoTile({ logoDataUri }: { logoDataUri: string | null }) {
  return (
    <div
      style={{
        position: "relative",
        width: 96,
        height: 96,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: 26,
        border: "1px solid rgba(255,255,255,0.16)",
        background:
          "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
        flexShrink: 0,
      }}
    >
      {logoDataUri ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoDataUri}
          width={72}
          height={72}
          style={{ objectFit: "contain" }}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={HAND_URI} width={48} height={48} />
      )}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "50%",
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.30) 0%, rgba(255,255,255,0) 100%)",
          borderRadius: "26px 26px 0 0",
        }}
      />
    </div>
  );
}

/** Choker/pumper identity face — round like the live page header. Rendered
 *  only from a pre-rasterized data URI (pbs.twimg.com is unreachable from
 *  satori); absent avatar falls back to the project logo tile. */
function AvatarTile({ whoAvatarDataUri }: { whoAvatarDataUri: string }) {
  return (
    <div
      style={{
        width: 96,
        height: 96,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: 96,
        border: "2px solid rgba(204,255,0,0.45)",
        background: "#121217",
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={whoAvatarDataUri} width={96} height={96} style={{ objectFit: "cover" }} />
    </div>
  );
}

/** Target project chip — real logo when the fetch yields raster bytes,
 *  hand-glyph tile otherwise (same fallback rule as LogoTile). */
function ProjectChip({ domain, logoDataUri }: { domain: string; logoDataUri: string | null }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "10px 18px 10px 10px",
        borderRadius: 20,
        border: `1px solid ${HAIR}`,
        background: "#101016",
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: 56,
          height: 56,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          borderRadius: 15,
          border: "1px solid rgba(255,255,255,0.16)",
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.05) 100%)",
          flexShrink: 0,
        }}
      >
        {logoDataUri ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoDataUri} width={42} height={42} style={{ objectFit: "contain" }} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={HAND_URI} width={28} height={28} />
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div
          style={{
            display: "flex",
            fontSize: 20,
            fontWeight: 900,
            letterSpacing: "-0.02em",
            color: "#fafafa",
            whiteSpace: "nowrap",
          }}
        >
          {domain}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: 11,
            fontWeight: 900,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            color: ZINC,
          }}
        >
          target project
        </div>
      </div>
    </div>
  );
}

function StatCell({ k, v, width }: { k: string; v: string; width?: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: "22px 26px",
        background: CARD_BG,
        minWidth: 0,
        ...(width
          ? { width, flexGrow: 0, flexShrink: 0 }
          : { flexGrow: 1, flexShrink: 1 }),
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 15,
          fontWeight: 900,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: ZINC,
        }}
      >
        {k}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 25,
          fontWeight: 900,
          textTransform: "uppercase",
          color: "#fafafa",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {v}
      </div>
    </div>
  );
}

export interface ReceiptOgProps {
  projectId: string;
  kind: string;
  rid: number;
  who: string;
  amountCents: number;
  tierLabel: string;
  msg: string;
  ts: number;
  /** precomputed relative delta — lib/time is client-only, can't run in satori */
  ago: string;
  whoAvatarDataUri?: string | null;
  logoDataUri: string | null;
}

export function ReceiptOg({
  projectId,
  kind,
  rid,
  who,
  amountCents,
  tierLabel,
  msg,
  ts,
  ago,
  whoAvatarDataUri,
  logoDataUri,
}: ReceiptOgProps) {
  const isPump = kind === "vote";
  const isListing = kind === "submit";
  const powerLabel = toPower(amountCents).toLocaleString("en-US");
  // hero title truncates hard in satori (no auto-fit) — shrink font as the
  // chip + power block leave ~560px for the row
  const heroText = `${who} ${verb(kind)} it`;
  const heroSize = heroText.length > 26 ? 28 : heroText.length > 20 ? 32 : heroText.length > 16 ? 37 : 42;
  // minute precision — seconds+TZ blow past the stat cell width in satori
  const when = new Date(ts).toISOString().slice(0, 16).replace("T", " ");

  const cells = [
    { k: "action", v: isPump ? "pump" : isListing ? "listing" : "choke" },
    ...(isPump
      ? [
          { k: "power", v: powerLabel },
          { k: "size", v: tierLabel || "—" },
        ]
      : [{ k: isListing ? "listed" : "target", v: projectId, width: 300 }]),
    { k: "when (utc)", v: when, width: 340 },
  ];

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
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 24,
            padding: "30px 44px",
            borderBottom: `1px solid ${HAIR}`,
          }}
        >
          {whoAvatarDataUri ? (
            <AvatarTile whoAvatarDataUri={whoAvatarDataUri} />
          ) : (
            <LogoTile logoDataUri={logoDataUri} />
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                fontSize: heroSize,
                fontWeight: 900,
                letterSpacing: "-0.03em",
                textTransform: "uppercase",
                color: "#fafafa",
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            >
              {heroText}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 18,
                fontWeight: 900,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
                color: ZINC,
              }}
            >
              {`receipt #${rid} · ${ago}`}
            </div>
          </div>
          <ProjectChip domain={projectId} logoDataUri={logoDataUri} />
          {isPump && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 6,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 52,
                  fontWeight: 900,
                  color: LIME,
                  letterSpacing: "-0.02em",
                  lineHeight: 1,
                }}
              >
                {powerLabel}
              </div>
              <div
                style={{
                  display: "flex",
                  fontSize: 16,
                  fontWeight: 900,
                  letterSpacing: "0.18em",
                  textTransform: "uppercase",
                  color: ZINC,
                }}
              >
                {tierLabel || "—"}
              </div>
            </div>
          )}
        </div>

        {msg ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
              padding: "34px 44px",
              borderBottom: `1px solid ${HAIR}`,
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 34,
                fontWeight: 700,
                lineHeight: 1.35,
                color: "#fafafa",
              }}
            >
              {`"${msg.length > 140 ? `${msg.slice(0, 137)}...` : msg}"`}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 16,
                fontWeight: 900,
                letterSpacing: "0.18em",
                textTransform: "uppercase",
                color: ZINC,
              }}
            >
              — the quote that hit the ledger
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              padding: "26px 44px",
              borderBottom: `1px solid ${HAIR}`,
              fontSize: 20,
              fontWeight: 700,
              color: ZINC,
            }}
          >
            no quote attached — this receipt predates the quote era.
          </div>
        )}

        <div
          style={{
            display: "flex",
            gap: 2,
            background: HAIR,
            marginTop: "auto",
          }}
        >
          {cells.map((c) => (
            <StatCell key={c.k} k={c.k} v={c.v} />
          ))}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: 8,
            padding: "16px 44px 20px",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HAND_URI} width={20} height={20} />
          <span style={{ display: "flex", fontSize: 14, fontWeight: 900, color: "#fafafa", letterSpacing: "-0.02em" }}>
            OUTCHOKE<span style={{ display: "flex", color: LIME }}>.LOL</span>
          </span>
        </div>
      </div>
    </div>
  );
}
