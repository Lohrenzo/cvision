"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CheckIcon,
  MinusIcon,
  WarningCircleIcon,
  XCircleIcon,
} from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { RewrittenCV } from "./rewritten-cv";
import { CoverLetter } from "./cover-letter";
import type { RewriteResult } from "@/lib/cv/rewrite";
import type { CvTemplate } from "@/lib/cv/schema";
import toast from "react-hot-toast";

/**
 * Analysis result structure from the API
 */
interface AnalysisResult {
  overallScore: number;
  matchPercentage: number;
  strengths: string[];
  weaknesses: string[];
  missingSkills: string[];
  recommendations: string[];
  keywordMatch: {
    matched: string[];
    missing: string[];
  };
  summary: string;
}

/**
 * Props for the CVAnalysis component
 */
interface CVAnalysisProps {
  analysis: AnalysisResult;
  onReset: () => void;
  originalCV: string;
  jobRole: string;
  jobDescription: string;
}

/**
 * CV Analysis Results Component
 *
 * Displays comprehensive analysis results including:
 * - Overall scores and metrics
 * - Strengths and weaknesses
 * - Keyword analysis
 * - Skills gap analysis
 * - AI recommendations
 * - CV rewriting functionality
 */
export function CVAnalysis({
  analysis,
  onReset,
  originalCV,
  jobRole,
  jobDescription,
}: CVAnalysisProps) {
  const [isRewriting, setIsRewriting] = useState(false);
  const [rewrite, setRewrite] = useState<RewriteResult | null>(null);
  // Suggested keywords the user has confirmed they really have (kept across rewrites)
  const [confirmedSkills, setConfirmedSkills] = useState<string[]>([]);
  // Everything the user has told us so far ("I'm not a UK national..."). Kept across
  // updates, so facts from earlier notes aren't lost or stripped out later.
  const [notes, setNotes] = useState<string[]>([]);
  // One template for the CV and the cover letter, so they look like a set
  const [template, setTemplate] = useState<CvTemplate>("modern");

  /**
   * Returns appropriate color class based on score
   *
   * @param score - Numeric score (0-100)
   * @returns string - Tailwind color class
   */
  const getScoreColor = (score: number): string => {
    if (score >= 80) return "text-green-400";
    if (score >= 60) return "text-yellow-400";
    return "text-red-400";
  };

  // /**
  //  * Returns appropriate gradient class based on score
  //  *
  //  * @param score - Numeric score (0-100)
  //  * @returns string - Tailwind gradient class
  //  */
  // const getScoreGradient = (score: number): string => {
  //   if (score >= 80) return "from-green-500 to-emerald-500"
  //   if (score >= 60) return "from-yellow-500 to-orange-500"
  //   return "from-red-500 to-pink-500"
  // }

  /**
   * Rewrites the CV for this role. The server rewrites, re-scores and revises it,
   * then returns structured CV data; the preview and downloads are made from that.
   *
   * With confirmed keywords or notes, it updates the current rewrite instead of starting over.
   *
   * @param newlyConfirmed - suggested keywords the user has just confirmed they have
   * @param newNotes - the user's corrections and instructions for this update
   */
  const handleRewriteCV = async (newlyConfirmed: string[] = [], newNotes = "") => {
    const skills = [...new Set([...confirmedSkills, ...newlyConfirmed])];
    const allNotes = newNotes ? [...notes, newNotes] : notes;
    const isUpdate = rewrite !== null && (newlyConfirmed.length > 0 || newNotes !== "");
    setIsRewriting(true);
    try {
      const response = await fetch("/api/rewrite-cv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalCV,
          jobRole,
          jobDescription,
          analysis,
          confirmedSkills: skills,
          // Latest notes last; the server takes up to 3,000 characters
          notes: allNotes.join("\n").slice(-3000) || undefined,
          previous: isUpdate ? { cv: rewrite.cv, analysis: rewrite.after } : undefined,
        }),
      });

      if (response.status === 401) {
        toast.error("Your session has expired. Please sign in again.");
        window.location.href = "/auth/signin";
        return;
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || "CV rewrite failed");
      }

      setConfirmedSkills(skills);
      setNotes(allNotes);
      setRewrite(data as RewriteResult);
      toast.success(isUpdate ? "Your CV has been updated" : "Your CV has been rewritten");
    } catch (error) {
      console.error("CV rewriting failed:", error);
      toast.error(error instanceof Error ? error.message : "CV rewrite failed. Please try again.");
    } finally {
      setIsRewriting(false);
    }
  };

  return (
    <div>
      {/* Results Header */}
      <div className="border-b border-border">
        <div className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                CV Analysis Results
              </h1>
              <p className="text-muted-foreground">
                For the role of {jobRole}
              </p>
            </div>
            <Button
              onClick={onReset}
              variant="outline"
            >
              <ArrowLeftIcon className="size-4 mr-2" aria-hidden="true" />
              New Analysis
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Overall Score Card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">
                Overall Analysis Score
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Score Display */}
              <div className="flex items-center justify-between mb-4">
                <div className="text-center">
                  <div
                    className={`text-4xl font-bold ${getScoreColor(
                      analysis.overallScore
                    )}`}
                  >
                    {analysis.overallScore}%
                  </div>
                  <p className="text-muted-foreground">Overall Match</p>
                </div>
                <div className="text-center">
                  <div
                    className={`text-4xl font-bold ${getScoreColor(
                      analysis.matchPercentage
                    )}`}
                  >
                    {analysis.matchPercentage}%
                  </div>
                  <p className="text-muted-foreground">Job Relevance</p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Match Strength</span>
                  <span className="text-foreground">{analysis.overallScore}%</span>
                </div>
                <Progress
                  value={analysis.overallScore}
                  className="h-3"
                />
              </div>
            </CardContent>
          </Card>

          {/* Executive Summary */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">Executive Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-foreground/85 leading-relaxed">
                {analysis.summary}
              </p>
            </CardContent>
          </Card>

          {/* Strengths and Weaknesses Grid */}
          <div className="grid lg:grid-cols-2 gap-8">
            {/* Strengths Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <CheckCircleIcon weight="fill" className="size-5 text-green-400" aria-hidden="true" />
                  Key Strengths
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  Areas where your CV excels
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {analysis.strengths.map((strength, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <CheckIcon weight="bold" className="size-4 text-green-400 mt-1 shrink-0" aria-hidden="true" />
                      <p className="text-foreground/85">{strength}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Weaknesses Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <WarningCircleIcon weight="fill" className="size-5 text-yellow-400" aria-hidden="true" />
                  Areas for Improvement
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  Aspects that could be enhanced
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {analysis.weaknesses.map((weakness, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <MinusIcon weight="bold" className="size-4 text-yellow-400 mt-1 shrink-0" aria-hidden="true" />
                      <p className="text-foreground/85">{weakness}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Keywords Analysis */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">Keyword Analysis</CardTitle>
              <CardDescription className="text-muted-foreground">
                Job-relevant keywords found and missing in your CV
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Matched Keywords */}
              <div>
                <h4 className="text-foreground font-semibold mb-3 flex items-center gap-2">
                  <CheckCircleIcon weight="fill" className="size-4 text-green-400" aria-hidden="true" />
                  Matched Keywords
                </h4>
                <div className="flex flex-wrap gap-2">
                  {analysis.keywordMatch.matched.map((keyword, index) => (
                    <Badge
                      key={index}
                      className="bg-green-500/10 text-green-400 border-green-500/30"
                    >
                      {keyword}
                    </Badge>
                  ))}
                </div>
              </div>

              <Separator />

              {/* Missing Keywords */}
              <div>
                <h4 className="text-foreground font-semibold mb-3 flex items-center gap-2">
                  <XCircleIcon weight="fill" className="size-4 text-red-400" aria-hidden="true" />
                  Missing Keywords
                </h4>
                <div className="flex flex-wrap gap-2">
                  {analysis.keywordMatch.missing.map((keyword, index) => (
                    <Badge
                      key={index}
                      className="bg-red-500/10 text-red-400 border-red-500/30"
                    >
                      {keyword}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Skills Gap Analysis */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">
                Skills Gap Analysis
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Important skills that could strengthen your application
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 gap-4">
                {analysis.missingSkills.map((skill, index) => (
                  <div
                    key={index}
                    className="p-3 rounded-lg bg-background border border-border"
                  >
                    <p className="text-foreground/85">{skill}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* AI Recommendations */}
          <Card>
            <CardHeader>
              <CardTitle className="text-foreground">
                Recommendations
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Actionable steps to improve your CV
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {analysis.recommendations.map((recommendation, index) => (
                  <div
                    key={index}
                    className="p-4 rounded-lg bg-brand/5 border border-brand/20"
                  >
                    <p className="text-foreground/85">{recommendation}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* CV Rewriting Section */}
          {rewrite ? (
            <RewrittenCV
              result={rewrite}
              jobRole={jobRole}
              isRewriting={isRewriting}
              onRewriteWith={handleRewriteCV}
              template={template}
              onTemplateChange={setTemplate}
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="text-foreground">
                  Rewrite your CV
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  Rewrites your CV for this role using the job&apos;s own keywords, then scores the result.
                  Facts stay as they are: nothing is made up. Takes up to a minute.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  onClick={() => handleRewriteCV()}
                  disabled={isRewriting}
                  className="w-full h-11 font-semibold"
                >
                  {isRewriting ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-current mr-2" />
                      Rewriting and re-scoring your CV…
                    </>
                  ) : (
                    "Generate Optimized CV"
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Cover letter (matches the rewritten CV when there is one) */}
          <CoverLetter
            originalCV={originalCV}
            jobRole={jobRole}
            jobDescription={jobDescription}
            cv={rewrite?.cv}
            cvNotes={notes.join("\n")}
            template={template}
            onTemplateChange={setTemplate}
          />
        </div>
      </div>
    </div>
  );
}
