"use client";
import { signOut } from "next-auth/react";

export function SignOut() {
  return (
    <button
      onClick={() => signOut()}
      className="w-full rounded-md px-2 py-1.5 text-left text-muted-foreground hover:bg-accent hover:text-destructive"
      type="button"
    >
      Sign Out
    </button>
  );
}
