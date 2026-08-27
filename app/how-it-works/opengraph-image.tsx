// Reuses the root brand card on purpose — no dedicated art for this route.
// Local convention file so Next auto-wires og:image (house rule: never
// hand-set openGraph.images in generateMetadata).
export { default, alt, revalidate, size } from "@/app/opengraph-image";
