import { z } from "zod"
import { MIN_SIGN_UP_AGE } from "@/lib/constants"

export const signInSchema = z.object({
    email: z.email("Please enter a valid email address"),
    password: z
        .string()
        .min(1, "Password is required")
        .min(8, "Password must be at least 8 characters")
        .max(32, "Password must be less than 32 characters"),
})

/** Whole years between a date of birth (UTC date) and today, in UTC */
function ageOn(dob: Date, today = new Date()) {
    let age = today.getUTCFullYear() - dob.getUTCFullYear()
    const birthdayPassed =
        today.getUTCMonth() > dob.getUTCMonth() ||
        (today.getUTCMonth() === dob.getUTCMonth() && today.getUTCDate() >= dob.getUTCDate())
    if (!birthdayPassed) age--
    return age
}

export const signUpSchema = z.object({
    first_name: z
        .string()
        .trim()
        .min(1, "First name is required")
        .min(2, "First name must be at least 2 characters")
        .max(30, "First name must be less than 30 characters"),
    // Optional: an empty field becomes undefined
    last_name: z
        .string()
        .trim()
        .max(30, "Last name must be less than 30 characters")
        .transform((value) => value || undefined)
        .optional(),
    username: z
        .string()
        .trim()
        .toLowerCase()
        .min(1, "Username is required")
        .min(2, "Username must be at least 2 characters")
        .max(30, "Username must be less than 30 characters"),
    email: z.email("Please enter a valid email address"),
    password: z
        .string()
        .min(8, "Password must be at least 8 characters")
        .max(32, "Password must be less than 32 characters")
        .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
            "Password must contain at least one uppercase letter, one lowercase letter, and one number"),
    dob: z.coerce
        .date({ error: "Please choose your date of birth" })
        .refine((dob) => ageOn(dob) >= MIN_SIGN_UP_AGE, {
            error: `You must be at least ${MIN_SIGN_UP_AGE} years old to sign up`,
        })
        .refine((dob) => ageOn(dob) <= 120, { error: "Please check your date of birth" }),
})

export type SignInInput = z.infer<typeof signInSchema>
export type SignUpInput = z.infer<typeof signUpSchema>

/**
 * Changing (or, for Google-only accounts, setting) a password. The new password follows the
 * sign-up rules; the current one is checked against the stored hash, so it only needs a
 * sensible length cap here (an empty value simply fails that check).
 */
export const passwordChangeSchema = z.object({
    currentPassword: z.string().max(128).default(""),
    newPassword: signUpSchema.shape.password,
})
