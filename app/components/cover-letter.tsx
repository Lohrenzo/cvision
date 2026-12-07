"use client";

import { useCallback, useId, useState } from "react";
import toast from "react-hot-toast";
import { PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fieldClass, labelClass } from "@/components/auth/form-parts";
import { documentFileName } from "@/lib/cv/format";
import type { CoverLetter as Letter } from "@/lib/cv/letter";
import type { CvData, CvTemplate } from "@/lib/cv/schema";
import { DocumentViewer, fetchDocument, type FileFormat } from "./document-viewer";
import { TemplatePicker } from "./template-picker";
import { VoiceNoteButton } from "./voice-note-button";

type Props = {
  originalCV: string;
  jobRole: string;
  jobDescription: string;
  /** The rewritten CV, if there is one, so the letter matches it */
  cv?: CvData;
  /** Notes the user gave for their CV ("I'm not a UK national..."): facts the letter can use too */
  cvNotes?: string;
  template: CvTemplate;
  onTemplateChange: (template: CvTemplate) => void;
};

/** Today's date as people write it on a letter, in the user's own time zone: "7 December 2026" */
const letterDate = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const textareaClass = `${fieldClass} h-auto py-2 leading-relaxed`;

/**
 * Cover letter: optional details (company, hiring manager, things to mention), then a
 * generated letter with the same preview, pop-out view and downloads as the CV.
 * The text can be edited before downloading.
 */
export function CoverLetter({ originalCV, jobRole, jobDescription, cv, cvNotes, template, onTemplateChange }: Props) {
  const [notes, setNotes] = useState("");
  const [letter, setLetter] = useState<Letter | null>(null);
  const [isWriting, setIsWriting] = useState(false);
  const [editing, setEditing] = useState(false);
  const id = useId();

  const write = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setIsWriting(true);
    try {
      const response = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalCV,
          jobRole,
          jobDescription,
          cv,
          companyName: String(form.get("companyName") ?? ""),
          hiringManager: String(form.get("hiringManager") ?? ""),
          notes: [notes.trim(), cvNotes?.trim()].filter(Boolean).join("\n").slice(0, 2000),
        }),
      });
      if (response.status === 401) {
        toast.error("Your session has expired. Please sign in again.");
        window.location.href = "/auth/signin";
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Couldn't write the cover letter");

      setLetter(data as Letter);
      setEditing(false);
      toast.success("Your cover letter is ready");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't write the cover letter. Please try again.");
    } finally {
      setIsWriting(false);
    }
  };

  const saveEdits = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!letter) return;
    const form = new FormData(event.currentTarget);
    const paragraphs = String(form.get("body") ?? "")
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s*\n\s*/g, " ").trim())
      .filter(Boolean)
      .slice(0, 6);
    if (!paragraphs.length) {
      toast.error("The letter needs some text");
      return;
    }
    setLetter({
      ...letter,
      greeting: String(form.get("greeting") ?? "").trim() || letter.greeting,
      paragraphs,
      signOff: String(form.get("signOff") ?? "").trim() || letter.signOff,
    });
    setEditing(false);
  };

  const load = useCallback(
    (format: FileFormat, signal?: AbortSignal) =>
      fetchDocument({ document: "letter", letter, template, jobRole, date: letterDate() }, format, signal),
    [letter, template, jobRole],
  );
  const fileName = useCallback(
    (format: FileFormat) => documentFileName("letter", letter?.sender.name ?? "", jobRole, format),
    [letter, jobRole],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-foreground">Cover letter</CardTitle>
        <CardDescription className="text-muted-foreground">
          Written from your CV for this role, in plain language. It only uses facts from your CV and anything you add
          below, so read it through and make it yours before you send it.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-8">
        <form onSubmit={write} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-company`} className={labelClass}>
                Company name <span className="font-normal">(optional)</span>
              </label>
              <input id={`${id}-company`} name="companyName" maxLength={160} autoComplete="off" className={fieldClass} />
            </div>
            <div>
              <label htmlFor={`${id}-manager`} className={labelClass}>
                Hiring manager&apos;s name <span className="font-normal">(optional)</span>
              </label>
              <input
                id={`${id}-manager`}
                name="hiringManager"
                maxLength={120}
                autoComplete="off"
                placeholder="Leave blank for “Dear Hiring Manager”"
                className={fieldClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor={`${id}-notes`} className={labelClass}>
              Anything you&apos;d like it to mention <span className="font-normal">(optional)</span>
            </label>
            <textarea
              id={`${id}-notes`}
              name="notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              maxLength={2000}
              aria-describedby={`${id}-notes-hint`}
              placeholder="e.g. I use their app every week, I can start in March, I'm relocating to Manchester"
              className={textareaClass}
            />
            <p id={`${id}-notes-hint`} className="mt-1.5 text-xs text-muted-foreground">
              A real reason you want this job makes the biggest difference. Nothing about the company is made up.
            </p>
            <div className="mt-2">
              <VoiceNoteButton
                onText={(text) => setNotes((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))}
                disabled={isWriting}
              />
            </div>
          </div>
          <Button type="submit" disabled={isWriting} className="h-11 w-full font-semibold">
            {isWriting ? (
              <>
                <span className="mr-2 size-5 animate-spin rounded-full border-b-2 border-current" aria-hidden="true" />
                Writing your cover letter…
              </>
            ) : letter ? (
              "Write a new version"
            ) : (
              "Write cover letter"
            )}
          </Button>
        </form>

        {letter && (
          <>
            {editing ? (
              <form onSubmit={saveEdits} className="space-y-4 rounded-lg border border-border bg-background p-4">
                <div>
                  <label htmlFor={`${id}-greeting`} className={labelClass}>
                    Greeting
                  </label>
                  <input id={`${id}-greeting`} name="greeting" defaultValue={letter.greeting} maxLength={160} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor={`${id}-body`} className={labelClass}>
                    Letter (leave a blank line between paragraphs)
                  </label>
                  <textarea
                    id={`${id}-body`}
                    name="body"
                    rows={16}
                    defaultValue={letter.paragraphs.join("\n\n")}
                    className={`${textareaClass} field-sizing-content min-h-64`}
                  />
                </div>
                <div>
                  <label htmlFor={`${id}-signoff`} className={labelClass}>
                    Sign-off
                  </label>
                  <input id={`${id}-signoff`} name="signOff" defaultValue={letter.signOff} maxLength={60} className={fieldClass} />
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Save changes</Button>
                </div>
              </form>
            ) : (
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={() => setEditing(true)}>
                  <PencilSimpleIcon className="mr-2 size-4" aria-hidden="true" />
                  Edit text
                </Button>
              </div>
            )}

            {/* The CV section has its own picker; without a rewrite, this is the only one */}
            {!cv && <TemplatePicker value={template} onChange={onTemplateChange} />}

            <DocumentViewer label="Cover letter" fileName={fileName} load={load} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
