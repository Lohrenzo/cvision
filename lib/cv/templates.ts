/*
 * CV and cover letter templates. Kept free of Zod and other server code because the
 * template picker imports it in the browser.
 */

/** The ATS-friendly templates users can pick from. All are single column. */
export const CV_TEMPLATES = ["classic", "modern", "compact"] as const
export type CvTemplate = (typeof CV_TEMPLATES)[number]

export const CV_TEMPLATE_LABELS: Record<CvTemplate, { name: string; description: string }> = {
  classic: { name: "Classic", description: "Serif, centred header. Traditional and formal." },
  modern: { name: "Modern", description: "Clean sans-serif with a navy accent." },
  compact: { name: "Compact", description: "Tighter spacing to fit more on each page." },
}
