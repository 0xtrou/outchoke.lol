"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { ErrorRow, ErrorShell } from "@/components/error-shell";

type ErrorPageProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorShell
      code="500"
      label="server error"
      headline="something went wrong"
      sub="an unexpected error occurred. try again in a moment."
      accent="destructive"
      details={error.digest ? <ErrorRow k="digest" v={error.digest} /> : null}
      actions={
        <>
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-primary px-5 py-3 text-sm font-black text-primary-foreground transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <RefreshCw aria-hidden className="size-4" />
            retry
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-background px-5 py-3 text-sm font-black text-foreground transition-colors duration-200 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <ArrowLeft aria-hidden className="size-4" />
            back home
          </Link>
        </>
      }
    />
  );
}
