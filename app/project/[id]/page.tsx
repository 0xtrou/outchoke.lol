import { permanentRedirect } from "next/navigation";

/** Legacy URL → /product/{id}/details (308, keeps old links alive). */
export default async function LegacyProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  permanentRedirect(`/product/${id}/details`);
}
