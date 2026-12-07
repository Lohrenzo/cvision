"use client"

import { useId, useRef, useState } from "react"
import { signOut } from "next-auth/react"
import { WarningIcon } from "@phosphor-icons/react/ssr"
import { fieldClass, labelClass, PasswordInput } from "@/components/auth/form-parts"

type Props = {
  email: string
  /** Email sign-up accounts confirm with their password; Google-only accounts type their email */
  hasPassword: boolean
}

/**
 * "Delete account" section for the settings page.
 *
 * Opens a native modal <dialog> (focus containment, Esc to close, inert page and focus
 * return come from the browser). The user must confirm who they are again before
 * DELETE /api/account removes the account, then they're signed out.
 */
export default function DeleteAccount({ email, hasPassword }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const titleId = useId()
  const fieldId = useId()
  const errorId = useId()

  const open = () => {
    setError("")
    dialogRef.current?.showModal()
  }

  const close = () => {
    if (!pending) dialogRef.current?.close()
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = String(new FormData(event.currentTarget).get("confirmation") ?? "")
    setPending(true)
    setError("")

    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(hasPassword ? { password: value } : { confirmEmail: value }),
      })

      if (response.status === 204) {
        // The account is gone: clear the session cookie and leave
        await signOut({ redirectTo: "/" })
        return
      }
      const data = await response.json().catch(() => ({}))
      setError(data.error ?? "Couldn't delete your account. Please try again.")
    } catch {
      setError("Network error. Please try again.")
    }
    setPending(false)
  }

  return (
    <section
      aria-labelledby={`${titleId}-section`}
      className="rounded-xl border border-destructive/40 bg-card p-6"
    >
      <h2 id={`${titleId}-section`} className="text-lg font-semibold text-foreground">
        Delete account
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Permanently delete your account and personal details. This can&apos;t be undone.
      </p>
      <button
        type="button"
        onClick={open}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-md border border-destructive/60 px-4 text-sm font-medium text-destructive transition-colors hover:bg-destructive hover:text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card"
      >
        Delete account…
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        // While the request is running, Esc mustn't close the dialog
        onCancel={(event) => pending && event.preventDefault()}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-card p-6 text-foreground shadow-2xl backdrop:bg-black/70"
      >
        <form onSubmit={handleSubmit} noValidate>
          <div className="flex items-start gap-3">
            <WarningIcon weight="fill" className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
            <div>
              <h1 id={titleId} className="text-lg font-semibold">Delete your account?</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                This permanently deletes <span className="text-foreground">{email}</span>, your
                profile and any linked Google sign-in. You&apos;ll be signed out on every device.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor={fieldId} className={labelClass}>
              {hasPassword ? "Enter your password to confirm" : "Type your email address to confirm"}
            </label>
            {hasPassword ? (
              <PasswordInput
                id={fieldId}
                name="confirmation"
                autoComplete="current-password"
                required
                invalid={!!error}
                describedBy={error ? errorId : undefined}
              />
            ) : (
              <input
                id={fieldId}
                name="confirmation"
                type="email"
                autoComplete="off"
                spellCheck={false}
                placeholder={email}
                required
                aria-invalid={!!error || undefined}
                aria-describedby={error ? errorId : undefined}
                className={fieldClass}
              />
            )}
            <p id={errorId} role="alert" className="mt-1.5 min-h-4 text-xs text-destructive">
              {error}
            </p>
          </div>

          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {/* The safe action gets focus first */}
            <button
              type="button"
              autoFocus
              onClick={close}
              disabled={pending}
              className="h-10 rounded-md border border-input px-4 text-sm font-medium hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="h-10 rounded-md bg-destructive px-4 text-sm font-medium text-white hover:bg-destructive/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? "Deleting…" : "Delete my account"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
