# VaultBusiness — All-in-One Finance, Legal & Business Mobile App

## Overview
A dark-themed React Native Expo app that unifies personal/business finance, legal documents and business operations into a single secure command center. Designed with a Stripe-like fintech aesthetic (off-black #121212 + emerald #10B981).

## Implemented Features (MVP)
### Authentication
- Email + Password (JWT, bcrypt hashed)
- Secure token storage via `expo-secure-store`
- Optional biometric unlock (Face ID / Fingerprint) using `expo-local-authentication`
- 2FA toggle UI (placeholder for app-authenticator integration)
- Auto-seeded demo admin: `admin@vault.app` / `Admin@123`

### Dashboard
- Total Balance hero (gradient brand tint)
- Income / Expense quick stats
- Stat cards: Invoices, Documents, Tasks
- Spending breakdown bars by category
- Recent transactions list
- FAB → Add transaction (with AI-categorize button)

### Invoices
- List with status badges (Paid / Pending / Overdue)
- Outstanding total summary
- Horizontal filter chips
- Create invoice (client, description, amount)
- Mark as paid action

### Vault (Documents & Contracts)
- 2-column grid of documents
- Document vs Contract typing + tags
- Detail sheet with embedded AI summary (Claude Sonnet via Emergent LLM key)
- "Summarize with AI" persists summary to DB
- Delete with confirmation

### Tasks
- List with priority badges (low/medium/high)
- Open / All / Done filter chips
- Tap to toggle complete
- Create with priority selector

### Settings / Profile
- User info card
- Security: Biometric, 2FA, Change Password (UI)
- Preferences: Notifications, Currency, Cloud Sync
- About: Help, Terms
- Logout

## Backend (FastAPI + MongoDB)
Routes under `/api`:
- `POST /auth/register | /auth/login`, `GET /auth/me`
- `GET/POST/DELETE /transactions`
- `GET/POST/DELETE /budgets` (auto-computes `spent`)
- `GET/POST/DELETE /invoices`, `PATCH /invoices/{id}/status`
- `GET/POST/DELETE /documents`, `GET /documents/{id}`
- `GET/POST/DELETE /tasks`, `PATCH /tasks/{id}/toggle`
- `GET /dashboard` (aggregated analytics)
- AI: `POST /ai/summarize`, `POST /ai/categorize`, `POST /ai/summarize-document/{id}`

## Integrations
- **Emergent LLM key** → Anthropic Claude Sonnet 4.6 for AI categorization + document summary
- **expo-local-authentication** → biometric unlock
- **expo-secure-store** → encrypted JWT storage

## Smart Business Enhancement
"AI Categorize" reduces bookkeeping friction — users tap one button to auto-tag expenses, improving tax-time reporting and unlocking higher data quality for analytics. The AI Summary on contracts is a flagship trust feature that justifies a Pro tier (revenue lever).

## Next Steps
- Twilio SMS OTP (true multi-factor)
- File uploads (PDF/images) with secure cloud storage
- Push notifications (real-time)
- Cash flow charts (victory-native)
- Shareable invoice PDFs / email send
