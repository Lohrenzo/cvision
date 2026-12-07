"use client";

import { useId } from "react";
import { CV_TEMPLATE_LABELS, CV_TEMPLATES, type CvTemplate } from "@/lib/cv/templates";

/** Radio cards for choosing a template. The CV and cover letter share the same choice. */
export function TemplatePicker({ value, onChange }: { value: CvTemplate; onChange: (template: CvTemplate) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-3 font-semibold text-foreground">Template</legend>
      <div className="grid gap-3 sm:grid-cols-3">
        {CV_TEMPLATES.map((key) => (
          <label
            key={key}
            className="flex cursor-pointer gap-3 rounded-lg border border-border bg-background p-3 transition-colors hover:border-input has-checked:border-brand has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              type="radio"
              name={name}
              value={key}
              checked={value === key}
              onChange={() => onChange(key)}
              className="mt-1 accent-brand"
            />
            <span>
              <span className="block text-sm font-medium text-foreground">{CV_TEMPLATE_LABELS[key].name}</span>
              <span className="block text-xs text-muted-foreground">{CV_TEMPLATE_LABELS[key].description}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Your CV and cover letter use the same template. All templates are single-column with standard headings, so
        applicant tracking systems can read them.
      </p>
    </fieldset>
  );
}
