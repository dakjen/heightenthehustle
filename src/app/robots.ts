import type { MetadataRoute } from "next";

const SITE = "https://portal.heightenthehustle.net";
const PRIVATE = ["/dashboard", "/api", "/reset-password", "/logout"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE },
      // AI crawlers are welcome on the public pages.
      { userAgent: ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "CCBot"], allow: "/", disallow: PRIVATE },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
