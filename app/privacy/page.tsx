import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "What OUTCHOKE.LOL collects, what it never collects, what it stores and for how long, and exactly what is public: pump, choke and listing receipts are public records; account balances and every deposit (power top-up) are private to the signed-in account.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" icon={Lock}>
      <h2>The short version</h2>
      <p>
        We store the minimum needed to run a live leaderboard. We never see your card
        details — Polar handles the entire payment. Signing in shares only your public
        X profile, and what the public sees of it is your call — anonymous display is
        the default for every action. We never sell data. Analytics, when on, are
        Vercel&apos;s cookieless aggregate counts — no ad trackers, no cross-site profiling.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your X profile at sign-in</strong> — pump, choke, submit and account
          access all require signing in with X. We receive only your public profile:
          handle, numeric account id, avatar URL. No email is requested or read from X,
          and access tokens are discarded immediately.
        </li>
        <li>
          <strong>What you deliberately submit</strong> — your star rating, the lore-deck
          quote you picked, the project you pump, listings you submit, and your per-action
          display choice (public handle vs anonymous).
        </li>
        <li>
          <strong>Operational telemetry</strong> — pseudonymized network signals kept only
          long enough to rate-limit requests and stop abuse, short-lived anti-abuse tokens,
          an anonymous browser-generated client id used to route live updates back to you,
          and aggregate counters (views, outbound link clicks, searches).
        </li>
        <li>
          <strong>Payment confirmation</strong> — from Polar&apos;s webhook we record the
          checkout reference, which account bought credit, how much POWER was granted, and
          the charged amount. We do not receive card data.
        </li>
      </ul>

      <h2>What we never collect</h2>
      <ul>
        <li>Passwords of any kind, and no persistent X access tokens.</li>
        <li>Card numbers, bank details, or any payment credentials — those go to Polar only.</li>
        <li>Your email address on modern accounts (pre-sign-in legacy rows keep only a
          masked form like j***@gmail.com).</li>
        <li>Tracking cookies, advertising identifiers, or cross-site browsing profiles.</li>
        <li>Private content from submitted sites — we read publicly available pages only.</li>
      </ul>

      <h2>What we store, and for how long</h2>
      <ul>
        <li>
          <strong>The receipts ledger</strong> — an append-only record of pumps, chokes and
          listings. Money-bearing entries are retained long-term for financial-record
          integrity and dispute resolution (they are what ranks and public receipt pages
          reconcile against), except where the law requires otherwise.
        </li>
        <li>
          <strong>Your wallet records</strong> — deposits (purchased POWER), promotional
          grants, and spends against your balance. Append-only and visible only inside your
          own console (see the visibility matrix below).
        </li>
        <li>
          <strong>Aggregate soft metrics</strong> — views, link clicks, searches and visit
          beacons age out on a fixed schedule measured in months.
        </li>
        <li>
          <strong>Anti-abuse signals</strong> — challenges, proofs, cooldowns and
          rate-limit counters last from seconds to hours; they exist to protect the
          leaderboard, not to profile you.
        </li>
        <li>
          <strong>Diagnostics</strong> — sign-in troubleshooting and consent records are
          kept on measured schedules (weeks, not years).
        </li>
        <li>
          <strong>Session cookie</strong> — a signed token stored on your device, valid up
          to 30 days.
        </li>
      </ul>

      <h2>What the public sees — and what stays private</h2>
      <table className="mt-1 w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border/60 text-[10px] uppercase tracking-widest text-muted-foreground">
            <th className="py-2 pr-4 font-black">Activity</th>
            <th className="py-2 font-black">Visibility</th>
          </tr>
        </thead>
        <tbody className="[&_td]:py-2 [&_tr]:border-b [&_tr:last-child]:border-0 [&_td]:border-border/40">
          <tr>
            <td className="pr-4 align-top"><strong>Pump receipt</strong></td>
            <td>
              Public. Project, power amount, size band, timestamp, quote and rating appear
              on a permanent public receipt page — with your @handle + avatar only if you
              opted in; otherwise the stable <code>anon#</code> tag.
            </td>
          </tr>
          <tr>
            <td className="pr-4 align-top"><strong>Choke receipt</strong></td>
            <td>
              Public. Same shape as pumps (no money attached), plus the target project.
              Identity rides it only when opted in.
            </td>
          </tr>
          <tr>
            <td className="pr-4 align-top"><strong>Listing (submit)</strong></td>
            <td>
              Public by definition — that is its purpose. Tagline, submitter label per the
              same anon-default rule.
            </td>
          </tr>
          <tr>
            <td className="pr-4 align-top">
              <strong>Pumpers page (/u)</strong>
            </td>
            <td>
              Public aggregates: total power pumped, pump count, last size band, list of
              projects. Same opt-in/anon display rule for the name shown.
            </td>
          </tr>
          <tr>
            <td className="pr-4 align-top">
              <strong>Deposits &amp; wallet</strong>
            </td>
            <td>
              <strong>
                Private. Every power top-up, promotional grant, current balance, and the
                full transaction history is visible exclusively inside the signed-in
                account&apos;s console. Other visitors — including other signed-in
                accounts — get a 404, with no signal that any record exists.
              </strong>{" "}
              Deposit rows are excluded from the public receipts system, from sitemaps,
              and from search engines entirely.
            </td>
          </tr>
        </tbody>
      </table>

      <h2>How the private wall is enforced</h2>
      <ul>
        <li>
          Wallet endpoints require the signed-in session cookie and answer{" "}
          <strong>401 without one</strong>. Reads are scoped to the session&apos;s own
          account id, and unauthorized visitors receive an identical response whether or
          not a record exists.
        </li>
        <li>
          Console document pages render only for their owner and are excluded from search
          engines and every sitemap.
        </li>
        <li>
          Where an internal copy of identity must exist for abuse handling and lawful
          requests, it is linked solely for those purposes, restricted to operators, never
          projected publicly, never sold or shared, and kept only while needed — you can
          have it detached at any time (see <em>Your controls</em>).
        </li>
      </ul>

      <h2>Security notes</h2>
      <ul>
        <li>We operate layered security controls. We describe them by purpose in this
          policy rather than by mechanism — publishing implementation details would help
          attackers more than users.</li>
        <li>Controls evolve as abuse patterns change; technical specifics may change
          without notice.</li>
        <li>
          Suspected vulnerabilities or impersonation attempts: contact us via{" "}
          <strong>@_trou3 on x</strong> before posting publicly.
        </li>
      </ul>

      <h2>Project submissions — public info only</h2>
      <p>
        Every project listed on this leaderboard enters it through a voluntary user
        submission: the submitter provides the domain (and optionally a name, tagline,
        or emoji), and we may read publicly available information from that domain — such
        as its page title, meta description, or favicon — to fill in the listing. We
        never access private pages, authenticated content, paywalled material, or anything
        a site did not already publish openly.
      </p>
      <p>
        <strong>
          Legal declaration: all submitted project information is provided by third-party
          submitters, not by us. We do not verify, edit for accuracy, monitor continuously,
          or endorse any submission. We expressly disclaim — and accept no liability
          whatsoever for — the accuracy, truthfulness, completeness, legality, ownership,
          or fitness of any user-submitted content, including the identity of the submitter
          and their right to submit that domain.
        </strong>{" "}
        A listing is a pointer to something someone asked us to rank. If you believe a
        submission is false, infringing, or unlawful, contact us: we may investigate and
        remove it at our sole discretion, with no obligation to pre-screen and no warranty
        of removal.
      </p>

      <h2>Third parties</h2>
      <ul>
        <li>
          <strong>Polar (polar.sh)</strong> — merchant of record for payments. Processes
          your payment and may retain your email/receipt per their own privacy policy. Our
          paid-transaction links hand off to Polar&apos;s hosted invoice view; whatever
          Polar shows there is governed by Polar.
        </li>
        <li>
          <strong>Vercel</strong> — hosting and edge CDN (request logs); their Analytics,
          when enabled, is cookieless and aggregate-only.
        </li>
        <li>
          <strong>X (x.com)</strong> — identity provider for sign-in; public profile only,
          tokens discarded immediately.
        </li>
        <li>
          <strong>Supabase</strong> — managed Postgres hosting the ledger described above.
        </li>
      </ul>

      <h2>Your controls</h2>
      <ul>
        <li>Stored preferences (theme, client id) live only in your browser.</li>
        <li>
          Display is per-action, anon by default: leave the switch off and nothing public
          ties the action to you. Amounts and totals remain public by design — a public
          leaderboard cannot honor deletion of an aggregated total without breaking the
          product.
        </li>
        <li>
          Your private wallet history can be exported at any time via the printable
          documents in your console.
        </li>
        <li>
          Sign-in-linked internal copies (identity on anonymous receipts, consent logs)
          can be detached on request — dm <strong>@_trou3 on x</strong>; public aggregate
          totals stay for board integrity.
        </li>
      </ul>

      <h2>Changes</h2>
      <p>
        Material changes update this page. Questions or requests: dm{" "}
        <strong>@_trou3 on x</strong>.
      </p>
    </LegalPage>
  );
}
