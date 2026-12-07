import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListChecksIcon, MagnifyingGlassIcon, PencilSimpleLineIcon } from "@phosphor-icons/react/ssr";

export default function FeatureCards() {
  return (
    <div className="grid md:grid-cols-3 gap-6 mb-12">
      <Card>
        <CardHeader>
          <ListChecksIcon className="size-6 text-muted-foreground mb-2" aria-hidden="true" />
          <CardTitle className="text-foreground">Job Matching</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-foreground/85">
            Analyze how well your CV aligns with specific job requirements
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <MagnifyingGlassIcon className="size-6 text-muted-foreground mb-2" aria-hidden="true" />
          <CardTitle className="text-foreground">Skill Assessment</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-foreground/85">
            Get detailed feedback on your skills and experience relevance
          </p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <PencilSimpleLineIcon className="size-6 text-muted-foreground mb-2" aria-hidden="true" />
          <CardTitle className="text-foreground">Improvement Tips</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-foreground/85">
            Receive actionable recommendations to enhance your CV
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
