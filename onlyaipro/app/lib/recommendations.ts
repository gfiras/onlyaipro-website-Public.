export type Candidate = {
  id: string;
  slug: string;
  website_url: string | null;
  verification: string;
  name: string;
  tagline: string | null;
  description: string | null;
  categories: string[];
  tasks: string[];
  languages: string[];
  pricing: string[];
  easeOfUseEvidence?: boolean;
  featureEvidence?: boolean;
  availabilityVerified?: boolean;
  lastVerifiedAt?: string | null;
};

export type Preferences = {
  task?: string;
  category?: string;
  language?: string;
  pricing?: string;
};

const withinDays = (date: string | null | undefined, days: number) => {
  if (!date) return false;
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && Date.now() - timestamp <= days * 86400000;
};

export function scoreCandidate(tool: Candidate, prefs: Preferences) {
  const parts = {
    task_fit: prefs.task ? (tool.tasks.includes(prefs.task) ? 30 : 0) : 30,
    budget_fit: prefs.pricing ? (tool.pricing.includes(prefs.pricing) ? 20 : 0) : 20,
    language_fit: prefs.language ? (tool.languages.includes(prefs.language) ? 15 : 0) : 15,
    ease_of_use: tool.easeOfUseEvidence ? 10 : tool.description ? 6 : tool.tagline ? 3 : 0,
    quality_and_evidence:
      (tool.verification === "verified" ? 6 : tool.verification === "needs_review" ? 3 : 0) +
      (tool.featureEvidence ? 4 : 0),
    availability: tool.availabilityVerified ? 10 : tool.website_url ? 5 : 0,
    data_freshness: withinDays(tool.lastVerifiedAt, 90) ? 5 : 0
  };

  return { score: Object.values(parts).reduce((sum, value) => sum + value, 0), parts };
}

export function calculateTaskFit(query: string, labels: string[], searchableText: string) {
  const terms = query.toLowerCase().split(/[^\\p{L}\\p{N}]+/u).filter((term) => term.length > 2);
  const taskMatch = labels.some((label) =>
    terms.some((term) => label.toLowerCase().includes(term))
  );
  const textMatches = terms.filter((term) => searchableText.toLowerCase().includes(term)).length;
  return {
    eligible: terms.length > 0 && (taskMatch || textMatches > 0),
    score: taskMatch ? 30 : Math.min(24, textMatches * 6),
    taskMatch,
    textMatches
  };
}
