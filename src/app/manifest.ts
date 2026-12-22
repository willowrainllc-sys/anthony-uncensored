import type { MetadataRoute } from "next";
import { getSystemConfig } from "@/lib/system";

export default function manifest(): MetadataRoute.Manifest {
  const { name, tagline } = getSystemConfig();
  return {
    name,
    short_name: "Anthony",
    description: tagline,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#05080f",
    theme_color: "#05080f",
    categories: ["productivity", "utilities"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
