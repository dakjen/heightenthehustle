import type { MetadataRoute } from "next";

const SITE = "https://portal.heightenthehustle.net";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date("2026-12-01");
  return [
    { url: `${SITE}/`, lastModified, priority: 1 },
    { url: `${SITE}/create-account`, lastModified, priority: 0.8 },
    { url: `${SITE}/login`, lastModified, priority: 0.6 },
    { url: `${SITE}/privacy`, lastModified, priority: 0.3 },
    { url: `${SITE}/terms`, lastModified, priority: 0.3 },
  ];
}
