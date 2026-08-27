import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { TierGlyph } from "@/components/IconGlyph";
import { BANDS, SIGNUP_CLAIM_POWER, STORAGE_PER_POWER, fmtInt } from "@/lib/power";

export const metadata: Metadata = {
  title: "How it works — credits, pumps, chokes, metrics",
  description:
    "How the experiment works: buy fixed-size credit packs, point them at submissions you like (or don't), watch the board reorder. Public records for every move, private balances always.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "pick a submission. pump it or challenge it. the board decides.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image" },
};

const BAND_FX: Record<string, string> = {
  spice: "boosts the total · sparks on stream",
  fire: "bigger boost · fire burst",
  ice: "beefy boost · diamond rain",
  moon: "heavy boost · rocket + screen shake",
  king: "massive boost · gold storm + flash",
  whale: "the whole ocean moves · full whale takeover",
};

export default function HowItWorksPage() {
  return (
    <LegalPage title="How it works" icon={Settings}>
      <h2>Tour first, rules second</h2>
      <p>
        This page explains what happens when u press buttons. It does not explain
        what u agree to; that&apos;s the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link> job,
        plus the{" "}
        <Link href="/privacy" className="text-primary underline">privacy</Link>{" "}
        and <Link href="/disclaimer" className="text-primary underline">disclaimer</Link>.
        If this page and those documents ever disagree, they win. Built after the
        outbid.lol wave, changed what gets ranked and who can push back.
      </p>

      <h2>1. The feed is the whole site</h2>
      <p>
        Community-submitted websites sit in a vertical feed. Each one shows a live
        total, view count, engagement count and its own candle chart. Each has its
        own address, so sharing one card means sharing that exact state of the
        board.
      </p>

      <h2>2. Credits</h2>
      <p>
        Sign in with x first. Not to harvest ur soul, just because an anonymous
        board with money attached lasts eleven minutes. Display stays anonymous by
        default anyway.
      </p>
      <p>
        New accounts get a one-time claim of {SIGNUP_CLAIM_POWER} free units.
        Claim whenever, never expires, never auto-spends.
      </p>
      <p>
        Top-ups go through Polar (we never touch ur card). Six fixed sizes, no
        subscriptions. Everything u ever did lives in ur{" "}
        <Link href="/console" className="text-primary underline">console</Link>{" "}
        with printable receipts.
      </p>
      <div className="mt-3 overflow-hidden rounded-2xl border border-border/60">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border/60 bg-card/60 text-[10px] uppercase tracking-widest text-muted-foreground">
              <th className="px-3 py-2 font-black">size</th>
              <th className="px-3 py-2 text-right font-black">price (usd)</th>
              <th className="px-3 py-2 text-right font-black">credit</th>
              <th className="px-3 py-2 font-black">screen effects</th>
            </tr>
          </thead>
          <tbody>
            {BANDS.map((b) => (
              <tr key={b.key} className="border-b border-border/40 last:border-0">
                <td className="px-3 py-2.5 font-bold">
                  <TierGlyph tier={b.key} aria-hidden className="mr-1 inline size-4 align-[-2px]" />{" "}
                  {b.key}
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums">
                  ${fmtInt(b.power / STORAGE_PER_POWER)}
                </td>
                <td className="px-3 py-2.5 text-right font-black tabular-nums text-primary">
                  {fmtInt(b.power)}
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{BAND_FX[b.key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground/70">
        custom amounts allowed too, any multiple of 5 up to the cap.
      </p>

      <h2>3. What spending actually does</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>total goes up instantly. rank recalculates same moment. it really is instant, we checked.</span></li>
        <li>an animation plays once, scaled to size. whale tier takes over the whole screen. unnecessary, keep it.</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>a public record appears: project, amount, time, one quote from our curated deck (u pick it but never type it), ur star rating, and ur handle only if u opted in that action</span></li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>the candle moves. green up on support, magenta down later maybe</span></li>
        <li>nothing else. no tokens, equity, prizes, revenue share or venture-capital respect</li>
      </ul>

      <h2>4. Chokes</h2>
      <p>
        Choke is esports slang for losing right before winning. On this board it
        means pulling some of a submission&apos;s influence back down. Pumps push,
        chokes pull, candles run both colors. That&apos;s the entire mechanic.
      </p>
      <p>
        Challenges are deliberately slower than pumps:
      </p>
      <ul>
        <li>sign-in required, same as everything here</li>
        <li>a human check before anything moves, so bot farms stay bored somewhere else</li>
        <li>u confirm on purpose, because undo does not exist anywhere near money steps</li>
        <li><strong>u get sent to the site being challenged first.</strong> read that twice. even the hating ships them traffic. design choice.</li>
        <li>pacing limits exist between actions. how tight? unpublished on purpose. secret seasoning.</li>
      </ul>
      <p>
        Neither side of the board can hurt anyone outside this arena. Conduct rules
        for inside it (&ldquo;funny &gt; cruel&rdquo;) live in the{" "}
        <Link href="/terms" className="text-primary underline">terms</Link>.
      </p>

      <h2>5. Charts</h2>
      <p>
        Every project tracks an <strong>outchoke power</strong> number: credit in ÷
        challenges taken. The OUTCHOKE INDEX rolls all of them into one
        system-wide figure. Charts fullscreen fine.
      </p>
      <p>
        <strong>
          These candles are decoration. Not market data, nothing trades here, and
          nothing anywhere entitles u to anything except bragging rights inside
          this experiment.
        </strong>
      </p>

      <h2>6. Numbers we count</h2>
      <ul>
        <li><strong>views</strong>, page loads on feed and details</li>
        <li><strong>engagements</strong>, supports + challenges + outbound clicks</li>
        <li><strong>challenges</strong>, identity-gated, human-checked, paced. thresholds stay off-menu</li>
      </ul>

      <h2>7. Embed badge</h2>
      <p>
        Every project page gives u a copy-paste badge: live rank SVG, attribution
        link included, drops into READMEs and footers without complaint. Grab it
        from any <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>

      <h2>8. Own a listing</h2>
      <p>
        Submissions use the same x sign-in as everything else. Listed something of
        urs and the name/tagline reads wrong? Hit{" "}
        <strong>&ldquo;dm @_trou3 to edit this listing&rdquo;</strong> on the details
        page and a prefilled DM opens.
      </p>

      <h2>9. Consent thing</h2>
      <p>
        First visit asks u to accept the terms summary and confirm 18+. Accept,
        full site unlocks. Decline, board still browses read-only while pay and
        sign-in hide on that device.
      </p>
    </LegalPage>
  );
}
