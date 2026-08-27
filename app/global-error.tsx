"use client";

import { useEffect, type CSSProperties } from "react";
import Link from "next/link";
import { ArrowLeft, ReceiptText, RefreshCw, ShieldAlert } from "lucide-react";

type GlobalErrorProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

const styles = `
  :root {
    color-scheme: dark;
    --ae-bg: oklch(0.11 0.014 285);
    --ae-fg: oklch(0.985 0.004 285);
    --ae-card: oklch(0.16 0.018 285);
    --ae-border: oklch(0.24 0.018 285);
    --ae-muted: oklch(0.72 0.012 285);
    --ae-primary: oklch(0.93 0.23 125);
    --ae-hot: oklch(0.68 0.26 5);
    --ae-danger: oklch(0.65 0.22 25);
  }

  html, body {
    margin: 0;
    min-height: 100%;
    background: var(--ae-bg);
    color: var(--ae-fg);
    font-family: ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif;
  }

  body {
    min-height: 100dvh;
  }

  .ae-shell {
    position: relative;
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 24px;
    overflow: hidden;
  }

  .ae-orb,
  .ae-grid {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .ae-orb {
    left: 50%;
    top: -10rem;
    width: 22rem;
    height: 22rem;
    transform: translateX(-50%);
    border-radius: 9999px;
    filter: blur(64px);
    opacity: 0.6;
    background: radial-gradient(circle, color-mix(in oklab, var(--ae-primary) 16%, transparent) 0%, transparent 72%);
  }

  .ae-grid {
    opacity: 0.28;
    background-image:
      linear-gradient(color-mix(in oklab, var(--ae-border) 42%, transparent) 1px, transparent 1px),
      linear-gradient(90deg, color-mix(in oklab, var(--ae-border) 42%, transparent) 1px, transparent 1px);
    background-size: 72px 72px;
    mask-image: linear-gradient(to bottom, black 0%, black 62%, transparent 100%);
  }

  .ae-card {
    position: relative;
    width: min(100%, 32rem);
    border: 2px solid var(--ae-border);
    border-radius: 18px;
    background: var(--ae-card);
    padding: 24px;
  }

  .ae-kicker {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-inline: auto;
    border: 2px solid var(--ae-border);
    border-radius: 9999px;
    background: var(--ae-card);
    padding: 8px 16px;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.35em;
    text-transform: uppercase;
    color: var(--ae-muted);
  }

  .ae-title {
    margin: 0;
    text-align: center;
    font-size: clamp(5.5rem, 18vw, 10.5rem);
    font-weight: 900;
    line-height: 0.9;
    letter-spacing: -0.12em;
    background: linear-gradient(180deg, var(--ae-primary), var(--ae-hot));
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    text-shadow: 0 0 24px color-mix(in oklab, var(--ae-primary) 55%, transparent);
    animation: ae-float 7s ease-in-out infinite;
    font-variant-numeric: tabular-nums;
  }

  .ae-copy {
    margin: 16px 0 0;
    text-align: center;
    font-size: 15px;
    font-weight: 500;
    color: var(--ae-muted);
  }

  .ae-receipt {
    margin-top: 32px;
    overflow: hidden;
    border: 2px dashed var(--ae-border);
    border-radius: 18px;
    background: var(--ae-card);
    padding: 16px;
  }

  .ae-receipt-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px dashed color-mix(in oklab, var(--ae-border) 75%, transparent);
    padding-bottom: 12px;
  }

  .ae-receipt-id {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: 0.32em;
    text-transform: uppercase;
    color: var(--ae-muted);
  }

  .ae-pill {
    flex: none;
    border: 2px solid var(--ae-border);
    border-radius: 9999px;
    background: var(--ae-danger);
    padding: 4px 12px;
    font-size: 10px;
    font-weight: 900;
    letter-spacing: 0.24em;
    text-transform: uppercase;
    color: var(--ae-bg);
  }

  .ae-row {
    display: flex;
    align-items: end;
    gap: 12px;
    padding: 8px 0;
    font-size: 14px;
  }

  .ae-label {
    flex: none;
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.32em;
    text-transform: uppercase;
    color: var(--ae-muted);
  }

  .ae-dots {
    flex: 1;
    margin-bottom: 0.35em;
    border-bottom: 1px dotted color-mix(in oklab, var(--ae-border) 80%, transparent);
  }

  .ae-value {
    flex: none;
    font-weight: 600;
  }

  .ae-actions {
    margin-top: 32px;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
  }

  .ae-btn,
  .ae-link {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    gap: 8px;
    border: 2px solid var(--ae-border);
    border-radius: 9999px;
    padding: 12px 20px;
    font-size: 14px;
    font-weight: 900;
    text-decoration: none;
    transition: transform 180ms ease, background-color 180ms ease, filter 180ms ease;
    outline: none;
  }

  .ae-btn {
    background: var(--ae-primary);
    color: oklch(0.14 0.02 125);
  }

  .ae-link {
    background: var(--ae-bg);
    color: var(--ae-fg);
  }

  .ae-btn:hover,
  .ae-link:hover {
    transform: translateY(-2px);
    filter: brightness(1.05);
  }

  .ae-btn:focus-visible,
  .ae-link:focus-visible {
    box-shadow: 0 0 0 3px color-mix(in oklab, var(--ae-primary) 50%, transparent);
  }

  @keyframes ae-float {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-4px); }
  }

  /* self-contained equivalents of utilities that live in globals.css
     (global-error renders without the root layout, so no Tailwind here) */
  .ae-sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border-width: 0;
  }
  .ae-hero {
    margin-top: 32px;
    text-align: center;
  }
  .ae-rows {
    margin-top: 4px;
  }

  @media (prefers-reduced-motion: reduce) {
    .ae-title {
      animation: none;
    }

    .ae-btn,
    .ae-link {
      transition: none;
    }
  }
`;

function ReceiptLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="ae-row">
      <span className="ae-label">{label}</span>
      <span aria-hidden className="ae-dots" />
      <span className="ae-value">{value}</span>
    </div>
  );
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest = error.digest;
  const rows = [
    { label: "item", value: "fatal runtime" },
    { label: "pumped", value: "$0.00" },
    { label: "verdict", value: "house hiccuped" },
    ...(digest ? [{ label: "digest", value: digest }] : []),
  ] as const;

  return (
    <html lang="en" className="dark">
      <head>
        <style>{styles}</style>
      </head>
      <body>
        <main className="ae-shell">
          <div aria-hidden className="ae-orb" />
          <div aria-hidden className="ae-grid" />

          <section className="ae-card">
            <div className="ae-kicker">
              <ShieldAlert aria-hidden size={16} style={{ color: "var(--ae-danger)" }} />
              <span>outchoke.lol</span>
            </div>

            <h1 className="ae-sr-only">500 runtime error</h1>

            <div className="ae-hero">
              <div className="ae-title">500</div>
              <p className="ae-copy">the house hiccuped. try again and keep rolling.</p>
            </div>

            <div className="ae-receipt">
              <div className="ae-receipt-head">
                <div className="ae-receipt-id">
                  <ReceiptText aria-hidden size={16} style={{ color: "var(--ae-danger)" }} />
                  <span>receipt #err-500</span>
                </div>
                <span className="ae-pill">runtime</span>
              </div>

              <div className="ae-rows">
                {rows.map((row) => (
                  <ReceiptLine key={row.label} label={row.label} value={row.value} />
                ))}
              </div>
            </div>

            <div className="ae-actions">
              <button type="button" onClick={reset} className="ae-btn">
                <RefreshCw aria-hidden size={16} />
                retry
              </button>
              <Link href="/" className="ae-link">
                <ArrowLeft aria-hidden size={16} />
                back to the feed
              </Link>
              <Link href="/u" className="ae-link">
                peek the ranks
              </Link>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
