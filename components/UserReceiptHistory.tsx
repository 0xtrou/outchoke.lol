"use client";

import { useCallback } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { ReceiptHistoryTable } from "@/components/ReceiptHistoryTable";

/** Pumper-page feed of the shared receipt table: every vote receipt this
 *  identity ever minted, newest first — message, stars, perk, amount and
 *  the receipt link, same columns as the details history tab. */
export function UserReceiptHistory({ donorKey }: { donorKey: string }) {
  const load = useCallback(
    async (page: number) => {
      const res = await fetch(`${BASE_PATH}/api/user-receipts?key=${encodeURIComponent(donorKey)}&page=${page}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("bad response");
      return res.json();
    },
    [donorKey]
  );

  return <ReceiptHistoryTable load={load} mode="donor" />;
}
