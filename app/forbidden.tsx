import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorShell } from "@/components/error-shell";

export const metadata: Metadata = {
  title: "403 — access denied",
  description: "you don't have permission to view this page.",
};

export default function ForbiddenPage() {
  return (
    <ErrorShell
      code="403"
      label="forbidden"
      headline="access denied"
      sub="you don't have permission to view this page."
      accent="hot"
      actions={
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-primary px-5 py-3 text-sm font-black text-primary-foreground transition-transform duration-200 hover:-translate-y-0.5 hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft aria-hidden className="size-4" />
          back home
        </Link>
      }
    />
  );
}
