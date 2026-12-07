import type { MetadataRoute } from "next";
import {
  BRAND_DARK,
  BRAND_NAME,
} from "@/lib/brand-image";
import { BASE_PATH } from "@/lib/base-path";

const icon = (size: number, purpose: "any" | "maskable") => ({
  src: `${BASE_PATH}/icons/icon?resolution=${size}x${size}${purpose === "maskable" ? "&maskable=1" : ""}`,
  sizes: `${size}x${size}`,
  type: "image/png",
  purpose,
});

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND_NAME} — the internet's leaderboard`,
    short_name: BRAND_NAME,
    description:
      "everything has a leaderboard now. send a pump. watch it rank. choke with honor, outlast the rest.",
    id: `${BASE_PATH}/`,
    start_url: `${BASE_PATH}/`,
    scope: `${BASE_PATH}/`,
    display: "standalone",
    orientation: "portrait",
    background_color: BRAND_DARK,
    theme_color: BRAND_DARK,
    categories: ["entertainment"],
    icons: [
      icon(192, "any"),
      icon(512, "any"),
      icon(1024, "any"),
      icon(192, "maskable"),
      icon(512, "maskable"),
    ],
  };
}
