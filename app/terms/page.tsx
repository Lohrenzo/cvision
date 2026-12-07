import type { Metadata } from "next"
import Link from "next/link"
import LegalPage from "@/components/legal-page"
import { LEGAL_CONTACT_EMAIL, MIN_SIGN_UP_AGE } from "@/lib/constants"

export const metadata: Metadata = { title: "Terms of Service · CVision" }

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <section>
        <p>
          These terms explain the rules for using CVision (&quot;the service&quot;). By creating an account or using
          the service, you agree to them. If you don&apos;t agree, please don&apos;t use CVision.
        </p>
      </section>

      <section>
        <h2>1. What CVision does</h2>
        <p>
          CVision uses artificial intelligence to analyse a CV against a job role or description, point out strengths,
          gaps and missing keywords, and produce a rewritten version of your CV as a PDF or Word document.
        </p>
      </section>

      <section>
        <h2>2. Your account</h2>
        <ul>
          <li>You must be at least {MIN_SIGN_UP_AGE} years old to create an account.</li>
          <li>The information you give us must be accurate, and you must keep your password secure.</li>
          <li>You are responsible for activity on your account. Tell us straight away if you think it has been misused.</li>
        </ul>
      </section>

      <section>
        <h2>3. Your content</h2>
        <p>
          You keep ownership of the CVs, job descriptions and other content you submit. You give us permission to
          process that content only to provide the service to you, including sending it to the AI provider
          described in our <Link href="/privacy">Privacy Policy</Link>. Only upload content you have the right to use,
          and avoid including sensitive information you don&apos;t need on a CV.
        </p>
      </section>

      <section>
        <h2>4. AI-generated results</h2>
        <p>
          Scores, feedback and rewritten CVs are generated automatically and may be incomplete or inaccurate. They are
          suggestions, not professional careers advice, and CVision does not guarantee any interview or job outcome.
          Always check a rewritten CV before you use it, and make sure it accurately describes your experience.
        </p>
      </section>

      <section>
        <h2>5. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
          <li>use the service for anything unlawful, or to create false or misleading CVs;</li>
          <li>upload other people&apos;s personal information without their permission;</li>
          <li>try to access other users&apos; accounts or data, or disrupt or overload the service;</li>
          <li>scrape, resell or automate access to the service without our written permission.</li>
        </ul>
      </section>

      <section>
        <h2>6. Availability and changes</h2>
        <p>
          We may change, suspend or stop any part of the service at any time. We may update these terms; if the changes
          are significant we will let you know, and continuing to use CVision after that means you accept them.
        </p>
      </section>

      <section>
        <h2>7. Ending your account</h2>
        <p>
          You can stop using CVision at any time and ask us to delete your account. We may suspend or close accounts
          that break these terms.
        </p>
      </section>

      <section>
        <h2>8. Liability</h2>
        <p>
          The service is provided &quot;as is&quot;. To the extent the law allows, we are not liable for indirect or
          consequential losses, or for decisions made based on AI-generated results. Nothing in these terms limits
          liability that cannot be limited by law.
        </p>
      </section>

      <section>
        <h2>9. Contact</h2>
        <p>Questions about these terms? Contact us at {LEGAL_CONTACT_EMAIL}.</p>
      </section>
    </LegalPage>
  )
}
