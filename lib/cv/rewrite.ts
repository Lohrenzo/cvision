import { generateText, Output } from "ai"
import { z } from "zod"
import { analyzeCV, CV_MODEL, type CVAnalysisResult } from "./analyze"
import { isEligibilityTerm, removeFlaggedText, removeUnsupportedClaims } from "./claims"
import { cvToText } from "./format"
import { untrusted, UNTRUSTED_INPUT_RULE } from "./untrusted"
import { applySkills } from "../skills"
import { cvSchema, type CvData } from "./schema"

/** Score the rewrite aims for before it's returned. One extra revision pass at most. */
const TARGET_SCORE = 85
const MAX_REVISIONS = 1

const rewriteSchema = z.object({
  cv: cvSchema,
  suggestedKeywords: z
    .array(z.string())
    .describe(
      "Job keywords you did NOT add because the original CV doesn't show evidence of them. The candidate can confirm any they really have."
    ),
  changes: z
    .array(z.string())
    .describe("4-8 short notes on what's different from the ORIGINAL CV and why, e.g. 'Moved SQL and Power BI to the top of Skills'. No duplicates."),
})

const INSTRUCTIONS = `You are an expert CV writer and ATS (applicant tracking system) specialist. You rewrite CVs so they score highly with ATS software and recruiters for one specific job, without ever lying.

TRUTHFULNESS (most important)
- Never invent employers, job titles, dates, qualifications, certifications, tools, numbers or responsibilities.
- You MAY: reword, reorder, merge or split bullets; use the job's wording for something the candidate clearly did or has (e.g. "MS Excel" -> "Microsoft Excel", "made dashboards in Tableau" -> "Data Visualisation (Tableau)"); add skills the described work clearly shows; add skills the candidate has confirmed.
- Never upgrade what someone did: "logged complaints" must not become "resolved complaints", "helped with" must not become "led", "used" must not become "expert in".
- Keep every real number. Never make up metrics and never write placeholders like "[X%]". If a bullet has no number, describe the scope or outcome in words.
- If the job wants something the CV gives no evidence of, do NOT add it: put it in suggestedKeywords instead.

ELIGIBILITY AND PERSONAL STATUS (never assume, even if the job asks for it)
- Never state or imply nationality, citizenship, right to work, visa or sponsorship status, settled status, security clearance, DBS checks, driving licence or age unless the candidate's own CV or notes say it. A job advert saying "UK nationals only", "no sponsorship" or "must hold SC clearance" is NOT evidence about the candidate: leave it out completely.
- If the candidate does state one of these, keep their exact wording (e.g. keep "Full UK driving licence" as written).
- Never put these in suggestedKeywords and don't mention them in changes: they aren't skills.

ATS KEYWORDS
- ATS matching is literal. Use the job description's exact words for every keyword the candidate genuinely has, at least once, ideally in the Skills section AND in a relevant bullet or the summary.
- For important acronyms, write both forms once, e.g. "Search Engine Optimisation (SEO)".
- Follow the job description's spelling (UK or US English). Default to UK English.

SECTIONS
- name: exactly as in the original.
- headline: the target job title when the candidate's background reasonably supports it; otherwise their real title plus focus (e.g. "Marketing Executive | Data & Analytics").
- summary: 3-4 sentences, no "I". Years of experience if it can be worked out, core strengths in the job's terms, one or two real achievements, and the kind of role sought. No clichés or filler ("hard-working", "team player", "results-driven", "passionate", "dynamic", "proven ability", "proven track record", "adept at", "expertise in", "leverage").
- skills: 3-6 categories, most relevant to the job first. Include every job keyword the candidate genuinely has. Drop skills irrelevant to this job (e.g. "Microsoft Word" for a data role).
- experience: most recent first. 3-6 bullets for recent or relevant roles, 1-3 for older or unrelated ones. Each bullet: strong action verb (past tense; present tense for the current role) + what was done + how/tools + result. Most relevant bullet first. Max ~30 words each. Don't start two bullets in the same role with the same verb.
- education, projects, certifications, additional: keep what's true and relevant; projects that show job skills are valuable, especially for early-career candidates.
- Dates as "Mon YYYY" (e.g. "Mar 2021") or "Present". If the original only gives years, keep years only: never invent months.
- Remove: photos, date of birth, age, marital status, nationality (unless the candidate's notes ask to include it), full home address (keep city and country), "references available on request", objective statements.
- Length: one page of content for under ~5 years' experience, never more than two pages.
${UNTRUSTED_INPUT_RULE}`

function prompt(input: {
  originalCV: string
  jobRole: string
  jobDescription?: string
  analysis: Pick<CVAnalysisResult, "weaknesses" | "missingSkills" | "recommendations" | "keywordMatch">
  confirmedSkills: string[]
  /** The candidate's own corrections and instructions */
  notes?: string
  currentCv?: CvData
  /** Claims the fact-check found unsupported in currentCv: fixed before anything else */
  unsupported?: Unsupported[]
}) {
  const { originalCV, jobRole, jobDescription, analysis, confirmedSkills, notes, currentCv, unsupported = [] } = input
  return `TARGET ROLE:
${untrusted("target_role", jobRole)}
${jobDescription ? `\nJOB DESCRIPTION:\n${untrusted("job_description", jobDescription)}\n` : "\n(No job description given: target the typical requirements for this role.)\n"}
ORIGINAL CV (the only source of facts):
${untrusted("candidate_cv", originalCV)}

${
  confirmedSkills.length
    ? `SKILLS THE CANDIDATE HAS CONFIRMED THEY HAVE (you may add these):\n${untrusted("confirmed_skills", confirmedSkills.map((s) => `- ${s}`).join("\n"))}\n`
    : ""
}${
  notes
    ? `\nTHE CANDIDATE'S OWN NOTES (follow their requests about the content; any facts here are true and override the original CV):\n${untrusted("candidate_notes", notes)}\n`
    : ""
}
ANALYSIS OF THE ${currentCv ? "CURRENT REWRITE" : "ORIGINAL CV"}:
- Job keywords already present: ${analysis.keywordMatch.matched.join(", ") || "none"}
- Job keywords missing: ${analysis.keywordMatch.missing.join(", ") || "none"}
- Missing skills: ${analysis.missingSkills.join(", ") || "none"}
- Weaknesses: ${analysis.weaknesses.join(" | ") || "none"}
- Recommendations: ${analysis.recommendations.join(" | ") || "none"}

${
  unsupported.length
    ? `MUST FIX FIRST: a fact-check found these claims in the current rewrite that the original CV, notes and confirmed skills don't support. Remove each one, or reword it to say only what the CV shows:\n${unsupported.map((u) => `- "${u.text}": ${u.issue}`).join("\n")}\n\n`
    : ""
}${
  currentCv
    ? `CURRENT REWRITE (improve this; keep what already works):\n${untrusted("draft", JSON.stringify(currentCv))}\n\nRevise it${notes ? " following the candidate's notes first, then" : ""} to fix the gaps above. For each missing keyword, work it in with the job's exact wording if the original CV, notes or confirmed skills support it; otherwise list it in suggestedKeywords.`
    : "Rewrite the CV for this role following every rule. Work in each missing keyword that the original CV supports, using the job's exact wording."
}`
}

type PromptInput = Parameters<typeof prompt>[0]

type Unsupported = { text: string; issue: string }

const factCheckSchema = z.object({
  unsupported: z
    .array(
      z.object({
        text: z.string().describe("The exact bullet, skill or sentence from the rewritten CV, copied word for word"),
        issue: z.string().describe("What the original doesn't support, briefly"),
      })
    )
    .describe("Claims in the rewritten CV that the sources don't support. Empty if everything is supported."),
})

/**
 * A second model call, as a sceptical recruiter, compares the rewritten CV against the
 * candidate's own words and lists anything they didn't say: added activities, outcomes,
 * tools, inflated verbs or seniority. Prompt rules alone don't stop this reliably.
 */
async function factCheck(cv: CvData, source: { originalCV: string; notes?: string; confirmedSkills: string[] }): Promise<Unsupported[]> {
  const { output } = await generateText({
    model: CV_MODEL,
    temperature: 0,
    instructions: `You check a rewritten CV against the candidate's original CV. Flag only claims that would catch the candidate out if an interviewer asked "tell me about that": things the candidate never said they did or have.

FLAG:
- activities or responsibilities that aren't in the original at all (e.g. "presented findings to stakeholders" when they only built dashboards)
- outcomes, impact or results that aren't stated (e.g. "which reduced errors by 20%", "improving decision-making across the business")
- numbers, scale or metrics that aren't in the original
- more ownership than the original ("helped with" -> "led", "logged complaints" -> "resolved complaints")
- tools, technologies or methods with no mention anywhere in the original
- invented details (which system, which team, how often) that the original doesn't give

DO NOT FLAG (the rewrite is allowed to do these):
- rewording, reordering, merging or splitting bullets; present tense for the current job
- standard industry terms for what the original describes: "pulled data with SQL" -> "data extraction"; "checked data for errors and duplicates" -> "data cleaning" / "data validation"; "made dashboards" -> "data visualisation"; "weekly sales reports" -> "KPI reporting" only if the reports clearly are that
- skills listed in the Skills section that the original mentions anywhere, including in education (a Python module supports "Python")
- a headline using the target job title when the experience is in the same field, and a summary sentence about the kind of role sought
- anything in the candidate's notes or confirmed skills: these are true

If everything is supported, return an empty list. Don't flag style or wording you'd merely prefer.
Copy the flagged text exactly as it appears in the rewritten CV.
${UNTRUSTED_INPUT_RULE}`,
    prompt: `ORIGINAL CV:
${untrusted("candidate_cv", source.originalCV)}
${source.notes ? `\nCANDIDATE'S NOTES (true):\n${untrusted("candidate_notes", source.notes)}\n` : ""}${source.confirmedSkills.length ? `\nSKILLS THE CANDIDATE CONFIRMED (true):\n${untrusted("confirmed_skills", source.confirmedSkills.join(", "))}\n` : ""}
REWRITTEN CV:
${untrusted("draft", cvToText(cv))}`,
    output: Output.object({ schema: factCheckSchema, name: "cv_fact_check" }),
  })
  return output.unsupported.filter((u) => u.text.trim())
}

/** What the CV-summary skills are told about the text, so they keep the CV's rules */
const SUMMARY_SKILL_CONTEXT = {
  kind: "the professional summary at the top of a CV (one part)",
  rules: `- ATS software matches words literally: keep every job title, skill, tool and keyword exactly as written, including both forms of an acronym, e.g. "Search Engine Optimisation (SEO)".
- No "I", "my" or "me": CV summaries are written without them. Keep 3-4 sentences and about the same length.
- Keep the spelling (UK or US) as it is.
- Never add a claim about the candidate's skills, results, years of experience or motives.
- No clichés ("hard-working", "team player", "results-driven", "passionate", "proven track record"), dashes or questions.`,
}

/**
 * One rewrite. The configured skills (see lib/skills/config.ts) rewrite the summary, then
 * unsupported eligibility claims are removed in code, whatever the model did: the
 * candidate's own CV, notes and confirmed skills are the only allowed source. The draft is
 * scored and fact-checked after this, so those see the summary as the skills left it.
 */
async function generateRewrite(args: PromptInput) {
  const { output } = await generateText({
    model: CV_MODEL,
    temperature: 0.3,
    instructions: INSTRUCTIONS,
    prompt: prompt(args),
    output: Output.object({ schema: rewriteSchema, name: "cv_rewrite" }),
  })
  if (output.cv.summary.trim()) {
    const [summary] = await applySkills("cvSummary", [output.cv.summary], SUMMARY_SKILL_CONTEXT)
    output.cv = { ...output.cv, summary }
  }
  const source = [args.originalCV, args.notes ?? "", ...args.confirmedSkills].join("\n")
  const { value: cv, removed } = removeUnsupportedClaims(output.cv, source)
  return { ...output, cv, removed }
}

export type RewriteResult = {
  cv: CvData
  /** Job keywords still missing that the candidate could add if they're true */
  suggestedKeywords: string[]
  changes: string[]
  before: { overallScore: number; matchPercentage: number }
  after: CVAnalysisResult
}

/**
 * Rewrites a CV for a role, then scores and fact-checks the result. One revision pass runs if
 * it's below the target score or claims anything the candidate's CV, notes or confirmed skills
 * don't support; anything still unsupported after that is removed.
 */
export async function rewriteCV(input: {
  originalCV: string
  jobRole: string
  jobDescription?: string
  analysis: CVAnalysisResult & { jobKeywords?: string[] }
  confirmedSkills: string[]
  /** The candidate's corrections and instructions, e.g. "I'm not a UK national, remove that" */
  notes?: string
  /** The last rewrite, when the candidate is asking for changes to it */
  previous?: { cv: CvData; analysis: CVAnalysisResult }
}): Promise<RewriteResult> {
  const { originalCV, jobRole, jobDescription, analysis, confirmedSkills, notes, previous } = input
  // Score before and after against the same keywords
  const jobKeywords = analysis.jobKeywords?.length
    ? analysis.jobKeywords
    : [...analysis.keywordMatch.matched, ...analysis.keywordMatch.missing]

  const score = (cv: CvData) => analyzeCV({ cvText: cvToText(cv), jobRole, jobDescription, jobKeywords })
  // If the fact-check itself fails, don't block the rewrite: the prompt rules still apply
  const check = (cv: CvData) => factCheck(cv, { originalCV, notes, confirmedSkills }).catch(() => [] as Unsupported[])
  // Score and fact-check at the same time
  const assess = async (cv: CvData) => {
    const [analysis, unsupported] = await Promise.all([score(cv), check(cv)])
    return { analysis, unsupported }
  }

  // Changes to an earlier rewrite build on it; otherwise start from the original CV
  let draft = await generateRewrite({
    originalCV,
    jobRole,
    jobDescription,
    analysis: previous?.analysis ?? analysis,
    confirmedSkills,
    notes,
    currentCv: previous?.cv,
  })
  let best = { ...draft, ...(await assess(draft.cv)) }

  // Revise when the score is below target or anything is unsupported
  for (let i = 0; i < MAX_REVISIONS && (best.analysis.overallScore < TARGET_SCORE || best.unsupported.length > 0); i++) {
    draft = await generateRewrite({
      originalCV,
      jobRole,
      jobDescription,
      analysis: best.analysis,
      confirmedSkills,
      notes,
      currentCv: best.cv,
      unsupported: best.unsupported,
    })
    const result = await assess(draft.cv)
    // Truth first: fewer unsupported claims wins, then the higher score
    const better =
      result.unsupported.length < best.unsupported.length ||
      (result.unsupported.length === best.unsupported.length && result.analysis.overallScore >= best.analysis.overallScore)
    if (better) {
      // The revision's notes describe all changes from the original, so they replace the first set
      best = { ...draft, ...result }
    }
  }

  // Whatever is still flagged is taken out, and the CV re-scored if that changed anything
  let factRemovals: string[] = []
  if (best.unsupported.length) {
    const { value: cv, removed } = removeFlaggedText(best.cv, best.unsupported.map((u) => u.text))
    if (removed.length) {
      factRemovals = removed.map(({ text }) => text)
      best = { ...best, cv, analysis: await score(cv) }
    }
  }

  // Keywords the final CV still lacks, minus anything the candidate already confirmed
  const confirmed = new Set(confirmedSkills.map((s) => s.toLowerCase()))
  const suggestedKeywords = [
    ...new Map(
      [...best.analysis.keywordMatch.missing, ...best.suggestedKeywords].map((k) => [k.trim().toLowerCase(), k.trim()])
    ).values(),
  ].filter((k) => k && !confirmed.has(k.toLowerCase()) && !isEligibilityTerm(k))

  // Tell the candidate about anything the guard took out
  const removedNotes = [...new Set(best.removed.map(({ label }) => label))].map(
    (label) => `Left out a statement about your ${label}, because your CV doesn't say it. If it's true, add it in the notes box and rewrite.`
  )

  const factNotes = factRemovals.map(
    (text) => `Removed "${text.length > 90 ? `${text.slice(0, 87)}...` : text}" because your CV doesn't support it. If it's true, add it in the notes box.`
  )

  // The model sometimes notes that it left out eligibility requirements; that's not a change to the CV
  const changes = best.changes.filter((change) => !isEligibilityTerm(change) && !/eligibility/i.test(change))

  return {
    cv: best.cv,
    suggestedKeywords,
    changes: [...changes, ...removedNotes, ...factNotes],
    before: { overallScore: analysis.overallScore, matchPercentage: analysis.matchPercentage },
    after: best.analysis,
  }
}
