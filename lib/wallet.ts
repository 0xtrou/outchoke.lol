import { store } from "./store";
import { authStore } from "./db/auth";
import { claimDayKey, nextClaimResetAt, toPower } from "./power";

/** What every wallet surface renders: display POWER + today's claim state. */
export interface WalletView {
  power: number;
  /** already claimed for the current Asia/Ho_Chi_Minh day */
  claimed: boolean;
  /** epoch ms of the next 00:00 UTC+7 reset */
  nextResetAt: number;
}

export async function walletFor(sub: string, now = Date.now()): Promise<WalletView> {
  const [stored, claimed] = await Promise.all([
    store.powerBalance(sub),
    authStore.claimedOn(sub, claimDayKey(now)),
  ]);
  return { power: toPower(stored), claimed, nextResetAt: nextClaimResetAt(now) };
}
