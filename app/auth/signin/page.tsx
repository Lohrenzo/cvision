import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import AuthCard from "@/components/auth/auth-card"
import SignInForm, { SignInSwitcher } from "@/components/auth/sign-in-form"

export const metadata: Metadata = { title: "Sign in · CVision" }

export default async function SignInPage() {
  const session = await auth()
  if (session?.user) redirect("/home")

  return (
    <AuthCard title="Sign in to CVision" description="Welcome back. Sign in to continue." switcher={<SignInSwitcher />}>
      <SignInForm />
    </AuthCard>
  )
}
