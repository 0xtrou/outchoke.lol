"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { useSession } from "@/components/SessionProvider";

/** Public project token (client-safe by design) of the shared solo.engineer
 *  PostHog project, inlined at build from NEXT_PUBLIC_POSTHOG_TOKEN (the deploy
 *  script fills it from the shell, see deploy/production.json `build_from_env`).
 *  Unset → analytics stay off. Events go through the first-party proxy on
 *  solo.engineer. */
const POSTHOG_TOKEN = process.env.NEXT_PUBLIC_POSTHOG_TOKEN ?? "";

let started = false;

function start(): boolean {
  if (!POSTHOG_TOKEN || typeof window === "undefined") return false;
  if (started) return true;
  started = true;
  posthog.init(POSTHOG_TOKEN, {
    api_host: "https://solo.engineer/ingest",
    ui_host: "https://us.posthog.com",
    person_profiles: "identified_only",
    autocapture: true,
    capture_pageview: "history_change",
    session_recording: { maskAllInputs: true },
  });
  posthog.register({ site: "opensource.solo.engineer", app: "outchoke" });
  return true;
}

/**
 * Product analytics + session replay (inputs masked). Signed-in visitors are
 * identified by their internal account id (`sub`, never the email); when the
 * session goes away (sign-out) the PostHog identity is reset.
 */
export function PostHogInit() {
  const { user } = useSession();
  const id = user?.id ?? null;

  useEffect(() => {
    if (!start()) return;
    if (id) {
      if (posthog.get_distinct_id() !== id) posthog.identify(id);
    } else if (posthog.get_property("$user_state") === "identified") {
      posthog.reset();
    }
  }, [id]);

  return null;
}
