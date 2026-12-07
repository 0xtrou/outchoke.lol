"use client";

import { useEffect } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { usePathname } from "next/navigation";

const SID_KEY = "outchoke-sid";
const ATTRIB_KEY = "outchoke-attrib";

/**
 * First-party traffic beacon — the client half of /api/beacon.
 * UTM params are captured once on landing (first-touch wins for the
 * session), stashed in sessionStorage, and attached to every pageview.
 * Session id is a random localStorage uuid: no cookies, no fingerprinting.
 */
export function Beacon() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const qs = new URLSearchParams(window.location.search);
      const us = qs.get("utm_source");
      if (us || qs.get("utm_campaign") || qs.get("ref")) {
        // ?ref=<domain> (our own legacy param) maps to a synthetic source
        sessionStorage.setItem(
          ATTRIB_KEY,
          JSON.stringify({
            us: us?.slice(0, 64) ?? "",
            um: qs.get("utm_medium")?.slice(0, 64) ?? "",
            uc: qs.get("utm_campaign")?.slice(0, 64) ?? "",
            ut: qs.get("utm_term")?.slice(0, 64) ?? "",
          })
        );
      }

      let sid = localStorage.getItem(SID_KEY);
      if (!sid || !/^[A-Za-z0-9-]{8,64}$/.test(sid)) {
        sid = crypto.randomUUID();
        localStorage.setItem(SID_KEY, sid);
      }

      let attrib: Record<string, string> = {};
      try {
        attrib = JSON.parse(sessionStorage.getItem(ATTRIB_KEY) ?? "{}");
      } catch {}

      fetch(BASE_PATH + "/api/beacon", {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          path: pathname,
          ref: typeof document !== "undefined" ? document.referrer : "",
          sid,
          us: attrib.us ?? "",
          um: attrib.um ?? "",
          uc: attrib.uc ?? "",
          ut: attrib.ut ?? "",
        }),
      }).catch(() => {});
    } catch {
      /* never break rendering over telemetry */
    }
  }, [pathname]);

  return null;
}
