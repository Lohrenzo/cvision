import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import AuthCard from "@/components/auth/auth-card"
import SignUpForm, { SignUpSwitcher } from "@/components/auth/sign-up-form"

export const metadata: Metadata = { title: "Create an account · CVision" }

export default async function SignUpPage() {
  const session = await auth()
  if (session?.user) redirect("/home")

  return (
    <AuthCard wide title="Create your account" description="Get AI feedback on your CV in minutes." switcher={<SignUpSwitcher />}>
      <SignUpForm />
    </AuthCard>
  )
}
