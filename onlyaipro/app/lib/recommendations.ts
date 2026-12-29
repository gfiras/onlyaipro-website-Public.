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
};

export type Preferences = {
  task?: string;
  category?: string;
  language?: string;
  pricing?: string;
};

export function scoreCandidate(tool: Candidate, prefs: Preferences) {
  const parts = {
    task: prefs.task ? (tool.tasks.includes(prefs.task) ? 30 : 0) : 30,
    budget: prefs.pricing ? (tool.pricing.includes(prefs.pricing) ? 20 : 0) : 20,
    language: prefs.language ? (tool.languages.includes(prefs.language) ? 15 : 0) : 15,
    category: prefs.category ? (tool.categories.includes(prefs.category) ? 10 : 0) : 10,
    verification: tool.verification === "verified" ? 10 : tool.verification === "needs_review" ? 5 : 0,
    metadata: tool.description ? 5 : tool.tagline ? 3 : 0,
    availability: tool.website_url ? 5 : 0,
  };
  const total = Object.values(parts).reduce((sum, value) => sum + value, 0);
  return { score: Math.min(100, total), parts };
}
