import type { Metadata } from "next";
import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { LegalPage } from "@/components/legal";
import { CLAIM_RESET_LABEL, DAILY_CLAIM_POWER } from "@/lib/power";

export const metadata: Metadata = {
  title: "How it works — credits, pumps, chokes, metrics",
  description:
    "How the experiment works: claim free POWER every day, point it at submissions you like (or don't), watch the board reorder. Public records for every move, private balances always.",
  alternates: { canonical: "/how-it-works" },
  openGraph: {
    title: "How OUTCHOKE.LOL works",
    description: "pick a submission. pump it or challenge it. the board decides.",
    type: "website",
    images: [{ url: "/opengraph-image" }],
  },
  twitter: { card: "summary_large_image", site: "@_solo_engineer" },
};

export default function HowItWorksPage() {
  return (
    <LegalPage title="How it works" icon={Settings}>
      <h2>1. The feed is the whole site</h2>
      <p>
        Community-submitted websites sit in a vertical feed. Each one shows a live
        total, view count, engagement count and its own candle chart. Each has its
        own address, so sharing one card means sharing that exact state of the
        board.
      </p>

      <h2>2. Power is free</h2>
      <p>
        Sign in with your email first — type it, get a 6-digit code, done. Not to
        harvest your soul, just because an anonymous board lasts eleven minutes.
        Display stays anonymous by default anyway.
      </p>
      <p>
        Every account can claim {DAILY_CLAIM_POWER} free POWER once a day. The day
        resets at {CLAIM_RESET_LABEL}, Asia/Ho_Chi_Minh time. Miss a day and it&apos;s
        gone — claims don&apos;t stack. Nothing is for sale here: no packs, no
        checkout, no cards. Pour any multiple of 5 up to your balance. Everything
        you ever did lives in your{" "}
        <Link href="/console" className="text-primary underline">console</Link>{" "}
        with printable records.
      </p>

      <h2>3. What spending actually does</h2>
      <ul>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>total goes up instantly. rank recalculates same moment. it really is instant, we checked.</span></li>
        <li>an animation plays once, scaled to your pour. the biggest pours take over the whole screen. unnecessary, keep it.</li>
        <li className="flex items-start gap-1.5"><Check aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" /><span>a public record appears: project, amount, time, one quote from our curated deck (you pick it but never type it), your star rating, and your handle only if you opted in that action</span></li>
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
        <li>you confirm on purpose, because undo does not exist here</li>
        <li><strong>you get sent to the site being challenged first.</strong> read that twice. even the hating ships them traffic. design choice.</li>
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
          nothing anywhere entitles you to anything except bragging rights inside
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
        Every project page gives you a copy-paste badge: live rank SVG, attribution
        link included, drops into READMEs and footers without complaint. Grab it
        from any <Link href="/ranks" className="text-primary underline">project page</Link>.
      </p>

      <h2>8. Own a listing</h2>
      <p>
        Submissions use the same email sign-in as everything else. Listed something of
        yours and the name/tagline reads wrong? Hit{" "}
        <strong>&ldquo;ping @_solo_engineer to edit this listing&rdquo;</strong> on the details
        page and reach out there.
      </p>

      <h2>9. Consent thing</h2>
      <p>
        First visit asks you to accept the terms summary and confirm 18+. Accept,
        full site unlocks. Decline, board still browses read-only while claiming,
        pumping and sign-in hide on that device.
      </p>
    </LegalPage>
  );
}
