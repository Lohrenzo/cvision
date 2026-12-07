"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react/ssr";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cvFileName } from "@/lib/cv/format";
import type { CvTemplate } from "@/lib/cv/schema";
import type { RewriteResult } from "@/lib/cv/rewrite";
import { DocumentViewer, fetchDocument, type FileFormat } from "./document-viewer";
import { TemplatePicker } from "./template-picker";
import { VoiceNoteButton } from "./voice-note-button";
import { fieldClass } from "@/components/auth/form-parts";

type Props = {
  result: RewriteResult;
  jobRole: string;
  isRewriting: boolean;
  /** Update the rewrite with keywords the user has confirmed and/or their own notes */
  onRewriteWith: (confirmed: string[], notes: string) => void;
  /** Shared with the cover letter */
  template: CvTemplate;
  onTemplateChange: (template: CvTemplate) => void;
};

const scoreColour = (score: number) =>
  score >= 80 ? "text-green-400" : score >= 60 ? "text-yellow-400" : "text-red-400";

/**
 * The rewritten CV: score change, what changed, template choice, PDF preview (with a
 * pop-out view), PDF and Word downloads, and keywords the user could add if they're true.
 */
export function RewrittenCV({ result, jobRole, isRewriting, onRewriteWith, template, onTemplateChange }: Props) {
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const ids = useId();

  // A new rewrite clears the keyword ticks and the notes (they've been applied)
  useEffect(() => {
    setConfirmed([]);
    setNotes("");
  }, [result]);

  const addDictation = (text: string) => setNotes((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
  const canUpdate = confirmed.length > 0 || notes.trim() !== "";

  const load = useCallback(
    (format: FileFormat, signal?: AbortSignal) =>
      fetchDocument(
        { document: "cv", cv: result.cv, template, jobRole, keywords: result.after.keywordMatch.matched },
        format,
        signal,
      ),
    [result, template, jobRole],
  );
  const fileName = useCallback((format: FileFormat) => cvFileName(result.cv.name, jobRole, format), [result, jobRole]);

  const toggle = (keyword: string) =>
    setConfirmed((prev) => (prev.includes(keyword) ? prev.filter((k) => k !== keyword) : [...prev, keyword]));

  const { before, after } = result;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-foreground">Your rewritten CV</CardTitle>
        <CardDescription className="text-muted-foreground">
          Check every detail before you send it. The rewrite only uses facts from your original CV.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-8">
        {/* Score change */}
        <dl className="grid gap-3 sm:grid-cols-2">
          {[
            { label: "Overall match", from: before.overallScore, to: after.overallScore },
            { label: "Job relevance", from: before.matchPercentage, to: after.matchPercentage },
          ].map(({ label, from, to }) => (
            <div key={label} className="rounded-lg border border-border bg-background p-4">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="mt-1 flex items-baseline gap-2 text-2xl font-semibold">
                <span className="text-muted-foreground">{from}%</span>
                <ArrowRightIcon className="size-4 self-center text-muted-foreground" aria-label="to" />
                <span className={scoreColour(to)}>{to}%</span>
              </dd>
            </div>
          ))}
        </dl>

        {/* What changed */}
        {result.changes.length > 0 && (
          <section aria-labelledby={`${ids}-changes`}>
            <h3 id={`${ids}-changes`} className="mb-2 font-semibold text-foreground">
              What changed
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-foreground/85 marker:text-muted-foreground">
              {result.changes.map((change, i) => (
                <li key={i}>{change}</li>
              ))}
            </ul>
          </section>
        )}

        <TemplatePicker value={template} onChange={onTemplateChange} />

        <DocumentViewer label="CV" fileName={fileName} load={load} />

        {/* Ask for changes: keywords to add if true, and the user's own corrections */}
        <section aria-labelledby={`${ids}-update`} className="space-y-5 rounded-lg border border-border bg-background p-4">
          <div>
            <h3 id={`${ids}-update`} className="font-semibold text-foreground">
              Something wrong or missing?
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Tell us what to change and we&apos;ll update this version. Anything you state as a fact here is treated as
              true, so we can use it.
            </p>
          </div>

          {result.suggestedKeywords.length > 0 && (
            <fieldset>
              <legend className="text-sm font-medium text-foreground">
                Keywords this job wants that your CV doesn&apos;t show
              </legend>
              <p className="mt-1 text-xs text-muted-foreground">
                Tick any you genuinely have. Only tick what you could talk about in an interview.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.suggestedKeywords.map((keyword) => (
                  <label
                    key={keyword}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1 text-sm text-foreground/85 has-checked:border-brand has-checked:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring"
                  >
                    <input
                      type="checkbox"
                      checked={confirmed.includes(keyword)}
                      onChange={() => toggle(keyword)}
                      className="accent-brand"
                    />
                    {keyword}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <div>
            <label htmlFor={`${ids}-notes`} className="text-sm font-medium text-foreground">
              Your notes
            </label>
            <p id={`${ids}-notes-hint`} className="mt-1 text-xs text-muted-foreground">
              For example: &ldquo;I&apos;m not a UK national, remove that&rdquo;, &ldquo;I led the migration project, not just
              helped&rdquo;, &ldquo;Add my AWS Cloud Practitioner certificate (2024)&rdquo;, &ldquo;Keep it to one page&rdquo;.
            </p>
            <textarea
              id={`${ids}-notes`}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={4}
              maxLength={2000}
              aria-describedby={`${ids}-notes-hint`}
              className={`${fieldClass} mt-2 h-auto py-2 leading-relaxed field-sizing-content min-h-24`}
            />
            <div className="mt-2">
              <VoiceNoteButton onText={addDictation} disabled={isRewriting} />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onRewriteWith(confirmed, notes.trim())}
            disabled={!canUpdate || isRewriting}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isRewriting ? "Updating your CV…" : canUpdate ? "Update my CV" : "Tick keywords or add notes to update"}
          </button>
        </section>
      </CardContent>
    </Card>
  );
}
