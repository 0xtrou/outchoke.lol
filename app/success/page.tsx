import type { Metadata } from "next";
import { Suspense } from "react";
import { SuccessClient } from "@/components/SuccessClient";
import { StageChrome } from "@/components/StageChrome";

export const metadata: Metadata = {
  title: "counting your bag…",
  robots: { index: false }, // transient post-checkout page
};

export default function SuccessPage() {
  return (
    <>
      <StageChrome />
      <Suspense
        fallback={
          <main className="flex h-[100dvh] items-center justify-center lg:pl-60">
            <p className="animate-pulse text-sm font-black uppercase tracking-widest text-muted-foreground">
              counting your bag…
            </p>
          </main>
        }
      >
        <SuccessClient />
      </Suspense>
    </>
  );
}
