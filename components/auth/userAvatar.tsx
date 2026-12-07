"use client";
import { useSession } from "next-auth/react";
import { SignOut } from "@/components/auth/signout";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";

export default function UserAvatar({ session }: { session: any }) {
  const { update, status } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  // Force session update when component mounts and we have no session data
  useEffect(() => {
    if (status === "authenticated" && session && !session.user.first_name) {
      console.log("Updating session to get latest user data...");
      update(); // This forces a session refresh
    }
  }, [session, status, update]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  if (status === "loading")
    return (
      <div className="size-9 rounded-full border border-input bg-muted" aria-hidden="true" />
    );
  if (!session?.user) return null;

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="rounded-full focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
      <img
        className="size-9 rounded-full border border-input object-cover transition-colors hover:border-brand"
        width={36}
        height={36}
        src={
          session.user.image ??
          `https://avatar.iran.liara.run/username?username=${session.user.first_name}+${session.user.last_name}`
        }
        alt=""
      />
      </button>
      {isOpen && (
        <div className="absolute right-0 top-12 z-30 grid min-w-56 grid-cols-1 rounded-lg border border-border bg-card shadow-[0_10px_40px_rgba(0,0,0,0.8)]">
          <div className="w-full border-b border-border px-4 py-3 text-left text-sm">
            <p className="font-medium text-foreground">{session.user.username}</p>
            <p className="truncate text-muted-foreground">{session.user.email}</p>
          </div>
          <div className="grid w-full grid-cols-1 gap-1 p-2 text-sm">
            <Link
              href="/settings"
              className="rounded-md px-2 py-1.5 text-foreground/85 hover:bg-accent hover:text-foreground"
            >
              Account Settings
            </Link>
            <SignOut />
          </div>
        </div>
      )}
    </div>
  );
}
