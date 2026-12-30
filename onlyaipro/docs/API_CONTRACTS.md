# OnlyAiPro API contracts — implemented MVP

All public routes are server-side validated. Public catalog reads use the Supabase publishable key and RLS. Admin writes use a server-only service-role key after validating the Supabase Auth access token and trusted `app_metadata.role = "admin"`.

## POST /api/discover

Request:
```json
{
  "task": "create pitch decks",
  "locale": "en",
  "country": "US",
  "language": "en",
  "pricing": "free",
  "category": "images-design"
}
```

Required: `task` (maximum 240 characters) and `locale` (`en`, `fr`, or `ar`). Optional filters: `country`, `language`, `pricing`, and `category`. Request bodies larger than 8 KB are rejected.

Response includes:
- `results`: up to 20 eligible tools, ordered by relevance.
- `score` and `parts`: transparent score and component breakdown.
- `matched_tasks`, `categories`, verified `pricing` and `languages`.
- `data_freshness`: whether official evidence was checked within 90 days.
- `method`, `score_weights`, and a note that scores are relevance estimates, not quality ratings.

Hard task, category, pricing, language and country requirements filter candidates; they are not overridden by a high score. Unknown or unverified fields do not satisfy a mandatory filter. The route does not persist raw prompts or call an external AI provider.

Errors return a simple `{ "error": "..." }` body with an appropriate HTTP status (400 validation, 413 oversized request, 502 catalog query, 503 missing configuration).

## Catalog pages

- `GET /categories/{slug}`: reads an active category and its published tools.
- `GET /tools/{slug}`: reads a published tool profile, verified plans and capabilities, and public evidence references.
- `/compare?ids={uuid,...}`: client-side comparison for two to five published tools.
- `/guides`, `/about`, `/privacy`, `/terms`, `/editorial-policy`: public informational pages.
- `/robots.txt` excludes `/admin` and `/api/`; `/sitemap.xml` includes public pages, published tools and active categories when `NEXT_PUBLIC_SITE_URL` is configured.

## Admin API

All endpoints require an Authorization Bearer token from Supabase Auth and a user whose trusted `app_metadata.role` equals `admin`. `user_metadata` is not trusted.

- `GET /api/admin/tools`: returns the latest unpublished draft listings.
- `POST /api/admin/tools`: creates or updates a draft with an HTTPS vendor website, official evidence URL, one active category, one to twelve task slugs, and complete English/French/Arabic name, tagline and description.
- `POST /api/admin/tools/{slug}/publish`: publishes a draft only after all three localized profiles, a dated official evidence source, a category and task mappings exist. The admin action is the review/publish confirmation.

Draft intake cannot overwrite an already published tool. The service-role key is server-only and must never be exposed in a browser bundle or `NEXT_PUBLIC_*` variable.

## Data and privacy

- Public catalog reads are limited by RLS to published tools and safe related records.
- Private search, comparison and audit tables have RLS enabled and no client policies or privileges.
- The current app does not write raw task prompts to search-session tables.
- Unknown prices, languages, integrations, ratings and country availability remain unknown rather than guessed.
- Search-session cleanup is not scheduled because the current app does not persist visitor search sessions; revisit retention scheduling before enabling persistence.
