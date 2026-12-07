import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TabStopType,
  TextRun,
  type ParagraphChild,
} from "docx"
import { contactParts, dateRange, linkTarget, SECTION_TITLES, sectionOrder, type CvSection } from "./format"
import type { CoverLetter } from "./letter"
import type { CvData, CvTemplate } from "./schema"

/*
 * Word (.docx) CV, same content and section order as the PDF.
 *
 * ATS-friendly: real Word heading styles for sections, real bullet lists, a single column,
 * right-aligned dates via a tab stop (not a table), and nothing in the page header/footer.
 */

type Theme = { font: string; size: number; nameSize: number; accent: string; margin: number; gap: number; centredHeader: boolean }

// Sizes are in half-points (21 = 10.5pt); margins in twentieths of a point (1440 = 1 inch)
const THEMES: Record<CvTemplate, Theme> = {
  classic: { font: "Times New Roman", size: 22, nameSize: 42, accent: "111111", margin: 1000, gap: 200, centredHeader: true },
  modern: { font: "Calibri", size: 21, nameSize: 44, accent: "1F3A5F", margin: 960, gap: 220, centredHeader: false },
  compact: { font: "Arial", size: 18, nameSize: 34, accent: "111111", margin: 720, gap: 140, centredHeader: false },
}

const A4 = { width: 11906, height: 16838 }

export async function renderCvDocx(cv: CvData, template: CvTemplate, jobRole: string, keywords?: string[]) {
  const t = THEMES[template]
  const sideMargin = t.margin + 80
  const contentWidth = A4.width - 2 * sideMargin
  const muted = "4B5563"

  const bullet = (text: string) => new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: [new TextRun(text)] })

  /** "Title<tab>Dates" with the dates pushed to the right margin */
  const titleLine = (title: string, right: string) =>
    new Paragraph({
      keepNext: true,
      tabStops: [{ type: TabStopType.RIGHT, position: contentWidth }],
      children: [new TextRun({ text: title, bold: true }), ...(right ? [new TextRun({ text: `\t${right}`, color: muted })] : [])],
    })

  const subLine = (text: string) =>
    new Paragraph({ keepNext: true, children: [new TextRun({ text, italics: true, color: muted })] })

  const spacer = () => new Paragraph({ spacing: { after: Math.round(t.gap / 2) }, children: [] })

  function body(section: CvSection): Paragraph[] {
    switch (section) {
      case "summary":
        return [new Paragraph({ children: [new TextRun(cv.summary)] })]
      case "skills":
        return cv.skills.map(
          (group) =>
            new Paragraph({
              spacing: { after: 40 },
              children: [new TextRun({ text: `${group.category}: `, bold: true }), new TextRun(group.items.join(", "))],
            })
        )
      case "experience":
        return cv.experience.flatMap((job, i) => [
          ...(i > 0 ? [spacer()] : []),
          titleLine(job.title, dateRange(job.start, job.end)),
          subLine([job.company, job.location].filter(Boolean).join(", ")),
          ...job.bullets.map(bullet),
        ])
      case "projects":
        return cv.projects.flatMap((project, i) => [
          ...(i > 0 ? [spacer()] : []),
          titleLine(project.name, project.link),
          ...project.bullets.map(bullet),
        ])
      case "education":
        return cv.education.flatMap((school, i) => [
          ...(i > 0 ? [spacer()] : []),
          titleLine(school.qualification, dateRange(school.start, school.end)),
          subLine([school.institution, school.location].filter(Boolean).join(", ")),
          ...school.details.map(bullet),
        ])
      case "certifications":
        return cv.certifications.map(bullet)
      default:
        return []
    }
  }

  const heading = (text: string) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)] })

  const contactRuns: ParagraphChild[] = contactParts(cv).flatMap((part, i) => {
    const isEmail = part === cv.contact.email
    const isLink = cv.contact.links.some((link) => link.url === part)
    const sep = i > 0 ? [new TextRun({ text: "  |  ", color: muted })] : []
    // Only safe targets (https, mailto) become links; anything else stays plain text
    const target = isEmail ? linkTarget(part, "email") : isLink ? linkTarget(part, "url") : null
    const content = target
      ? new ExternalHyperlink({ link: target, children: [new TextRun({ text: part, color: muted })] })
      : new TextRun({ text: part, color: muted })
    return [...sep, content]
  })

  const children: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(cv.name)] }),
    ...(cv.headline
      ? [new Paragraph({ alignment: t.centredHeader ? AlignmentType.CENTER : AlignmentType.LEFT, children: [new TextRun({ text: cv.headline, color: muted, size: t.size + 3 })] })]
      : []),
    ...(contactRuns.length
      ? [new Paragraph({ alignment: t.centredHeader ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { before: 80 }, children: contactRuns })]
      : []),
  ]

  for (const section of sectionOrder(cv)) {
    if (section === "additional") {
      for (const group of cv.additional) {
        if (!group.items.length) continue
        children.push(heading(group.heading), ...group.items.map(bullet))
      }
    } else {
      children.push(heading(SECTION_TITLES[section]), ...body(section))
    }
  }

  const doc = new Document({
    creator: cv.name,
    title: `${cv.name} - ${jobRole} CV`,
    subject: `CV for ${jobRole}`,
    keywords: (keywords ?? []).join(", "),
    styles: {
      default: {
        document: {
          run: { font: t.font, size: t.size, color: "111111" },
          paragraph: { spacing: { after: 0, line: 264 } },
        },
      },
      paragraphStyles: [
        {
          id: "Title",
          name: "Title",
          basedOn: "Normal",
          next: "Normal",
          run: { font: t.font, size: t.nameSize, bold: true, color: t.centredHeader ? "111111" : t.accent },
          paragraph: { alignment: t.centredHeader ? AlignmentType.CENTER : AlignmentType.LEFT, spacing: { after: 40 } },
        },
        {
          id: "Heading1",
          name: "Heading 1",
          basedOn: "Normal",
          next: "Normal",
          quickFormat: true,
          run: { font: t.font, size: t.size + 1, bold: true, allCaps: true, characterSpacing: 16, color: t.accent },
          paragraph: {
            keepNext: true,
            spacing: { before: t.gap + 40, after: 80 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: t.accent, space: 2 } },
          },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "•",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 300, hanging: 220 }, spacing: { before: 30 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: { size: A4, margin: { top: t.margin, bottom: t.margin, left: sideMargin, right: sideMargin } },
        },
        children,
      },
    ],
  })

  return Packer.toBuffer(doc)
}

/**
 * Cover letter as a Word file, in the same template as the CV: name and contact line,
 * date, recipient, greeting, body paragraphs and sign-off. Easy to edit before sending.
 */
export async function renderLetterDocx(letter: CoverLetter, template: CvTemplate, jobRole: string, date: string) {
  const t = THEMES[template]
  const sideMargin = t.margin + 200
  const muted = "4B5563"
  const bodySize = Math.max(t.size + 1, 21)
  const align = t.centredHeader ? AlignmentType.CENTER : AlignmentType.LEFT
  const para = (text: string, after = 200, bold = false) =>
    new Paragraph({ spacing: { after }, children: [new TextRun({ text, bold })] })

  const { email, phone, location, links } = letter.sender
  const contactRuns: ParagraphChild[] = [email, phone, location, ...links]
    .filter((part) => part.trim())
    .flatMap((part, i) => {
      const sep = i > 0 ? [new TextRun({ text: "  |  ", color: muted })] : []
      const target = part === email ? linkTarget(part, "email") : links.includes(part) ? linkTarget(part, "url") : null
      const run = new TextRun({ text: part, color: muted, size: bodySize - 2 })
      return [...sep, target ? new ExternalHyperlink({ link: target, children: [run] }) : run]
    })

  const recipient = [letter.recipient.name, letter.recipient.company].filter((part) => part.trim())

  const children: Paragraph[] = [
    new Paragraph({
      alignment: align,
      spacing: { after: 40 },
      children: [new TextRun({ text: letter.sender.name, bold: true, size: t.nameSize - 6, color: t.centredHeader ? "111111" : t.accent })],
    }),
    new Paragraph({
      alignment: align,
      spacing: { after: 440 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: t.accent, space: 8 } },
      children: contactRuns,
    }),
    para(date, 280),
    ...recipient.map((line, i) => para(line, i === recipient.length - 1 ? 280 : 0)),
    para(letter.greeting),
    ...letter.paragraphs.map((p) => para(p)),
    new Paragraph({ keepNext: true, spacing: { before: 80, after: 560 }, children: [new TextRun(letter.signOff)] }),
    para(letter.sender.name, 0, true),
  ]

  const doc = new Document({
    creator: letter.sender.name,
    title: `${letter.sender.name} - ${jobRole} Cover Letter`,
    subject: `Cover letter for ${jobRole}`,
    styles: {
      default: {
        document: {
          run: { font: t.font, size: bodySize, color: "111111" },
          paragraph: { spacing: { after: 0, line: 288 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: { size: A4, margin: { top: t.margin + 200, bottom: t.margin + 200, left: sideMargin, right: sideMargin } },
        },
        children,
      },
    ],
  })

  return Packer.toBuffer(doc)
}
