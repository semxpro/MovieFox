import type { MetadataRoute } from "next";

/** PWA manifest: installable and WebView-friendly (standalone display, safe-area ready). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MovieFox — Movies & Series",
    short_name: "MovieFox",
    description: "Stream feature films, series and shorts on MovieFox.",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#06070b",
    theme_color: "#06070b",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/favicon.png", sizes: "192x192", type: "image/png" },
    ],
  };
}
