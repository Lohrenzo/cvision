import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Target, TrendingUp, Zap } from "lucide-react";

export default function FeatureCards() {
  return (
    <div className="grid md:grid-cols-3 gap-6 mb-12">
      <Card>
        <CardHeader>
          <Target className="h-8 w-8 text-brand mb-2" />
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
          <TrendingUp className="h-8 w-8 text-brand mb-2" />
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
          <Zap className="h-8 w-8 text-green-400 mb-2" />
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
