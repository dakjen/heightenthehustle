import type { Metadata } from "next";
import { DM_Sans, Bebas_Neue } from "next/font/google"; // Modified import
import "./globals.css";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["400", "500", "700"],
});

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  subsets: ["latin"],
  weight: ["400"],
});

const SITE = "https://portal.heightenthehustle.net";
const DESCRIPTION =
  "The member portal for Heighten The Hustle, a Project Community Capital program for small business owners: classes, funding, tools and a team in your corner. Accounts are approved by our team.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Heighten The Hustle | Member Portal", template: "%s | Heighten The Hustle" },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE,
    siteName: "Heighten The Hustle",
    title: "Heighten The Hustle | Member Portal",
    description: DESCRIPTION,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "Heighten The Hustle member portal: Elevate your hustle." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Heighten The Hustle | Member Portal",
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${dmSans.variable} ${bebasNeue.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
