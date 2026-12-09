import Image from "next/image"
import Link from "next/link"
import DotMatrixBackground from "@/components/dot-matrix-background"

interface AuthCardProps {
  title: string
  description: string
  children: React.ReactNode
  /** Line under the card, e.g. "Don't have an account? Sign up" */
  switcher: React.ReactNode
  /** Wider card for forms with two-column rows */
  wide?: boolean
}

/**
 * Shared layout for the sign-in and sign-up pages:
 * animated dot background, centred dark card, logo, heading, legal footer.
 */
export default function AuthCard({ title, description, children, switcher, wide }: AuthCardProps) {
  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10">
      <DotMatrixBackground />

      <div
        className={`w-full ${wide ? "max-w-[480px]" : "max-w-[400px]"} rounded-xl border border-border bg-card px-6 py-8 shadow-[0_10px_40px_var(--elevated-shadow)] sm:px-8`}
      >
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="CVision home" className="mb-3 rounded-full">
            <Image
              src="/cvision-logo.png"
              alt=""
              width={44}
              height={44}
              priority
              className="size-11 rounded-full border border-input object-cover"
            />
          </Link>
          <h1 className="text-[1.35rem] font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>

        <div className="mt-5">{children}</div>

        <p className="mt-5 text-center text-sm text-muted-foreground">{switcher}</p>

        <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
          By continuing, you agree to CVision&apos;s{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </main>
  )
}
