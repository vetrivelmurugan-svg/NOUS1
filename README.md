# NOUS — Personal AI Intelligence Platform

**NOUS** is a full-stack, monochrome personal AI SaaS platform uniting conversational AI, NotebookLM-style document RAG, college exam preparation, programming mentorship, real-time cited web research, smart product finder, image understanding & generation studio, voice input/output, daily task assistant, personal library, and user-approved long-term AI memory.

---

## Architecture

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, monochrome dark/light themes, procedural neural-lattice canvas background, Markdown + GFM + KaTeX math + syntax highlighting.
- **Backend:** Next.js Route Handlers (Node.js runtime), Zod input validation, centralized error handling, sliding-window rate limiting, Server-Sent Events (SSE) streaming.
- **Database:** Prisma 6 ORM with **SQLite** (`file:./dev.db`) locally for zero-config relational persistence. Switch `provider = "postgresql"` in `prisma/schema.prisma` for production Postgres (Neon / Supabase / RDS).
- **Authentication & Isolation:** Real DB-backed opaque SHA-256-hashed sessions (`HttpOnly`, `SameSite=Lax`), `crypto.scryptSync` password hashing, email verification & password reset tokens, optional Google OAuth 2.0, strict `userId` scoping on every API route and file download route (`/api/files/[userId]/...`).
- **AI Provider Abstraction:** `src/lib/ai/providers.ts` supports:
  - Google Gemini (`GEMINI_API_KEY`)
  - OpenAI (`OPENAI_API_KEY`)
  - Anthropic Claude (`ANTHROPIC_API_KEY`)
  - Any OpenAI-Compatible endpoint (`CUSTOM_LLM_BASE_URL`, e.g., **Ollama** local free models, Groq, OpenRouter, LM Studio)
- **RAG Pipeline:** Real document extraction (`pdf-parse` for PDF, `mammoth` for DOCX, `jszip` XML parsing for PPTX, UTF-8 for TXT/MD/CSV/JSON) -> chunking with page tracking -> vector embeddings (`text-embedding-004` / `text-embedding-3-small`) with an honest local TF-IDF hybrid lexical fallback when no embedding API key is configured -> untrusted data delimiters defending against document prompt injection.

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env` and add the API keys you want to enable.
   ```bash
   cp .env.example .env
   ```
   Minimum recommended for live AI chat:
   - **Free local option:** Run Ollama and set `CUSTOM_LLM_BASE_URL=http://localhost:11434/v1` and `CUSTOM_LLM_MODEL=llama3.1`.
   - **Cloud option:** Add `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`.

3. **Initialize database:**
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Start dev server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

5. **Production build:**
   ```bash
   npm run build
   npm run start
   ```

---

## Environment Variables Reference

See [.env.example](./.env.example) for the full list:

| Capability | Variable(s) | Behavior When Unset |
| --- | --- | --- |
| AI Chat / Tutor / Copilot | `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `CUSTOM_LLM_BASE_URL` | Honest `503` setup prompt (no fake replies) |
| Vector Embeddings | `GEMINI_API_KEY` / `OPENAI_API_KEY` | Uses local hybrid TF-IDF lexical retrieval (labeled honestly) |
| Real-Time Web Search & Shopping | `TAVILY_API_KEY` / `BRAVE_SEARCH_API_KEY` / `SERPER_API_KEY` | Honest unconfigured banner (no fake links or prices) |
| Image Generation & Editing | `OPENAI_API_KEY` / `GEMINI_API_KEY` | Honest unconfigured banner |
| Voice Input & TTS | None needed | Browser native Web Speech API |
| Google Sign-In | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Redirects with clear setup message |
| Transactional Email | `RESEND_API_KEY`, `EMAIL_FROM` | Dev mode logs links server-side |
| Subscriptions (Stripe) | `STRIPE_SECRET_KEY`, `STRIPE_PRO_PRICE_ID`, `STRIPE_PREMIUM_PRICE_ID` | Free plan active; checkout returns honest `503` |

---

## API Overview

- `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/verify-email`
- `GET /api/auth/google`, `GET /api/auth/google/callback`
- `PATCH /api/user/profile`, `POST /api/user/avatar`, `POST /api/user/password`, `DELETE /api/user/delete`
- `GET /api/conversations`, `POST /api/conversations`, `GET/PATCH/DELETE /api/conversations/[id]`
- `POST /api/chat/stream` (SSE streaming chat with optional vision, RAG, web search, memory)
- `GET/POST /api/notebooks`, `GET/PATCH/DELETE /api/notebooks/[id]`
- `POST /api/notebooks/[id]/documents`, `DELETE /api/notebooks/[id]/documents/[docId]`
- `POST /api/notebooks/[id]/analyze` (summary, notes, 2/5/10/16-mark Q&A, timetable, practice exam, compare)
- `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/[id]`
- `GET/POST /api/library`, `PATCH/DELETE /api/library/[id]`
- `GET/POST /api/memory`, `PATCH/DELETE /api/memory/[id]`
- `POST /api/search` (Tavily / Brave / Serper)
- `GET/POST /api/studio/images`, `DELETE /api/studio/images/[id]`
- `GET/PATCH /api/tools`
- `GET/POST /api/billing`
- `GET /api/files/[...path]` (private user-isolated file delivery)
- `GET /api/system/capabilities`

---

## Security Highlights

- Every API route (except public auth & capabilities) calls `requireUser()`.
- Every DB query and file path lookup is scoped strictly to `user.id`.
- Password hashes use `crypto.scryptSync` with random per-user salts and `timingSafeEqual`.
- Session tokens are cryptographically random, SHA-256 hashed in DB, and stored in `HttpOnly`, `SameSite=Lax` cookies.
- Uploaded files undergo MIME, extension, size, and magic-byte validation with UUID filenames.
- Retrieved documents and web snippets are wrapped in `<UNTRUSTED_DOCUMENT_DATA>` / `<UNTRUSTED_WEB_RESULTS>` delimiters to mitigate prompt injection.
- Arbitrary user code is never executed on the host server.

---

## Production Deployment (PostgreSQL)

1. Change `datasource db { provider = "postgresql" }` in `prisma/schema.prisma`.
2. Set `DATABASE_URL` to your PostgreSQL connection string (Neon, Supabase, RDS, etc.).
3. Set `NODE_ENV=production`, `APP_URL=https://yourdomain.com`, and a strong `SESSION_SECRET`.
4. Run `npx prisma db push` (or `npx prisma migrate deploy`).
5. Replace local `./storage` with S3/R2 object storage if deploying across ephemeral serverless instances.
6. Set security headers and HTTPS termination at your platform/proxy.

