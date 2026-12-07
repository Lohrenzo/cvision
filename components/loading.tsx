/** Full-area loading state: an indeterminate <progress> styled as a spinner (see globals.css) */
export default function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <progress aria-label={label} className="loading-spinner" />
    </div>
  )
}
