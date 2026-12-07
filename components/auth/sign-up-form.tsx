"use client"

import Link from "next/link"
import { useActionState } from "react"
import { handleSignUp, type AuthFormState } from "@/app/actions/auth"
import GoogleButton from "@/components/auth/google-button"
import { FieldError, FormError, OrDivider, PasswordInput, SubmitButton, fieldClass, labelClass } from "@/components/auth/form-parts"
import { MIN_SIGN_UP_AGE } from "@/lib/constants"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const latestYear = new Date().getFullYear() - MIN_SIGN_UP_AGE
const YEARS = Array.from({ length: 100 }, (_, i) => latestYear - i)

/** Props for a text field: label, error wiring and the value to restore after an error */
function fieldProps(name: string, state: AuthFormState) {
  const errors = state.fieldErrors?.[name]
  return {
    errors,
    inputProps: {
      id: name,
      name,
      defaultValue: state.values?.[name],
      "aria-invalid": errors ? true : undefined,
      "aria-describedby": errors ? `${name}-error` : undefined,
      className: fieldClass,
    },
  }
}

export default function SignUpForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(handleSignUp, {})
  const firstName = fieldProps("first_name", state)
  const lastName = fieldProps("last_name", state)
  const username = fieldProps("username", state)
  const email = fieldProps("email", state)
  const passwordErrors = state.fieldErrors?.password
  const dobErrors = state.fieldErrors?.dob

  return (
    <>
      <form action={formAction} className="flex flex-col gap-3">
        <FormError message={state.error} />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="first_name" className={labelClass}>First name</label>
            <input {...firstName.inputProps} type="text" autoComplete="given-name" required placeholder="Jane" />
            <FieldError id="first_name-error" errors={firstName.errors} />
          </div>
          <div>
            <label htmlFor="last_name" className={labelClass}>
              Last name <span className="font-normal text-muted-foreground/70">(optional)</span>
            </label>
            <input {...lastName.inputProps} type="text" autoComplete="family-name" placeholder="Doe" />
            <FieldError id="last_name-error" errors={lastName.errors} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="username" className={labelClass}>Username</label>
            <input
              {...username.inputProps}
              type="text"
              autoComplete="nickname"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              placeholder="janedoe"
            />
            <FieldError id="username-error" errors={username.errors} />
          </div>
          <div>
            <label htmlFor="email" className={labelClass}>Email</label>
            <input {...email.inputProps} type="email" autoComplete="username" spellCheck={false} required placeholder="name@example.com" />
            <FieldError id="email-error" errors={email.errors} />
          </div>
        </div>

        <div>
          <label htmlFor="password" className={labelClass}>Password</label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={32}
            invalid={!!passwordErrors}
            describedBy={passwordErrors ? "password-hint password-error" : "password-hint"}
          />
          <p id="password-hint" className="mt-1.5 text-left text-xs text-muted-foreground">
            8–32 characters, with an uppercase letter, a lowercase letter and a number.
          </p>
          <FieldError id="password-error" errors={passwordErrors} />
        </div>

        <fieldset aria-describedby={dobErrors ? "dob-error" : undefined}>
          <legend className={labelClass}>Date of birth</legend>
          <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
            <select
              name="dob_day"
              aria-label="Day"
              autoComplete="bday-day"
              required
              defaultValue={state.values?.dob_day ?? ""}
              aria-invalid={dobErrors ? true : undefined}
              className={fieldClass}
            >
              <option value="" disabled>Day</option>
              {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select
              name="dob_month"
              aria-label="Month"
              autoComplete="bday-month"
              required
              defaultValue={state.values?.dob_month ?? ""}
              aria-invalid={dobErrors ? true : undefined}
              className={fieldClass}
            >
              <option value="" disabled>Month</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <select
              name="dob_year"
              aria-label="Year"
              autoComplete="bday-year"
              required
              defaultValue={state.values?.dob_year ?? ""}
              aria-invalid={dobErrors ? true : undefined}
              className={fieldClass}
            >
              <option value="" disabled>Year</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <FieldError id="dob-error" errors={dobErrors} />
        </fieldset>

        <SubmitButton pending={pending} pendingText="Creating account…">Create account</SubmitButton>
      </form>

      <OrDivider />
      <GoogleButton label="Sign up with Google" />
    </>
  )
}

export function SignUpSwitcher() {
  return (
    <>
      Already have an account?{" "}
      <Link href="/auth/signin" className="font-medium text-foreground hover:text-brand">
        Sign in
      </Link>
    </>
  )
}
