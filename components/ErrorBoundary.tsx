"use client";

import React from "react";
import { Button } from "@/components/ui/button";

/**
 * Root crash boundary — a hydration/runtime exception anywhere in the app
 * previously meant a blank dark screen with no recovery path (observed as
 * "dark empty" reports on some mobile WebKit builds). This renders the brand
 * fail-state with a one-tap reload instead of nothing.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // Client-side only; server logs stay server-side.
    console.error("[boundary]", error.message, info.componentStack?.slice(0, 400));
  }

  render() {
    if (this.state.error) {
      return (
        <main className="flex h-[100dvh] flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="text-sm font-black uppercase tracking-widest text-primary">
            feed glitched
          </p>
          <p className="max-w-xs text-xs text-muted-foreground">
            something broke mid-render. a reload usually fixes it.
          </p>
          <Button
            onClick={() => window.location.reload()}
            className="mt-2 rounded-full font-black uppercase"
          >
            reload
          </Button>
        </main>
      );
    }
    return this.props.children;
  }
}
