import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Terms of use" };
export default function TermsPage() {
  return <main className="content-page"><Link href="/">← Back to discovery</Link><span className="kicker">POLICY</span><h1>Terms of use</h1>
    <p className="lead">These terms describe the intended use of OnlyAiPro as an independent AI-tool discovery and comparison directory.</p>
    <section className="detail-panel"><h2>Informational service</h2><p>OnlyAiPro provides catalog information, task matching and comparison tools for general information. Listings and scores are not guarantees, endorsements, professional advice or a substitute for evaluating a vendor directly.</p>
    <h2>Accuracy and availability</h2><p>AI products, features, prices, usage limits and geographic availability can change. We link to sources and verification dates where available, but visitors should confirm important details with the vendor before purchasing or relying on a tool.</p>
    <h2>Third-party services</h2><p>When you visit a vendor website, that provider&apos;s own terms, privacy policy, pricing and service availability apply. OnlyAiPro is not responsible for third-party products or transactions.</p>
    <h2>Acceptable use</h2><p>Do not attempt to disrupt the service, bypass access controls, abuse the discovery endpoint, submit unlawful content, or use the administrator workspace without authorization.</p>
    <h2>Changes</h2><p>These terms may be updated as the service evolves. The effective date should be added by the operator when the production site is launched.</p>
    <h2>Operator details</h2><p>The operator&apos;s legal name, business address and contact details must be inserted and reviewed before production launch.</p></section></main>;
}
