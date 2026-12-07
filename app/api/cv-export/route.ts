import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { consume, tooManyRequests } from "@/lib/rate-limit"
import { renderCvDocx, renderLetterDocx } from "@/lib/cv/docx"
import { documentFileName } from "@/lib/cv/format"
import { letterInputSchema } from "@/lib/cv/letter"
import { renderCvPdf, renderLetterPdf } from "@/lib/cv/pdf"
import { CV_TEMPLATES, cvInputSchema } from "@/lib/cv/schema"

const common = {
  template: z.enum(CV_TEMPLATES),
  format: z.enum(["pdf", "docx"]),
  jobRole: z.string().trim().min(1).max(200),
}

const requestSchema = z.discriminatedUnion("document", [
  z.object({
    document: z.literal("cv"),
    cv: cvInputSchema,
    // Keywords for the file's document properties
    keywords: z.array(z.string().max(80)).max(40).optional(),
    ...common,
  }),
  z.object({
    document: z.literal("letter"),
    letter: letterInputSchema,
    // The date printed on the letter, formatted by the browser in the user's own time zone
    date: z.string().trim().min(1).max(40),
    ...common,
  }),
])

const CONTENT_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const

/**
 * Document Export API Route
 *
 * Turns a rewritten CV or a cover letter into a PDF or Word file in the chosen template.
 * Rendered on this server: nothing is sent to any other service.
 *
 * Body (JSON), one of:
 *   { document: "cv", cv, template, format: "pdf" | "docx", jobRole, keywords? }
 *   { document: "letter", letter, template, format, jobRole, date }
 * File names follow First-Last-Job-Role-CV.pdf / First-Last-Job-Role-Cover-Letter.pdf
 * (sent in Content-Disposition).
 */
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 })
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid document data" }, { status: 400 })
  }
  const body = parsed.data

  const limit = await consume("export", session.user.id ?? session.user.email ?? "")
  if (!limit.ok) return tooManyRequests(limit)
  const { template, format, jobRole } = body

  try {
    let file: Buffer
    let fileName: string
    if (body.document === "cv") {
      file = format === "pdf" ? await renderCvPdf(body.cv, template, jobRole, body.keywords) : await renderCvDocx(body.cv, template, jobRole, body.keywords)
      fileName = documentFileName("cv", body.cv.name, jobRole, format)
    } else {
      file = format === "pdf" ? await renderLetterPdf(body.letter, template, jobRole, body.date) : await renderLetterDocx(body.letter, template, jobRole, body.date)
      fileName = documentFileName("letter", body.letter.sender.name, jobRole, format)
    }

    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": CONTENT_TYPES[format],
        // The name only contains letters, digits and hyphens, so it's safe in the header as-is
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    await limit.refund()
    console.error("Document export failed:", error)
    return NextResponse.json({ error: "Couldn't create the file. Please try again." }, { status: 500 })
  }
}
