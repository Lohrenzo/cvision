import { Document, Font, Link, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer"
import { contactParts, dateRange, linkTarget, SECTION_TITLES, sectionOrder, simplifyLetters, type CvSection } from "./format"
import type { CoverLetter } from "./letter"
import type { CvData, CvTemplate } from "./schema"

/*
 * PDF CV templates (react-pdf, rendered on our server; nothing is sent to a third party).
 *
 * ATS-friendly by design: one column, standard headings, real selectable text in reading
 * order, contact details in the body (not a page header), no tables, images or icons.
 * Uses the PDF standard fonts (Helvetica, Times), which every PDF reader and ATS supports.
 */

// Never split words with hyphens: "Java-\nScript" can break ATS keyword matching
Font.registerHyphenationCallback((word) => [word])

type Theme = {
  regular: string
  bold: string
  italic: string
  size: number
  nameSize: number
  accent: string
  muted: string
  rule: string
  pagePadding: number
  sectionGap: number
  itemGap: number
  centredHeader: boolean
}

const THEMES: Record<CvTemplate, Theme> = {
  classic: {
    regular: "Times-Roman",
    bold: "Times-Bold",
    italic: "Times-Italic",
    size: 10.5,
    nameSize: 21,
    accent: "#111111",
    muted: "#444444",
    rule: "#111111",
    pagePadding: 46,
    sectionGap: 11,
    itemGap: 7,
    centredHeader: true,
  },
  modern: {
    regular: "Helvetica",
    bold: "Helvetica-Bold",
    italic: "Helvetica-Oblique",
    size: 9.8,
    nameSize: 22,
    accent: "#1f3a5f",
    muted: "#4b5563",
    rule: "#1f3a5f",
    pagePadding: 44,
    sectionGap: 12,
    itemGap: 7,
    centredHeader: false,
  },
  compact: {
    regular: "Helvetica",
    bold: "Helvetica-Bold",
    italic: "Helvetica-Oblique",
    size: 9,
    nameSize: 17,
    accent: "#111111",
    muted: "#4b5563",
    rule: "#9ca3af",
    pagePadding: 34,
    sectionGap: 8,
    itemGap: 5,
    centredHeader: false,
  },
}

/**
 * The standard PDF fonts only cover Western European characters (Windows-1252).
 * Letters outside it are simplified ("ł" -> "l", "ő" -> "o"); anything else becomes "?".
 */
const WIN_ANSI_EXTRAS = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ")
function pdfText(value: string) {
  let out = ""
  for (const char of value) {
    const code = char.codePointAt(0)!
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRAS.has(char)) {
      out += char
    } else if (char === "\n" || char === "\t") {
      out += " "
    } else {
      const base = simplifyLetters(char)
      out += /^[\x20-\x7e]+$/.test(base) ? base : "?"
    }
  }
  return out
}


function makeStyles(t: Theme) {
  return StyleSheet.create({
    page: {
      paddingVertical: t.pagePadding,
      paddingHorizontal: t.pagePadding + 4,
      fontFamily: t.regular,
      fontSize: t.size,
      lineHeight: 1.35,
      color: "#111111",
    },
    header: { marginBottom: t.sectionGap, textAlign: t.centredHeader ? "center" : "left" },
    name: { fontFamily: t.bold, fontSize: t.nameSize, lineHeight: 1.15, color: t.centredHeader ? "#111111" : t.accent },
    headline: { fontSize: t.size + 1.5, marginTop: 3, color: t.muted },
    contact: { marginTop: 5, color: t.muted, fontSize: t.size - 0.5 },
    link: { color: t.muted, textDecoration: "none" },
    section: { marginBottom: t.sectionGap },
    heading: {
      fontFamily: t.bold,
      fontSize: t.size + 0.5,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      color: t.accent,
      borderBottomWidth: 0.75,
      borderBottomColor: t.rule,
      paddingBottom: 2,
      marginBottom: 5,
    },
    item: { marginBottom: t.itemGap },
    row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
    itemTitle: { fontFamily: t.bold, flex: 1, paddingRight: 8 },
    date: { color: t.muted, textAlign: "right" },
    sub: { fontFamily: t.italic, color: t.muted },
    bullet: { flexDirection: "row", marginTop: 1.5 },
    bulletMark: { width: 10 },
    bulletText: { flex: 1 },
    bold: { fontFamily: t.bold },
  })
}

type Styles = ReturnType<typeof makeStyles>

function Bullets({ items, s }: { items: string[]; s: Styles }) {
  return (
    <>
      {items.map((item, i) => (
        <View key={i} style={s.bullet} wrap={false}>
          <Text style={s.bulletMark}>•</Text>
          <Text style={s.bulletText}>{pdfText(item)}</Text>
        </View>
      ))}
    </>
  )
}

function Section({ title, s, children }: { title: string; s: Styles; children: React.ReactNode }) {
  return (
    <View style={s.section}>
      {/* minPresenceAhead stops a heading being left alone at the bottom of a page */}
      <Text style={s.heading} minPresenceAhead={30}>
        {pdfText(title)}
      </Text>
      {children}
    </View>
  )
}

function SectionBody({ cv, section, s }: { cv: CvData; section: CvSection; s: Styles }) {
  switch (section) {
    case "summary":
      return <Text>{pdfText(cv.summary)}</Text>
    case "skills":
      return (
        <>
          {cv.skills.map((group, i) => (
            <Text key={i} style={{ marginBottom: 2 }}>
              <Text style={s.bold}>{pdfText(group.category)}: </Text>
              {pdfText(group.items.join(", "))}
            </Text>
          ))}
        </>
      )
    case "experience":
      return (
        <>
          {cv.experience.map((job, i) => (
            <View key={i} style={s.item}>
              <View style={s.row} minPresenceAhead={24}>
                <Text style={s.itemTitle}>{pdfText(job.title)}</Text>
                <Text style={s.date}>{pdfText(dateRange(job.start, job.end))}</Text>
              </View>
              <Text style={s.sub}>{pdfText([job.company, job.location].filter(Boolean).join(", "))}</Text>
              <Bullets items={job.bullets} s={s} />
            </View>
          ))}
        </>
      )
    case "projects":
      return (
        <>
          {cv.projects.map((project, i) => (
            <View key={i} style={s.item}>
              <View style={s.row} minPresenceAhead={20}>
                <Text style={s.itemTitle}>{pdfText(project.name)}</Text>
                {project.link && linkTarget(project.link, "url") ? (
                  <Link src={linkTarget(project.link, "url")!} style={[s.date, s.link]}>
                    {pdfText(project.link)}
                  </Link>
                ) : project.link ? (
                  <Text style={s.date}>{pdfText(project.link)}</Text>
                ) : null}
              </View>
              <Bullets items={project.bullets} s={s} />
            </View>
          ))}
        </>
      )
    case "education":
      return (
        <>
          {cv.education.map((school, i) => (
            <View key={i} style={s.item} wrap={false}>
              <View style={s.row}>
                <Text style={s.itemTitle}>{pdfText(school.qualification)}</Text>
                <Text style={s.date}>{pdfText(dateRange(school.start, school.end))}</Text>
              </View>
              <Text style={s.sub}>{pdfText([school.institution, school.location].filter(Boolean).join(", "))}</Text>
              <Bullets items={school.details} s={s} />
            </View>
          ))}
        </>
      )
    case "certifications":
      return <Bullets items={cv.certifications} s={s} />
    default:
      return null
  }
}

export function CvDocument({ cv, template, jobRole, keywords }: { cv: CvData; template: CvTemplate; jobRole: string; keywords?: string[] }) {
  const t = THEMES[template]
  const s = makeStyles(t)
  const contact = contactParts(cv)

  return (
    <Document
      title={pdfText(`${cv.name} - ${jobRole} CV`)}
      author={pdfText(cv.name)}
      subject={pdfText(`CV for ${jobRole}`)}
      keywords={pdfText((keywords ?? []).join(", "))}
      creator="CVision"
      producer="CVision"
      language="en-GB"
    >
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <Text style={s.name}>{pdfText(cv.name)}</Text>
          {cv.headline ? <Text style={s.headline}>{pdfText(cv.headline)}</Text> : null}
          {contact.length ? (
            <Text style={s.contact}>
              {contact.map((part, i) => {
                const isEmail = part === cv.contact.email
                const isLink = cv.contact.links.some((link) => link.url === part)
                const target = isEmail ? linkTarget(part, "email") : isLink ? linkTarget(part, "url") : null
                return (
                  <Text key={i}>
                    {i > 0 ? "  |  " : ""}
                    {target ? (
                      <Link src={target} style={s.link}>
                        {pdfText(part)}
                      </Link>
                    ) : (
                      pdfText(part)
                    )}
                  </Text>
                )
              })}
            </Text>
          ) : null}
        </View>

        {sectionOrder(cv).map((section) =>
          section === "additional" ? (
            cv.additional
              .filter((group) => group.items.length)
              .map((group, i) => (
                <Section key={`additional-${i}`} title={group.heading} s={s}>
                  <Bullets items={group.items} s={s} />
                </Section>
              ))
          ) : (
            <Section key={section} title={SECTION_TITLES[section]} s={s}>
              <SectionBody cv={cv} section={section} s={s} />
            </Section>
          )
        )}
      </Page>
    </Document>
  )
}

/** The letter's sender details as one line: email, phone, location, links */
function letterContact(letter: CoverLetter) {
  const { email, phone, location, links } = letter.sender
  return [email, phone, location, ...links].filter((part) => part.trim())
}

/**
 * Cover letter in the same template as the CV, so the two look like a set:
 * same name block and contact line, then date, recipient, greeting, body and sign-off.
 */
export function CoverLetterDocument({ letter, template, jobRole, date }: { letter: CoverLetter; template: CvTemplate; jobRole: string; date: string }) {
  const t = THEMES[template]
  const s = makeStyles(t)
  const contact = letterContact(letter)
  const bodySize = Math.max(t.size + 0.7, 10.5)
  const recipient = [letter.recipient.name, letter.recipient.company].filter((part) => part.trim())

  return (
    <Document
      title={pdfText(`${letter.sender.name} - ${jobRole} Cover Letter`)}
      author={pdfText(letter.sender.name)}
      subject={pdfText(`Cover letter for ${jobRole}`)}
      creator="CVision"
      producer="CVision"
      language="en-GB"
    >
      <Page size="A4" style={[s.page, { fontSize: bodySize, lineHeight: 1.5, paddingVertical: t.pagePadding + 8 }]}>
        <View style={[s.header, { borderBottomWidth: 0.75, borderBottomColor: t.rule, paddingBottom: 10, marginBottom: 22 }]}>
          <Text style={s.name}>{pdfText(letter.sender.name)}</Text>
          {contact.length ? (
            <Text style={s.contact}>
              {contact.map((part, i) => {
                const isEmail = part === letter.sender.email
                const isLink = letter.sender.links.includes(part)
                const target = isEmail ? linkTarget(part, "email") : isLink ? linkTarget(part, "url") : null
                return (
                  <Text key={i}>
                    {i > 0 ? "  |  " : ""}
                    {target ? (
                      <Link src={target} style={s.link}>
                        {pdfText(part)}
                      </Link>
                    ) : (
                      pdfText(part)
                    )}
                  </Text>
                )
              })}
            </Text>
          ) : null}
        </View>

        <Text style={{ marginBottom: 14 }}>{pdfText(date)}</Text>
        {recipient.length ? (
          <View style={{ marginBottom: 14 }}>
            {recipient.map((line, i) => (
              <Text key={i}>{pdfText(line)}</Text>
            ))}
          </View>
        ) : null}

        <Text style={{ marginBottom: 10 }}>{pdfText(letter.greeting)}</Text>
        {letter.paragraphs.map((paragraph, i) => (
          <Text key={i} style={{ marginBottom: 10 }} orphans={2} widows={2}>
            {pdfText(paragraph)}
          </Text>
        ))}

        <View wrap={false} style={{ marginTop: 6 }}>
          <Text>{pdfText(letter.signOff)}</Text>
          <Text style={[s.bold, { marginTop: 22 }]}>{pdfText(letter.sender.name)}</Text>
        </View>
      </Page>
    </Document>
  )
}

/** Renders the cover letter to a PDF file */
export async function renderLetterPdf(letter: CoverLetter, template: CvTemplate, jobRole: string, date: string) {
  return renderToBuffer(<CoverLetterDocument letter={letter} template={template} jobRole={jobRole} date={date} />)
}

/** Renders the CV to a PDF file */
export async function renderCvPdf(cv: CvData, template: CvTemplate, jobRole: string, keywords?: string[]) {
  return renderToBuffer(<CvDocument cv={cv} template={template} jobRole={jobRole} keywords={keywords} />)
}
