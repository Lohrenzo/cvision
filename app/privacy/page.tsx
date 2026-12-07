import type { Metadata } from "next"
import LegalPage from "@/components/legal-page"
import { LEGAL_CONTACT_EMAIL } from "@/lib/constants"

export const metadata: Metadata = { title: "Privacy Policy · CVision" }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <section>
        <p>
          This policy explains what personal information CVision collects, why, who we share it with and the choices
          you have.
        </p>
      </section>

      <section>
        <h2>1. Information we collect</h2>
        <ul>
          <li>
            <strong>Account details:</strong> your first and last name, username, email address, date of birth and a
            securely hashed version of your password. We never store your password in plain text.
          </li>
          <li>
            <strong>Google sign-in:</strong> if you continue with Google, we receive your name, email address and
            profile picture from Google.
          </li>
          <li>
            <strong>CV content:</strong> the CV text, files, job role and job description you submit for analysis or
            rewriting. Files are read in your browser and only their text is sent to us.
          </li>
          <li>
            <strong>Session cookie:</strong> a cookie that keeps you signed in. We don&apos;t use advertising or
            tracking cookies.
          </li>
        </ul>
      </section>

      <section>
        <h2>2. How we use it</h2>
        <ul>
          <li>to create and secure your account and keep you signed in;</li>
          <li>to analyse your CV and generate a rewritten version when you ask us to;</li>
          <li>to keep the service working, fix problems and prevent misuse.</li>
        </ul>
        <p className="mt-2">
          We process this information to provide the service you signed up for, and to keep it secure.
        </p>
      </section>

      <section>
        <h2>3. CV content</h2>
        <p>
          Your CV text and job details are processed to produce your results and are not currently saved to your
          account. They are sent to the providers below for processing, under those providers&apos; own terms.
        </p>
      </section>

      <section>
        <h2>4. Who we share it with</h2>
        <p>We don&apos;t sell your personal information. We share it only with the services that run CVision:</p>
        <ul>
          <li><strong>OpenAI</strong>: analyses your CV, writes the rewritten CV and cover letter, and turns voice notes you record into text. Recordings are sent for transcription and not kept by CVision.</li>
          <li><strong>Google</strong>: if you choose to sign in with Google.</li>
          <li><strong>Neon</strong>: hosts our database (stored in the UK, London region).</li>
          <li><strong>Vercel</strong>: hosts the website.</li>
          <li>
            <strong>avatar.iran.liara.run</strong>: if you don&apos;t have a Google profile picture, your first and
            last name are used to generate a placeholder avatar.
          </li>
        </ul>
        <p className="mt-2">Some of these providers may process data outside the UK and EU.</p>
      </section>

      <section>
        <h2>5. How long we keep it</h2>
        <p>
          We keep your account details for as long as you have an account. If you ask us to delete your account, we
          delete your account details, except where we need to keep something to meet a legal obligation.
        </p>
      </section>

      <section>
        <h2>6. Your rights</h2>
        <p>
          Depending on where you live (for example under the UK GDPR or EU GDPR), you can ask to access, correct,
          delete or export your personal information, or object to how we use it. You can update your name and
          username in Account Settings, and permanently delete your account there too. For anything else, contact us at {LEGAL_CONTACT_EMAIL}. You also have the
          right to complain to your data protection authority (in the UK, the Information Commissioner&apos;s Office).
        </p>
      </section>

      <section>
        <h2>7. Security</h2>
        <p>
          We use encrypted connections, hashed passwords and access controls to protect your information. No online
          service can be completely secure, so please use a strong, unique password.
        </p>
      </section>

      <section>
        <h2>8. Children</h2>
        <p>CVision is not intended for anyone under 18, and we don&apos;t knowingly collect their information.</p>
      </section>

      <section>
        <h2>9. Changes</h2>
        <p>
          We may update this policy. We will change the date at the top and, if the changes are significant, let you
          know.
        </p>
      </section>
    </LegalPage>
  )
}
