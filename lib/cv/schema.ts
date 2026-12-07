import { z } from "zod"

/**
 * Structured CV data.
 *
 * The AI fills this in (structured output), then our own templates turn it into a PDF or
 * Word file, so the AI never writes HTML or layout. OpenAI strict schemas don't allow
 * optional fields, so missing values are empty strings or empty arrays.
 *
 * Length limits also protect the export route, which receives this data from the browser.
 */
/**
 * Builds the schema. With `limits`, strings get maximum lengths: used to validate data
 * coming from the browser. Without, it's the schema sent to OpenAI, whose strict mode
 * doesn't support string length limits.
 */
function makeCvSchema(limits: boolean) {
  const text = (max: number) => (limits ? z.string().max(max) : z.string())
  const list = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max)

  return z.object({
    name: text(120).describe("Full name, exactly as in the original CV"),
    headline: text(160).describe("Professional title aimed at the target role, e.g. 'Data Analyst'. Must be truthful."),
    contact: z.object({
      email: text(200).describe("Email address, or empty string"),
      phone: text(60).describe("Phone number, or empty string"),
      location: text(120).describe("City and country, or empty string"),
      links: list(
        z.object({
          label: text(60).describe("e.g. LinkedIn, GitHub, Portfolio"),
          url: text(300).describe("Full URL without https://, e.g. linkedin.com/in/jane"),
        }),
        6,
      ),
    }),
    summary: text(1200).describe("Professional summary, 3-4 sentences"),
    skills: list(
      z.object({
        category: text(60).describe("e.g. 'Programming', 'Tools', 'Methods'"),
        items: list(text(80), 30),
      }),
      10,
    ),
    experience: list(
      z.object({
        title: text(160),
        company: text(160),
        location: text(120).describe("Location, or empty string"),
        start: text(40).describe("Start date as 'Mon YYYY', e.g. 'Jan 2022'"),
        end: text(40).describe("End date as 'Mon YYYY' or 'Present'"),
        bullets: list(text(400), 10),
      }),
      15,
    ),
    education: list(
      z.object({
        qualification: text(200).describe("e.g. 'BSc Computer Science (First Class)'"),
        institution: text(200),
        location: text(120).describe("Location, or empty string"),
        start: text(40).describe("Start date, or empty string"),
        end: text(40).describe("End or graduation date, or empty string"),
        details: list(text(300), 6).describe("Relevant modules, dissertation, honours. Can be empty."),
      }),
      8,
    ),
    projects: list(
      z.object({
        name: text(160),
        link: text(300).describe("URL without https://, or empty string"),
        bullets: list(text(400), 6),
      }),
      8,
    ),
    certifications: list(text(200), 15).describe("e.g. 'Google Data Analytics Certificate (2023)'"),
    additional: list(
      z.object({
        heading: text(60).describe("e.g. 'Languages', 'Awards', 'Volunteering'"),
        items: list(text(300), 10),
      }),
      5,
    ),
  })
}

/** Schema the AI fills in */
export const cvSchema = makeCvSchema(false)
/** Same shape with length limits, for validating CV data sent from the browser */
export const cvInputSchema = makeCvSchema(true)

export type CvData = z.infer<typeof cvSchema>

// Template names live in a file without Zod, so the browser bundle doesn't include Zod
export { CV_TEMPLATES, CV_TEMPLATE_LABELS, type CvTemplate } from "./templates"
