/**
 * The app is served under a path on a shared host
 * (https://opensource.solo.engineer/outchoke). next.config.ts sets this as
 * `basePath`, so <Link>, router, redirect() and metadata get it for free —
 * but raw browser APIs (fetch, EventSource, <a>/<img>/<iframe> src,
 * location.href, service worker) do not: prefix those with BASE_PATH.
 */
export const BASE_PATH = "/outchoke";

/** Prefix an app-absolute path ("/api/x") with the base path. */
export const withBase = (path: string): string => `${BASE_PATH}${path}`;
