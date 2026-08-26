import type { NextRequest } from "next/server";
import {
  brandFullImage,
  brandIconImage,
  parseResolution,
} from "@/lib/brand-image";

export const runtime = "nodejs";

const CACHE_CONTROL =
  "public, max-age=14400, s-maxage=1209600, stale-while-revalidate=86400";

/**
 * GET /icons/icon?resolution=192x192&maskable=1 — hand glyph only.
 * GET /icons/full?resolution=400x400            — glyph + wordmark.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode } = await params;
  const url = new URL(req.url);
  const { w, h } = parseResolution(url.searchParams.get("resolution"));

  const img =
    mode === "icon"
      ? brandIconImage(w, url.searchParams.get("maskable") === "1")
      : mode === "full"
        ? brandFullImage(w, h)
        : null;
  if (!img) return new Response("not found", { status: 404 });

  return new Response(img.body as ReadableStream, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": CACHE_CONTROL,
    },
  });
}
