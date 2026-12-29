# OnlyAiPro Discovery App

Standalone Next.js App Router application. This directory is intentionally isolated from the existing MarginOS application.

## Local setup
1. Install Node.js 20+.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using the dedicated OnlyAiPro Supabase project.
4. Run `npm install`, then `npm run dev`.

## Current scope
- Multilingual English/French/Arabic discovery landing page with RTL support.
- Reads the 12 active categories and translations from the public catalog.
- Searches published tool translations using PostgreSQL full-text search.
- Uses only the public publishable key; never add service-role credentials to browser variables.

## Important
The catalog currently has no commercial tool records, so search results remain empty until verified tool records, translations, sources, and pricing are curated and published. Comparison, authentication, admin editing, recommendation scoring, and production deployment are not implemented in this foundation yet. No deployment configuration is enabled by this commit.
