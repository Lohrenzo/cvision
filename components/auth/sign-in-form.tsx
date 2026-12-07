"use client"

import Link from "next/link"
import { useActionState } from "react"
import { handleSignIn, type AuthFormState } from "@/app/actions/auth"
import GoogleButton from "@/components/auth/google-button"
import { FieldError, FormError, OrDivider, PasswordInput, SubmitButton, fieldClass, labelClass } from "@/components/auth/form-parts"

export default function SignInForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(handleSignIn, {})
  const errors = state.fieldErrors ?? {}

  return (
    <>
      <form action={formAction} className="flex flex-col gap-3">
        <FormError message={state.error} />

        <div>
          <label htmlFor="email" className={labelClass}>Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            required
            placeholder="name@example.com"
            defaultValue={state.values?.email}
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            className={fieldClass}
          />
          <FieldError id="email-error" errors={errors.email} />
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>Password</label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            enterKeyHint="done"
            required
            invalid={!!errors.password}
            describedBy={errors.password ? "password-error" : undefined}
          />
          <FieldError id="password-error" errors={errors.password} />
        </div>

        <SubmitButton pending={pending} pendingText="Signing in…">Sign in</SubmitButton>
      </form>

      <OrDivider />
      <GoogleButton label="Continue with Google" />
    </>
  )
}

export function SignInSwitcher() {
  return (
    <>
      Don&apos;t have an account?{" "}
      <Link href="/auth/signup" className="font-medium text-foreground hover:text-brand">
        Sign up
      </Link>
    </>
  )
}
