import { INDEXNOW_KEY } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

async function serveKey(key: string): Promise<Response> {
  if (key !== INDEXNOW_KEY) return new Response("not found", { status: 404 });
  return new Response(INDEXNOW_KEY, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}

export async function GET(req: Request) {
  const key = new URL(req.url).searchParams.get("key") ?? "";
  return serveKey(key);
}
