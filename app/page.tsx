import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ListChecksIcon, MagnifyingGlassIcon, PencilSimpleLineIcon } from "@phosphor-icons/react/ssr"
import { auth } from "@/auth"
import DotMatrixBackground from "@/components/dot-matrix-background"

const features = [
  { icon: ListChecksIcon, title: "Job matching", text: "See how well your CV fits a specific role." },
  { icon: MagnifyingGlassIcon, title: "Skill gaps", text: "Find the skills and keywords you're missing." },
  { icon: PencilSimpleLineIcon, title: "Rewrite", text: "Get a tailored, ready-to-send PDF version." },
]

export default async function LandingPage() {
  const session = await auth()
  if (session?.user) redirect("/home")

  return (
    <div className="relative flex min-h-dvh flex-col">
      <DotMatrixBackground />

      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="w-full max-w-2xl text-center">
          <Image
            src="/cvision-logo.png"
            alt=""
            width={64}
            height={64}
            priority
            className="mx-auto mb-6 size-16 rounded-full border border-input object-cover"
          />
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            See beyond the <span className="text-brand">resumé</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-muted-foreground text-pretty sm:text-lg">
            CVision analyses your CV against the job you want, shows what&apos;s missing,
            and rewrites it to stand out.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/auth/signup"
              className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-6 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Get started
            </Link>
            <Link
              href="/auth/signin"
              className="inline-flex h-11 items-center justify-center rounded-md border border-input bg-background/60 px-6 text-sm font-medium hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              Sign in
            </Link>
          </div>

          <ul className="mt-14 grid gap-3 text-left sm:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-xl border border-border bg-card/90 p-4">
                <Icon className="mb-3 size-5 text-muted-foreground" aria-hidden="true" />
                <h2 className="text-sm font-medium">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </main>

      <footer className="flex justify-center gap-6 pb-6 text-xs text-muted-foreground">
        <Link href="/terms" className="hover:text-foreground">Terms of Service</Link>
        <Link href="/privacy" className="hover:text-foreground">Privacy Policy</Link>
      </footer>
    </div>
  )
}
