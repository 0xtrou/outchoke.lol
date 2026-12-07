"use client";

import { useCallback } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { ReceiptHistoryTable } from "@/components/ReceiptHistoryTable";

/** Console feed of the shared receipt table, session-owned: every action
 *  receipt this identity minted, anon ones included — onramp credits excluded. */
export function AccountHistory() {
  const load = useCallback(
    async (page: number, q: string) => {
      const params = new URLSearchParams({ page: String(page), per: "10" });
      if (q) params.set("q", q);
      const res = await fetch(`${BASE_PATH}/api/account/history?${params}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("bad response");
      return res.json();
    },
    []
  );

  return <ReceiptHistoryTable load={load} mode="donor" search />;
}
