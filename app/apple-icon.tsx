import { brandIconImage } from "@/lib/brand-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIconImage() {
  // iOS crops to its own squircle — use the maskable-safe padding.
  return brandIconImage(180, true);
}
