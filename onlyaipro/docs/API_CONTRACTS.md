# OnlyAiPro API contracts (MVP)

All request bodies are validated server-side. Responses must include a request ID and stable error codes. Never return internal source notes, private reviewer notes, anonymous session identifiers, or admin-only fields.

## POST /api/search
Request:
```json
{
  "query": "I need to create product videos",
  "locale": "en",
  "filters": {
    "budget_max": 50,
    "currency": "USD",
    "experience": "beginner",
    "required_languages": ["en"],
    "required_integrations": []
  }
}
```
Response:
```json
{
  "request_id": "uuid",
  "interpreted_tasks": ["product_video_creation"],
  "clarification_required": false,
  "results": [{
    "tool": {"slug": "example", "name": "Example"},
    "score": 88.5,
    "reasons": ["Matches product video creation"],
    "limitations": ["Some export options require a paid plan"],
    "data_confidence": "verified"
  }]
}
```
The example is illustrative, not a real vendor recommendation. Return at most five results by default. Mandatory constraints are filters, not score weights.

## GET /api/tools/{localized_slug}
Returns localized profile content, tasks, categories, current verified pricing, language capabilities, geographic availability, integrations, public evidence references, alternatives, and last-checked timestamps. Unknown or unverified values must remain explicitly unknown.

## POST /api/comparisons
Request:
```json
{
  "tool_slugs": ["tool-a", "tool-b"],
  "criteria": ["pricing", "arabic_support", "ease_of_use"],
  "locale": "ar"
}
```
Rules: 2–5 published tools; return per-criterion evidence and trade-offs. Do not declare a winner where evidence is missing or incomparable.

## Admin API
- GET /api/admin/tools
- POST /api/admin/tools
- PATCH /api/admin/tools/{id}
- POST /api/admin/tools/{id}/publish
- POST /api/admin/tools/{id}/verify
- POST /api/admin/tools/{id}/sources
- GET /api/admin/reviews
- GET /api/admin/audit-log

Admin endpoints require server-side role authorization. Browser clients must never receive service_role or secret keys. Publishing requires required fields, source review, duplicate checks, and explicit reviewer action.

## Error envelope
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "One or more fields are invalid",
    "details": []
  },
  "request_id": "uuid"
}
```

## Privacy and retention
Search persistence stores normalized task labels and coarse filters only. Do not store raw sensitive prompts. Anonymous search and comparison records must have a defined TTL and scheduled deletion. Do not forward raw prompts to external AI providers without clear notice and appropriate consent.
