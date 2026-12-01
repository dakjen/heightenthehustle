import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Member login",
  description: "Sign in to the Heighten The Hustle member portal.",
  alternates: { canonical: "/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
