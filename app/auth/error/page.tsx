import type { Metadata } from "next"
import Link from "next/link"
import DotMatrixBackground from "@/components/dot-matrix-background"

export const metadata: Metadata = { title: "Sign-in problem · CVision" }

export default function AuthErrorPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center px-4">
      <DotMatrixBackground />
      <div className="w-full max-w-[400px] rounded-xl border border-border bg-card px-8 py-8 text-center shadow-[0_10px_40px_var(--elevated-shadow)]">
        <h1 className="text-[1.35rem] font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          We couldn&apos;t complete your sign-in. Please try again.
        </p>
        <Link
          href="/auth/signin"
          className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-md bg-primary text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
        >
          Back to sign in
        </Link>
      </div>
    </main>
  )
}
