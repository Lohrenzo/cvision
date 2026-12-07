"use server"
import { AuthError } from "next-auth"
import { unstable_rethrow } from "next/navigation"
import { z } from "zod"
import { auth, signIn, signOut } from "@/auth"
import { getUserByEmail, isUsernameTaken, updateUser } from "@/utils/db"
import { signInSchema, signUpSchema } from "@/lib/zod"

/**
 * State returned to the sign-in / sign-up forms (used with React's useActionState).
 * `values` echoes back what was typed (never passwords) so the form keeps it after an error.
 */
export type AuthFormState = {
  error?: string
  fieldErrors?: Partial<Record<string, string[]>>
  values?: Record<string, string>
}

const text = (formData: FormData, key: string) => {
  const value = formData.get(key)
  return typeof value === "string" ? value : ""
}

/**
 * Builds an ISO date (YYYY-MM-DD) from the three date-of-birth dropdowns.
 * Returns "" when a part is missing or the date doesn't exist (e.g. 31 February).
 */
function dateFromParts(day: string, month: string, year: string) {
  const d = Number(day), m = Number(month), y = Number(year)
  if (!d || !m || !y) return ""
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return ""
  return date.toISOString().slice(0, 10)
}

/** Turns an Auth.js error into a message that's safe and useful to show */
function authErrorMessage(error: AuthError, fallback: string) {
  const cause = error.cause?.err?.message
  if (cause === "Please sign in with Google") return "This account uses Google. Please continue with Google."
  if (cause === "User already exists with this email") return "An account with this email already exists."
  if (cause === "Too many sign-in attempts") return "Too many failed sign-in attempts. Please wait 15 minutes and try again."
  if (cause === "Too many sign-ups") return "Too many accounts have been created from your network. Please try again in an hour."
  return fallback
}

/**
 * Credentials sign-up action
 *
 * Validates on the server first so the form can show field-level errors,
 * then signs the new user in. Redirects to /home on success.
 */
export async function handleSignUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    first_name: text(formData, "first_name"),
    last_name: text(formData, "last_name"),
    username: text(formData, "username"),
    email: text(formData, "email"),
    dob_day: text(formData, "dob_day"),
    dob_month: text(formData, "dob_month"),
    dob_year: text(formData, "dob_year"),
  }
  const dob = dateFromParts(values.dob_day, values.dob_month, values.dob_year)

  const parsed = signUpSchema.safeParse({ ...values, password: text(formData, "password"), dob })
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values }
  }

  const data = parsed.data
  const fieldErrors: Record<string, string[]> = {}
  if (await getUserByEmail(data.email)) fieldErrors.email = ["An account with this email already exists"]
  if (await isUsernameTaken(data.username)) fieldErrors.username = ["This username is already taken"]
  if (Object.keys(fieldErrors).length) return { fieldErrors, values }

  try {
    await signIn("credentials-signup", {
      first_name: data.first_name,
      last_name: data.last_name ?? "",
      username: data.username,
      email: data.email,
      password: data.password,
      dob,
      redirectTo: "/home",
    })
  } catch (error) {
    // A successful sign-in "throws" a redirect: let Next.js handle it
    unstable_rethrow(error)
    if (error instanceof AuthError) {
      return { error: authErrorMessage(error, "We couldn't create your account. Please try again."), values }
    }
    throw error
  }
  return {}
}

/**
 * Credentials sign-in action
 *
 * Redirects to /home on success, otherwise returns an error for the form.
 */
export async function handleSignIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = { email: text(formData, "email") }
  const parsed = signInSchema.safeParse({ ...values, password: text(formData, "password") })
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values }
  }

  try {
    await signIn("credentials-signin", { ...parsed.data, redirectTo: "/home" })
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof AuthError) {
      return { error: authErrorMessage(error, "Incorrect email or password."), values }
    }
    throw error
  }
  return {}
}

/**
 * Google authentication action handler.
 * Uses google to sign in or sign up the user.
 *
 * @returns Redirects to the home page on success
 */
export async function authenticateWithGoogle() {
  await signIn("google", {
    redirectTo: "/home",
  });
}


/**
 * Signout action handler
 *
 * @returns Redirects to the login page
 */
export async function handleSignOut() {
  await signOut()
  // redirect('/auth/login')
}

/**
 * Update user action handler
 *
 * The user is always taken from the server-side session, never from the client,
 * so a signed-in user can only update their own profile.
 *
 * @returns The user's public profile on success, otherwise throws error
 */
export async function handleUpdateUser(formData: FormData) {
  const session = await auth()
  const userId = session?.user?.id
  if (!userId) {
    throw new Error("Authentication required")
  }

  const username = (formData.get("username") as string | null) ?? ""
  return updateUser(
    userId,
    username.trim().toLowerCase(),
    formData.get("firstName") as string,
    formData.get("lastName") as string
  )
}
