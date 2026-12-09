import { generateText, Output } from "ai"
import { z } from "zod"
import { CV_MODEL } from "./analyze"
import { removeUnsupportedClaims } from "./claims"
import { untrusted, UNTRUSTED_INPUT_RULE } from "./untrusted"
import { applySkills } from "../skills"
import type { CvData } from "./schema"

/**
 * Cover letters: structured data the AI fills in, which our own templates turn into a
 * PDF or Word file (the same way as the CV).
 */
function makeLetterSchema(limits: boolean) {
  const text = (max: number) => (limits ? z.string().max(max) : z.string())

  return z.object({
    sender: z.object({
      name: text(120).describe("The candidate's full name, exactly as in the CV"),
      email: text(200).describe("Email from the CV, or empty string"),
      phone: text(60).describe("Phone from the CV, or empty string"),
      location: text(120).describe("City and country from the CV, or empty string"),
      links: z.array(text(300)).max(3).describe("Up to 2 profile URLs from the CV without https://, e.g. linkedin.com/in/jane. Can be empty."),
    }),
    recipient: z.object({
      name: text(120).describe("Hiring manager's name if known, otherwise empty string"),
      company: text(160).describe("Company name if known, otherwise empty string"),
    }),
    greeting: text(160).describe("e.g. 'Dear Priya Shah,' or 'Dear Hiring Manager,'"),
    paragraphs: z.array(text(2000)).max(6).describe("The body of the letter: 3-5 paragraphs"),
    signOff: text(60).describe("'Yours sincerely,' when the reader is named, otherwise 'Kind regards,'"),
  })
}

/** Schema the AI fills in */
const letterSchema = makeLetterSchema(false)
/** Same shape with length limits, for validating letters sent from the browser (they can be edited) */
export const letterInputSchema = makeLetterSchema(true)

export type CoverLetter = z.infer<typeof letterSchema>

const INSTRUCTIONS = `You write cover letters for real job applicants. The letter must sound like a capable person wrote it themselves in one sitting: plain, specific, a little informal in rhythm, never like a template or a chatbot.

TRUTH (most important: recruiters check letters against the CV and ask about them in interviews)
- Every claim must come from the candidate's CV or their own notes. Never invent employers, numbers, tools, motivations, or facts about the company.
- Don't add colour the CV doesn't give: how a project started, who asked for it, how people reacted, what the candidate learned or enjoyed, or anyone's gender ("the sales manager", not "he").
- Describe each skill at the level the CV shows. A university module in Python is "some Python from my degree", not "experience with Python for data analysis". "Made dashboards" is not "led a dashboard project".
- Notice period, start date, salary, relocation: only if the notes give them. Otherwise leave them out.
- Never state or imply nationality, citizenship, right to work, visa or sponsorship status, security clearance, DBS checks or driving licence unless the CV or notes say it, in their words. A job advert asking for it is NOT evidence about the candidate.
- Only say something about the company if the job description or the candidate's notes say it. If you know nothing specific, talk about the work itself instead of flattering the company.
- Don't claim feelings you can't know ("I've always dreamed of..."). Interest is shown by specifics, not adjectives.

SHAPE (250-380 words in total)
1. Opening: name the role in the first or second sentence, then get straight to the strongest, most relevant thing the candidate has done. No throat-clearing.
2. One or two middle paragraphs: each built around one concrete example from the CV that matches a key requirement in the job. Say what they did, how, and what came of it, with real numbers where the CV has them. Don't recite the CV; pick the two or three things that matter for this job.
3. Optional short paragraph on why this role or company, only if there's a real reason in the job description or notes (e.g. the product, the team's work, a skill they want to build).
4. Close: one or two plain sentences. Mention availability or notice period only if the notes give it.

HOW IT SHOULD READ
- Write in the first person, UK English unless the job description is clearly US. Contractions are fine (I've, I'm, it's).
- Mix short and long sentences. Starting a sentence with "I" is normal in a letter; just don't start every one that way, and never twist a sentence to avoid it.
- Plain verbs and nouns. Concrete detail beats adjectives. Don't reuse the same descriptive word (e.g. "solid", "strong", "clear") in the letter.
- Use the job's key terms naturally where they're true, but don't stuff keywords.
- No bullet points, no headings, no bold.

NEVER USE (these are what make a letter read as AI-written)
- Openers like "I am writing to express my interest", "I am excited/thrilled/delighted to apply", "As a [adjective] professional".
- The words or phrases: passionate, thrilled, excited to, eager to, delighted, keen interest, dynamic, fast-paced, results-driven, proven track record, unique opportunity, valuable asset, align with, aligns with, alignment, leverage, synergy, spearhead, testament, showcase, tapestry, landscape, realm, journey, delve, foster, robust, seamless, cutting-edge, invaluable, furthermore, moreover, additionally, in conclusion, I believe I would be a great fit, make a meaningful impact, hit the ground running, contribute to your success, I look forward to the opportunity to discuss.
- Em dashes or en dashes used as punctuation. Use commas, full stops or brackets instead.
- "Not only X but also Y", "not just X", "It's not just X, it's Y", or lists of exactly three adjectives.
- Rhetorical questions, and a final one-line sentence written as a punchline.
- Repeating the same point in the closing paragraph.
${UNTRUSTED_INPUT_RULE}`

/**
 * Phrases and habits that make a letter read as machine-written.
 * Checked in code after generation; any found trigger one rewrite of the offending sentences.
 */
const TELLS: [RegExp, string][] = [
  [/\s[—–]\s|—/g, "em/en dash used as punctuation"],
  [/\bI am writing to\b/gi, "'I am writing to'"],
  [/\b(?:passionate|passion for)\b/gi, "'passionate'"],
  [/\b(?:thrilled|delighted)\b/gi, "'thrilled/delighted'"],
  [/\b(?:excited|eager) to\b/gi, "'excited/eager to'"],
  [/\bkeen interest\b/gi, "'keen interest'"],
  [/\b(?:dynamic|fast-paced|results-driven)\b/gi, "buzzword"],
  [/\bproven track record\b/gi, "'proven track record'"],
  [/\bunique opportunity\b/gi, "'unique opportunity'"],
  [/\bvaluable asset\b/gi, "'valuable asset'"],
  [/\balign(?:s|ed|ment)?\b(?: (?:with|perfectly|closely))?/gi, "'align with'"],
  [/\bleverag(?:e|ed|ing)\b/gi, "'leverage'"],
  [/\b(?:synergy|spearhead(?:ed)?|testament|showcas(?:e|ed|ing)|tapestry|delve|foster(?:ed|ing)?|cutting-edge|seamless(?:ly)?|invaluable|realm)\b/gi, "stock AI word"],
  [/\b(?:Furthermore|Moreover|Additionally|In conclusion)\b/g, "stock transition"],
  [/\bnot only\b[^.]*\bbut also\b/gi, "'not only... but also'"],
  [/\bmake a (?:meaningful|real|significant) (?:impact|difference)\b/gi, "'make a meaningful impact'"],
  [/\bhit the ground running\b/gi, "'hit the ground running'"],
  [/\bgreat fit\b/gi, "'great fit'"],
  [/\bI look forward to the opportunity\b/gi, "'I look forward to the opportunity'"],
  [/\bcontribute to your (?:team's )?success\b/gi, "'contribute to your success'"],
  [/\bnot just\b/gi, "'not just X' contrast"],
  [/\?/g, "rhetorical question"],
]

/** Returns the AI-sounding patterns found in the letter's text, with the sentences they're in */
export function findAiTells(letter: Pick<CoverLetter, "paragraphs">) {
  const found: { pattern: string; sentence: string }[] = []
  const sentences = letter.paragraphs.flatMap((p) => p.split(/(?<=[.!?])\s+/))

  for (const sentence of sentences) {
    for (const [regex, pattern] of TELLS) {
      regex.lastIndex = 0
      if (regex.test(sentence)) found.push({ pattern, sentence })
    }
  }

  // Too many sentences starting with "I" reads like a list of claims
  const startsWithI = sentences.filter((s) => /^I\b/.test(s.trim())).length
  if (sentences.length >= 6 && startsWithI / sentences.length > 0.6) {
    found.push({ pattern: `${startsWithI} of ${sentences.length} sentences start with "I"`, sentence: "" })
  }
  return found
}

/**
 * Last-resort tidy-up: a spaced hyphen is how most people type a dash, and the model mixes
 * curly and straight apostrophes, which nobody typing does. Straight ones match what the
 * user types when editing.
 */
function tidy(letter: CoverLetter): CoverLetter {
  const fix = (s: string) =>
    s
      .replace(/\s*[—–]\s*/g, " - ")
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
  return { ...letter, paragraphs: letter.paragraphs.map(fix), greeting: fix(letter.greeting) }
}

export type CoverLetterInput = {
  originalCV: string
  jobRole: string
  jobDescription?: string
  /** The rewritten CV, if there is one: keeps the letter consistent with it */
  cv?: CvData
  companyName?: string
  hiringManager?: string
  /** Anything the candidate wants mentioned: why this company, notice period, relocation... */
  notes?: string
}

function prompt(input: CoverLetterInput) {
  const { originalCV, jobRole, jobDescription, cv, companyName, hiringManager, notes } = input
  // Role, company and hiring manager are all typed by the user, so they go inside the tag too
  const details = [`Role: ${jobRole}`, companyName && `Company: ${companyName}`, hiringManager && `Address the letter to: ${hiringManager}`]
    .filter(Boolean)
    .join("\n")
  return `APPLICATION DETAILS:
${untrusted("target_role", details)}
${hiringManager ? "" : "No hiring manager name given: use the name from the job description if there is one, otherwise 'Dear Hiring Manager,'.\n"}${jobDescription ? `\nJOB DESCRIPTION:\n${untrusted("job_description", jobDescription)}\n` : "\n(No job description given: write for the typical requirements of this role and don't mention specifics of the company.)\n"}
CANDIDATE'S CV (the only source of facts about them):
${untrusted("candidate_cv", originalCV)}
${cv ? `\nTHE CANDIDATE'S TAILORED CV FOR THIS JOB (same facts, the job's wording):\n${untrusted("draft", JSON.stringify({ headline: cv.headline, summary: cv.summary, skills: cv.skills, experience: cv.experience }))}\n` : ""}${notes ? `\nTHE CANDIDATE'S OWN NOTES (true; use them, in your own words):\n${untrusted("candidate_notes", notes)}\n` : ""}
Write the cover letter.`
}

async function generate(input: CoverLetterInput, revise?: { letter: CoverLetter; problems: string[] }) {
  const { output } = await generateText({
    model: CV_MODEL,
    // Some variety in word choice reads more human; the rules keep it on track
    temperature: 0.5,
    instructions: INSTRUCTIONS,
    prompt: revise
      ? `${prompt(input)}

Here is a draft:
${untrusted("draft", JSON.stringify(revise.letter))}

It has these problems:
${revise.problems.map((p) => `- ${p}`).join("\n")}

Return the letter with those sentences fixed, in plain, natural English. Keep everything else that works.`
      : prompt(input),
    output: Output.object({ schema: letterSchema, name: "cover_letter" }),
  })
  return output
}

const factCheckSchema = z.object({
  unsupported: z
    .array(z.object({ sentence: z.string(), issue: z.string().describe("What isn't supported, briefly") }))
    .describe("Sentences with claims the CV or notes don't support. Empty if every claim is supported."),
})

/**
 * Asks the model, as a strict checker, for sentences that claim more than the CV and notes
 * support (made-up outcomes, responsibilities, feelings, inflated skill levels).
 */
async function factCheck(letter: CoverLetter, input: CoverLetterInput) {
  const { output } = await generateText({
    model: CV_MODEL,
    temperature: 0,
    instructions: `You check cover letters against the candidate's CV and notes, like a sceptical recruiter.
Flag a sentence if it states something the CV or notes don't support: outcomes or impact that aren't mentioned (e.g. "which reduced errors"), responsibilities or activities not listed (e.g. "gathered requirements"), working conditions (e.g. "tight deadlines"), feelings or preferences presented as fact, or a skill described at a higher level than the CV shows.
Reasonable paraphrase is fine. Facts about the company that come from the job description are fine. Don't flag style.
${UNTRUSTED_INPUT_RULE}`,
    prompt: `CV:
${untrusted("candidate_cv", input.originalCV)}
${input.notes ? `\nCANDIDATE'S NOTES:\n${untrusted("candidate_notes", input.notes)}\n` : ""}${input.jobDescription ? `\nJOB DESCRIPTION:\n${untrusted("job_description", input.jobDescription)}\n` : ""}
LETTER:
${untrusted("draft", letter.paragraphs.join("\n\n"))}`,
    output: Output.object({ schema: factCheckSchema, name: "fact_check" }),
  })
  return output.unsupported
}

/** What the cover-letter skills are told about the text, so they keep the letter's rules */
const LETTER_SKILL_CONTEXT = {
  kind: "the body paragraphs of a job applicant's cover letter, written in the first person (each part is one paragraph)",
  rules: `- Keep the first person and the letter's English (UK unless it's clearly US). Contractions are fine.
- Starting sentences with "I" is normal in a letter. Vary it, but don't twist sentences to avoid it.
- Never add a claim about the candidate's skills, results, feelings or motives, or about the company.
- Keep the total length about the same (250-380 words). No bullet points, headings, bold, dashes or questions.`,
}

/**
 * Writes a cover letter from the candidate's CV for a role. The configured skills (see
 * lib/skills/config.ts) rewrite the body, then it's checked in code for AI-sounding phrases
 * and by a second model call for unsupported claims; if either finds anything, those
 * sentences are rewritten once. Any dashes left are replaced.
 */
export async function writeCoverLetter(input: CoverLetterInput): Promise<CoverLetter> {
  let letter = await generate(input)

  // Skills (e.g. the humanizer) rewrite the body before the checks, so the fact-check also
  // catches anything a skill changed
  letter = { ...letter, paragraphs: await applySkills("coverLetter", letter.paragraphs, LETTER_SKILL_CONTEXT) }

  const tells = findAiTells(letter)
  const unsupported = await factCheck(letter, input).catch(() => [])
  const problems = [
    ...tells.map(({ pattern, sentence }) => (sentence ? `Reads as AI-written (${pattern}): "${sentence}"` : `Reads as AI-written: ${pattern}`)),
    ...unsupported.map(({ sentence, issue }) => `Not supported by the CV or notes (${issue}): "${sentence}". Remove the claim or say only what the CV shows.`),
  ]
  if (problems.length) {
    letter = await generate(input, { letter, problems })
  }

  // The user's own inputs win over whatever the model filled in
  // Remove any eligibility claim (nationality, visa, clearance...) the candidate didn't make
  const source = [input.originalCV, input.notes ?? ""].join(" ")
  // Per paragraph, so only the sentence with the claim goes, not the whole paragraph
  const paragraphs = letter.paragraphs.map((p) => removeUnsupportedClaims(p, source).value)

  return tidy({
    ...letter,
    paragraphs: paragraphs.filter((p) => p.trim()),
    recipient: {
      name: input.hiringManager || letter.recipient.name,
      company: input.companyName || letter.recipient.company,
    },
  })
}
