import { Suspense } from "react";
import { SuccessClient } from "@/components/SuccessClient";

export default function SuccessPage() {
  return (
    <Suspense
      fallback={
        <main className="flex h-[100dvh] items-center justify-center">
          <p className="animate-pulse text-sm font-black uppercase tracking-widest text-muted-foreground">
            counting ur bag…
          </p>
        </main>
      }
    >
      <SuccessClient />
    </Suspense>
  );
}
