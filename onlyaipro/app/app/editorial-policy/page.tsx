import Link from "next/link";
import type { Metadata } from "next";
export const metadata: Metadata = { title: "Editorial policy" };
export default function EditorialPolicyPage() {
  return <main className="content-page"><Link href="/">← Back to discovery</Link><span className="kicker">OUR METHOD</span><h1>Editorial and verification policy</h1>
    <p className="lead">Our goal is to make AI-tool discovery useful, transparent and independent.</p>
    <section className="detail-panel"><h2>Sources</h2><p>Published listings should include an official product or help-center source that supports the tool identity and the capabilities described. Third-party sources may provide context but do not replace official evidence for vendor claims.</p>
    <h2>Verification states</h2><p>Verified means the listed core claim was checked against a suitable source. Needs review means the listing requires further review. Unconfirmed means the claim has not been sufficiently checked. Unsupported means we do not currently support the claim. Unknown information is not guessed.</p>
    <h2>Prices and availability</h2><p>Prices, plans, language support, integrations and country availability are displayed only when their evidence is sufficiently current. A missing price or capability means it has not been verified, not that the vendor does not offer it.</p>
    <h2>Recommendations</h2><p>Recommendations use transparent relevance dimensions and hard filters for mandatory user constraints. Scores are matching estimates, not quality ratings. Commercial relationships or paid placements must never change organic recommendation scores.</p>
    <h2>Corrections</h2><p>Vendor representatives and visitors should be able to report incorrect, outdated or incomplete listings. A public correction contact process must be configured before launch.</p></section></main>;
}
