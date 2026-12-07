import FeatureCards from "@/components/feature-cards"
import CVAnalysisForm from "@/components/cv-analysis-form"

/** Signed-in home page. The proxy (proxy.ts) already redirects signed-out visitors. */
export default function CVAnalyzer() {
  return (
    <div className="container mx-auto px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-12 text-center">
          <h1 className="mb-4 text-4xl font-semibold tracking-tight text-balance">
            Analyze Your CV with <span className="text-brand">AI Precision</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground text-pretty">
            Get detailed insights on how well your CV matches job requirements
            with our advanced AI powered analysis
          </p>
        </div>
        <FeatureCards />
        <CVAnalysisForm />
      </div>
    </div>
  )
}
