import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Heighten The Hustle Member Portal",
    short_name: "HTH Portal",
    description: "Classes, funding, tools and a team in your corner for small business owners.",
    start_url: "/",
    display: "standalone",
    background_color: "#2b2b2b",
    theme_color: "#910000",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
