import type { Metadata } from "next";
import { Download } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { HAND_URI } from "@/lib/brand-image";
import { BANDS } from "@/lib/power";

export const metadata: Metadata = {
  title: "Branding — logos, icons & pack images",
  description:
    "Official OUTCHOKE.LOL brand assets: logo, app icons, social card and credit-pack images, in light and dark.",
  alternates: { canonical: "/branding" },
};

function DownloadLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      download
      className="inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
    >
      <Download className="size-3" aria-hidden /> png
    </a>
  );
}

function Swatches({
  light,
  dark,
  label,
  url,
  downloads,
  darkOnly = false,
}: {
  light?: React.ReactNode;
  dark?: React.ReactNode;
  label: string;
  url: string;
  downloads?: [string, string][];
  darkOnly?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black uppercase tracking-tight">{label}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <code className="truncate text-[10px] text-muted-foreground">{url}</code>
          {downloads?.map(([dUrl, dLabel]) => (
            <DownloadLink key={dUrl} url={dUrl} />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {darkOnly ? (
          <div className="col-span-2 flex min-h-36 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-[#0a0a0f] p-4">
            {dark}
          </div>
        ) : (
          <>
            <div className="flex min-h-36 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-white p-4">
              {light}
            </div>
            <div className="flex min-h-36 items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-[#0a0a0f] p-4">
              {dark}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function BrandingPage() {
  return (
    <main className="page-shell">
      <div className="content-wide pb-16 pt-24">
        <h1 className="text-3xl font-black uppercase tracking-tighter">branding</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          official assets, shown on light and dark. paths are relative to{" "}
          <code className="text-foreground">https://outchoke.solo.engineer</code> — the
          pack images are the ones wired into the payment provider.
        </p>

        <div className="mt-8 space-y-10">
          <section className="space-y-4">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
              logo
            </h2>
            <Swatches
              label="wordmark — hand + OUTCHOKE.LOL"
              url="/opengraph-image (1200×630)"
              dark={
                <div className="scale-125">
                  <BrandLogo />
                </div>
              }
              light={
                <div className="scale-125 [&_span]:text-black [&_span_span]:text-[#65a30d]">
                  <BrandLogo />
                </div>
              }
            />
            <Swatches
              label="wordmark image — dark"
              url="/branding/wordmark/dark/opengraph-image (1200×630)"
              downloads={[["/branding/wordmark/dark/opengraph-image", "wordmark dark"]]}
              darkOnly
              dark={
                <img
                  src="/branding/wordmark/dark/opengraph-image"
                  width={360}
                  height={189}
                  alt="OUTCHOKE.LOL wordmark, dark"
                  className="rounded-xl"
                />
              }
            />
            <Swatches
              label="wordmark image — light"
              url="/branding/wordmark/light/opengraph-image (1200×630)"
              downloads={[["/branding/wordmark/light/opengraph-image", "wordmark light"]]}
              darkOnly
              dark={
                <img
                  src="/branding/wordmark/light/opengraph-image"
                  width={360}
                  height={189}
                  alt="OUTCHOKE.LOL wordmark, light"
                  className="rounded-xl bg-white"
                />
              }
            />
            <Swatches
              label="mark — hand glyph"
              url="/icons/icon?resolution=1024x1024 (any WxH)"
              downloads={[["/icons/icon?resolution=1024x1024", "mark 1024"]]}
              light={<img src={HAND_URI} width={96} height={96} alt="" />}
              dark={<img src={HAND_URI} width={96} height={96} alt="" />}
            />
            <Swatches
              label="app icon"
              url="/apple-icon (180×180) · /icon (48×48)"
              downloads={[["/apple-icon", "app icon 180"]]}
              darkOnly
              dark={<img src="/apple-icon" width={96} height={96} alt="" className="rounded-[22%]" />}
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
              social card
            </h2>
            <Swatches
              label="og card"
              url="/opengraph-image (1200×630)"
              downloads={[["/opengraph-image", "og card"]]}
              darkOnly
              dark={<img src="/opengraph-image" width={320} height={168} alt="" className="rounded-xl" />}
            />
          </section>

          <section className="space-y-4">
            <h2 className="text-xs font-black uppercase tracking-[0.2em] text-muted-foreground">
              credit pack images
            </h2>
            <div className="grid gap-6 sm:grid-cols-2">
              {BANDS.map((b) => {
                const url = `/packs/${b.key}/opengraph-image`;
                return (
                  <Swatches
                    key={b.key}
                    label={`${b.key} pack`}
                    url={`${url} (1200×630)`}
                    downloads={[[url, `${b.key} pack`]]}
                    darkOnly
                    dark={<img src={url} width={300} height={158} alt="" className="rounded-xl" />}
                  />
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              pack images render dark by design — they ride the payment
              provider&apos;s checkout, which is dark-mode brand.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
