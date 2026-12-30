import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy" };
export default function PrivacyPage() {
  return <main className="content-page"><Link href="/">← Back to discovery</Link><span className="kicker">POLICY</span><h1>Privacy notice</h1>
    <p className="lead">OnlyAiPro is designed to help visitors discover AI tools without requiring a personal account for public browsing.</p>
    <section className="detail-panel"><h2>Public browsing and search</h2><p>Public category browsing and tool discovery do not require an account. When you submit a task description, the text is sent to the OnlyAiPro discovery endpoint and processed to match the published catalog. The current application does not intentionally save raw search prompts or create visitor profiles.</p>
    <h2>Infrastructure data</h2><p>Hosting, security and database providers may process technical request data such as IP address, timestamps, device/browser information and error logs as part of operating and protecting the service. Retention depends on the configured provider settings and must be reviewed before production launch.</p>
    <h2>Administrator accounts</h2><p>Only authorized catalog administrators may sign in. Authentication is handled by Supabase Auth. Administrator sessions are stored by the browser authentication client. The service-role key is used only by server-side routes and must never be exposed to the browser.</p>
    <h2>Third-party AI processing</h2><p>The current discovery application does not send visitor task descriptions to an external AI model provider. It uses rule-based matching against the catalog.</p>
    <h2>External websites</h2><p>Tool profiles link to third-party vendor websites. Their privacy practices and terms are controlled by those providers, not OnlyAiPro.</p>
    <h2>Contact</h2><p>For privacy questions or data requests, contact the OnlyAiPro operator through the contact channel published on the production website. This page must be reviewed and completed with the operator&apos;s legal contact details before launch.</p></section></main>;
}
