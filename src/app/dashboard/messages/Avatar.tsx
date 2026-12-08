"use client";

import { useState } from "react";
import type { MessageRole } from "./types";

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  role?: MessageRole;
  size?: "xs" | "sm" | "md" | "lg";
  active?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps["size"]>, string> = {
  xs: "h-6 w-6 text-xs",
  sm: "h-9 w-9 text-base",
  md: "h-10 w-10 text-lg",
  lg: "h-12 w-12 text-xl",
};

function getInitials(name: string): string {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
}

export default function Avatar({ name, photoUrl, role, size = "sm", active = false }: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  if (photoUrl && !imgError) {
    return (
      // Plain <img> handles any stored blob URL cleanly and falls back to initials on error.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        onError={() => setImgError(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover ${
          active ? "ring-2 ring-[#910000]/40" : "ring-1 ring-black/10"
        }`}
      />
    );
  }

  const tone = active
    ? "bg-[#910000] text-white"
    : role === "admin"
      ? "bg-[#910000]/12 text-[#910000] ring-1 ring-inset ring-[#910000]/20"
      : role === "internal"
        ? "bg-[#2b2b2b] text-white"
        : "bg-[#ebebeb] text-[#2b2b2b] ring-1 ring-inset ring-black/5";

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} ${tone} flex shrink-0 items-center justify-center rounded-full font-display leading-none tracking-wide select-none`}
    >
      {getInitials(name)}
    </div>
  );
}
