import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ErrorShell } from "@/components/error-shell";

export const metadata: Metadata = {
  title: "404 — page not found",
  description: "this page doesn't exist or may have been moved.",
};

export default function NotFoundPage() {
  return (
    <ErrorShell
      code="404"
      label="not found"
      headline="page not found"
      sub="this page doesn't exist or may have been moved."
      accent="primary"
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
