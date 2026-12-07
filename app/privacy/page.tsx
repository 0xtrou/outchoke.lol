import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How the OUTCHOKE.LOL internet experiment handles information: minimal processing for email sign-in and service integrity — with a clear division between public records of board activity and your personal balance.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" icon={Lock}>
      <h2>Who we are</h2>
      <p>
        OUTCHOKE.LOL is an independent <strong>internet experiment</strong>, made
        in the spirit of the satirical software wave begun by{" "}
        <em>outbit.lol</em> and similar projects. We are not affiliated with those
        projects. This policy explains, at the level we consider appropriate to
        publish, what information this experiment involves. Operational specifics
        are internal security matters and are deliberately described only by
        category.
      </p>

      <h2>The principle</h2>
      <p>
        We process only the minimum information required to operate a public,
        credit-based leaderboard experiment — nothing more, retained no longer
        than useful. We never sell data, run advertising trackers, or profile you
        across other sites. We use PostHog for product analytics and session
        replay: page views, clicks and a replay of how pages are used, with
        everything typed into inputs masked before it leaves your browser. When
        you are signed in, these are linked to an internal account id — never
        your email.
      </p>

      <h2>What is involved in using the site</h2>
      <ul>
        <li><strong>Account access.</strong> Interactive features require signing in with your email address. We send a short-lived one-time code to it through our email delivery provider; we store the address (as your account key) and only a keyed hash of each code, which expires within minutes. We never show your email publicly — opted-in records carry a generated public handle instead — and never use it for marketing.</li>
        <li><strong>Your choices.</strong> What you voluntarily tell the experiment — which submissions to support or challenge, any short text or rating attached to such support, whether your public identity should appear alongside it, and any listing you may submit yourself.</li>
        <li><strong>Service integrity.</strong> To keep the board fair against automated abuse, the site processes limited technical signals from your connection and device, pseudonymised and kept only briefly. Proof-of-interaction challenges exist solely to distinguish humans from scripts.</li>
        <li><strong>No payments.</strong> Credit is free and claimed daily; we process no card, bank or wallet data of any kind.</li>
        <li><strong>Diagnostics.</strong> Short-lived technical records may be kept to resolve faults or evidencing consent; these relate to service operation, are retained on measured schedules, and are never used for marketing.</li>
      </ul>

      <h2>What is public — and what remains private</h2>
      <p>
        The very nature of this experiment is a visible public arena. By design:
      </p>
      <ul>
        <li>
          Records of actions (supporting, challenging, or submitting a project) are{" "}
          <strong>public by nature</strong> and form part of the permanent fabric of
          the board. The identity shown on such a record appears{" "}
          <strong>only if you elect to show it for that action</strong>; otherwise it
          stands without personal attribution.
        </li>
        <li>
          Your <strong>email address, balance, daily claims and credit history remain private</strong>{" "}
          — visible exclusively within your authenticated account area and excluded
          from all public surfaces, listings, and search engines. Other visitors,
          signed in or not, gain no knowledge of their existence.
        </li>
        <li>
          Aggregate figures the product displays (totals, order positions) are sums of
          the public records above, not extracts of anyone&apos;s private data.
        </li>
      </ul>

      <h2>Handling of auxiliary records</h2>
      <p>
        Where auxiliary records must link an action to its source for narrow purposes
        — abuse handling, fulfilling lawful requests, and protecting the platform —
        they exist solely for those purposes, are restricted to operators, are never
        published, sold, shared, or used commercially, and are detached from records
        promptly upon request (see below).
      </p>

      <h2>Your controls</h2>
      <ul>
        <li>Display of identity is always per-action and off unless you switch it on; leaving it off keeps records unattributed.</li>
        <li>You may ask at any time for the linkage between your account and past records to be detached — dm <strong>@_solo_engineer on x</strong>. Records themselves become fully anonymous in the process.</li>
        <li>Your credit and usage history can be reviewed or exported privately through the documents available in your account area.</li>
        <li>Preference data (such as theme selection) lives only in your own browser storage.</li>
      </ul>

      <h2>Security posture</h2>
      <p>
        Proportionate technical and organisational measures protect this service. We
        describe our protections by purpose rather than mechanism — publishing their
        engineering detail would assist attackers more than users — and they evolve
        as abuse patterns evolve. Report suspected vulnerabilities or impersonation
        through the contact channel before posting publicly, so misuse cannot spread
        while we address it.
      </p>

      <h2>Changes and contact</h2>
      <p>
        Material updates to this policy appear here. Questions, requests, or reports:
        dm <strong>@_solo_engineer on x</strong>.
      </p>
    </LegalPage>
  );
}
