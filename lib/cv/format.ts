import type { CvData } from "./schema"

/** Section keys in the order they appear on every template */
export type CvSection = "summary" | "skills" | "experience" | "projects" | "education" | "certifications" | "additional"

/** Standard section headings: ATS systems look for these exact names */
export const SECTION_TITLES: Record<Exclude<CvSection, "additional">, string> = {
  summary: "Professional Summary",
  skills: "Skills",
  experience: "Professional Experience",
  projects: "Projects",
  education: "Education",
  certifications: "Certifications",
}

/**
 * Which sections to show, in order. Empty sections are left out.
 * Without work experience (e.g. graduates), Education moves up to follow Skills.
 */
export function sectionOrder(cv: CvData): CvSection[] {
  const hasExperience = cv.experience.length > 0
  const order: CvSection[] = hasExperience
    ? ["summary", "skills", "experience", "projects", "education", "certifications", "additional"]
    : ["summary", "skills", "education", "projects", "certifications", "additional"]

  return order.filter((section) => {
    switch (section) {
      case "summary":
        return cv.summary.trim() !== ""
      case "additional":
        return cv.additional.some((group) => group.items.length > 0)
      default:
        return cv[section].length > 0
    }
  })
}

/** "Jan 2022 – Present", or whichever part exists */
export function dateRange(start: string, end: string) {
  return [start, end].filter((part) => part.trim()).join(" – ")
}

/** Contact details as one line of parts: email, phone, location, links */
export function contactParts(cv: CvData) {
  const { email, phone, location, links } = cv.contact
  return [email, phone, location, ...links.map((link) => link.url)].filter((part) => part.trim())
}

/**
 * The CV as plain text, in the same order as the templates.
 * Used to score the rewritten CV the same way an uploaded CV is scored.
 */
export function cvToText(cv: CvData): string {
  const lines: string[] = [cv.name, cv.headline, contactParts(cv).join(" | "), ""]

  for (const section of sectionOrder(cv)) {
    if (section !== "additional") lines.push(SECTION_TITLES[section].toUpperCase())
    switch (section) {
      case "summary":
        lines.push(cv.summary)
        break
      case "skills":
        for (const group of cv.skills) lines.push(`${group.category}: ${group.items.join(", ")}`)
        break
      case "experience":
        for (const job of cv.experience) {
          lines.push(`${job.title} | ${job.company}${job.location ? ` | ${job.location}` : ""} | ${dateRange(job.start, job.end)}`)
          for (const bullet of job.bullets) lines.push(`• ${bullet}`)
        }
        break
      case "projects":
        for (const project of cv.projects) {
          lines.push(project.link ? `${project.name} | ${project.link}` : project.name)
          for (const bullet of project.bullets) lines.push(`• ${bullet}`)
        }
        break
      case "education":
        for (const school of cv.education) {
          lines.push(`${school.qualification} | ${school.institution} | ${dateRange(school.start, school.end)}`)
          for (const detail of school.details) lines.push(`• ${detail}`)
        }
        break
      case "certifications":
        for (const cert of cv.certifications) lines.push(`• ${cert}`)
        break
      case "additional":
        for (const group of cv.additional) {
          if (!group.items.length) continue
          lines.push(group.heading.toUpperCase())
          for (const item of group.items) lines.push(`• ${item}`)
        }
        break
    }
    lines.push("")
  }
  return lines.join("\n").trim()
}

/** Letters that don't split into a base letter plus accent, so normalize() can't simplify them */
const SPECIAL_LETTERS: Record<string, string> = {
  Ł: "L", ł: "l", Đ: "D", đ: "d", Ø: "O", ø: "o", Ħ: "H", ħ: "h", ı: "i", ß: "ss",
  Æ: "AE", æ: "ae", Œ: "OE", œ: "oe", Þ: "Th", þ: "th", Ð: "D", ð: "d",
}

/** Turns letters into their closest plain form: "José Łukasz" -> "Jose Lukasz" */
export function simplifyLetters(value: string) {
  return value
    .replace(/[ŁłĐđØøĦħıßÆæŒœÞþÐð]/g, (char) => SPECIAL_LETTERS[char] ?? char)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
}

/**
 * Words for a file name. The first letter of each word is capitalised and the rest left
 * alone, so "SQL" and "iOS" survive; "Node.js" becomes "Node-js".
 */
function titleWords(value: string) {
  return simplifyLetters(value)
    .split(/[\s/,&|()]+/)
    .map((word) => word.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, ""))
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
}

/** The kinds of document we export */
export type DocumentKind = "cv" | "letter"

const KIND_SUFFIX: Record<DocumentKind, string> = { cv: "CV", letter: "Cover-Letter" }

/**
 * File name in the form First-Last-Job-Role-CV.pdf, e.g. "Jane-Doe-Data-Analyst-CV.pdf",
 * or First-Last-Job-Role-Cover-Letter.pdf for a cover letter.
 * A trailing "CV", "Resume" or "Cover Letter" in the role isn't repeated.
 */
export function documentFileName(kind: DocumentKind, name: string, jobRole: string, extension: "pdf" | "docx") {
  const nameWords = titleWords(name).slice(0, 4)
  const roleWords = titleWords(jobRole)
  while (roleWords.length && /^(cv|resume|curriculum|vitae|cover|letter)$/i.test(roleWords[roleWords.length - 1])) roleWords.pop()

  const base = [...nameWords, ...roleWords.slice(0, 6), KIND_SUFFIX[kind]].join("-")
  return `${base}.${extension}`
}

/** First-Last-Job-Role-CV.pdf */
export function cvFileName(name: string, jobRole: string, extension: "pdf" | "docx") {
  return documentFileName("cv", name, jobRole, extension)
}

const EMAIL = /^[^\s@<>()[\]\,;:"']+@[^\s@<>()[\]\,;:"']+\.[a-z]{2,}$/i

/**
 * The link target for a URL or email address written in a CV, or null if it shouldn't be a
 * link. Only web pages (http/https) and email (mailto) are allowed: a CV could contain
 * "javascript:..." or "file:..." text, and PDF and Word files would otherwise turn it into a
 * clickable link. Bare addresses like "linkedin.com/in/jane" get https:// added.
 */
export function linkTarget(value: string, kind: "url" | "email"): string | null {
  const text = value.trim()
  if (kind === "email") return EMAIL.test(text) ? `mailto:${text}` : null

  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text)
  if (hasScheme && !/^https?:\/\//i.test(text)) return null
  try {
    const url = new URL(hasScheme ? text : `https://${text}`)
    // A real host name, not "localhost" or a bare word
    return url.hostname.includes(".") ? url.href : null
  } catch {
    return null
  }
}
