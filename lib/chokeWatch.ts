/**
 * Client-side pub/sub letting any ChokeModal instance match its own choke
 * confirmation on the live feed without prop-drilling SSE access.
 * Keyed by clientId; App's event handler publishes on matching clicks events.
 */

type Cb = () => void;

const watchers = new Map<string, Set<Cb>>();

export function emitChokeConfirmed(clientId: string): void {
  const set = watchers.get(clientId);
  if (!set) return;
  watchers.delete(clientId);
  for (const cb of set) {
    try {
      cb();
    } catch {
      /* listener errors never break the feed */
    }
  }
}

/** Returns an unsubscribe fn. Fires at most once per submitted choke. */
export function watchChoke(clientId: string, cb: Cb): () => void {
  if (!clientId) return () => {};
  const set = watchers.get(clientId) ?? new Set<Cb>();
  set.add(cb);
  watchers.set(clientId, set);
  return () => {
    const cur = watchers.get(clientId);
    if (!cur) return;
    cur.delete(cb);
    if (!cur.size) watchers.delete(clientId);
  };
}
