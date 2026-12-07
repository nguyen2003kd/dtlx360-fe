# DTLX360 Frontend

Frontend quản lý trung tâm đào tạo lái xe. React 18 + TypeScript + Vite, Tailwind CSS, React Router, TanStack Query/Table, Zustand, Axios, React Hook Form, Zod và các UI primitives theo convention shadcn/ui.

## Local development

Yêu cầu Node.js 20.19+ hoặc 22.12+ (khuyến nghị Node 22 LTS), npm.

```bash
npm install
npm run dev
```

Sao chép `.env.example` thành `.env.local` và cập nhật cấu hình. Dev server mặc định tại http://localhost:5173.

## Scripts

| Command           | Purpose                                      |
| ----------------- | -------------------------------------------- |
| npm run dev       | Vite development server                      |
| npm run build     | TypeScript check + production bundle         |
| npm run preview   | Preview production bundle                    |
| npm run typecheck | TypeScript validation                        |
| npm run lint      | ESLint                                       |
| npm run format    | Prettier                                     |
| npm run test      | Vitest                                       |
| npm run gen:api   | Generate React Query API client from OpenAPI |

## Architecture

- `src/api/`: endpoints, models, Axios mutator and backend adapters.
- `src/auth/`: authentication/guest route guards.
- `src/components/`: layout, providers, shared UI, feature components.
- `src/configs/`: public configuration and routes.
- `src/hooks/`: reusable hooks.
- `src/lib/`: Axios, QueryClient and UI utilities.
- `src/pages/`: route-level components.
- `src/routes/`: route definitions and lazy imports.
- `src/stores/`: Zustand state.
- `src/styles/`: global theme.
- `src/types/` and `src/utils/`: shared types and utilities.

Import aliases: `@/`, `@api/`, `@components/`, `@hooks/`, `@lib/`, `@stores/`, `@configs/`, `@constants/`, `@utils/`.

## Test organization

- `src/` contains application code only; do not colocate `.test.*` or `.spec.*` files there.
- `tests/unit/` mirrors the source tree (for example, `src/lib/axios.ts` → `tests/unit/lib/axios.test.ts`).
- Place integration and E2E suites under `tests/integration/` and `tests/e2e/`, respectively. Add shared fixtures, mocks and setup under `tests/fixtures/`, `tests/mocks/` and `tests/setup/` as needed.
- Import source modules via `@/` or the existing source aliases. Vitest runs unit and integration tests from `tests/`; The opt-in API E2E suite has a separate configuration and requires an authorized development account.
- `pnpm test` runs Vitest; `pnpm test:watch` watches tests. `pnpm typecheck` also checks test TypeScript through `tsconfig.test.json`.
- ESLint rejects test/spec files under `src/`. See `AGENTS.md` for project coding rules.

## Backend integration status

The OpenAPI contract snapshot is copied from the current `gplx-be/docs/openapi.yaml` (API 1.0.0, 98 paths, including document upload/download). The upstream specification now declares `security` at the root. Generated clients are available independently of the demo UI. Set `VITE_API_BASE_URL` to the backend origin (for example `http://127.0.0.1:4000`), not `/api` or `/api/v1`, because generated paths already include the API prefix. Real authentication is enabled by default: `/api/v1/auth/login` via the generated Orval client. Development defaults to `http://127.0.0.1:4000`; production defaults to the same origin. Override `VITE_API_BASE_URL` for another API origin. To opt into isolated mock-only demo access, set `VITE_ENABLE_ADMIN_DEMO=true` in development. Login validates the backend `data.tokens` and `data.user` envelope. Accounts, settings, investors, vehicles, instructors and alerts use real API clients; the other training pages still use mock repositories even after real login. Never enter real student data into mock views.

Access and rotating refresh tokens stay in memory (reload requires login). Access tokens are proactively refreshed near expiry; concurrent 401 responses share a single refresh per session; each failed protected request is replayed at most once. Late responses from a previous login cannot restore its session. A failed refresh clears the session without retrying a potentially consumed token. Generic 403 keeps the session; `PASSWORD_CHANGE_REQUIRED` routes to the password change form. Logout calls the server and clears the local session even on failure. Backend authorization remains authoritative.

`GET /api/v1/auth/me` must succeed before the protected admin pages mount. The query is keyed by session version and refreshed on focus/reconnect and every 60 seconds while mounted. `src/auth/backend-permissions.ts` is a snapshot extracted from the backend Go role and permission definitions (see source hashes in the file). It combines the returned role and known extra permissions for UI affordances only; regenerate the snapshot when backend permissions change. Unknown routes and grants are denied. OWNER is restricted to aggregate preview and profile; scoped INVESTOR/TEACHER/STUDENT accounts have profile-only access until real scoped API screens exist. Generic mock writes are conservatively gated; unsupported workflow writes remain demo-only. Cross-tab events carry account ID and login/logout type only, never credentials. Tokens remain in memory; F5 requires re-login until a server-side HttpOnly refresh cookie contract is implemented.

Query defaults: 60-second freshness, 5-minute garbage collection, reconnect refetch, no focus refetch. Network/5xx queries retry at most twice; 429 queries retry once honoring `Retry-After` up to 30 seconds. Other 4xx and mutations do not retry. Successful business writes through Axios invalidate real API queries (active refetch, inactive stale); auth and preview imports are excluded. The demo snapshot cache remains separate.

### Generate API clients

```bash
pnpm gen:api
pnpm typecheck
```

Orval defaults to `docs/openapi.yaml`, generates React Query hooks by tag in `src/api/endpoints/` and DTO types in `src/api/models/`, and uses `src/api/mutator/custom-instance.ts` for Axios requests. Responses retain the backend envelope (`data` and optional `meta`); do not unwrap globally. Generated files must not be edited manually.

When the backend contract changes, copy the updated `gplx-be/docs/openapi.yaml` into `docs/openapi.yaml`, ensure `security` is at the root, then regenerate and typecheck. Optionally set `OPENAPI_SPEC` to another local specification path or URL; commit the updated snapshot with generated changes for reproducible generation. The existing auth adapter and mock repositories are not connected by generation alone.

## Deployment

After generating and committing the npm lockfile:

```bash
docker build --build-arg VITE_API_BASE_URL=https://api.example.invalid --build-arg VITE_AUTH_LOGIN_PATH=/api/v1/auth/login -t dtlx360-fe .
docker run --rm -p 8080:80 dtlx360-fe
```

Replace the sample URL and path with real configuration. Vite environment variables are public and embedded at build time. Never store secrets in them. For same-origin API requests, configure the upstream gateway to route /api to the backend; the provided Nginx serves only static SPA assets and returns 404 for API requests it receives.

Production deployment requires separate environment configuration and acceptance of the remaining mock-backed modules.

## SEO production

Set `VITE_SITE_URL` to the verified public HTTPS origin in the production build environment (not localhost, no subpath). Example: `VITE_SITE_URL=https://dtlx.example.com` is illustrative only. Optional `VITE_GOOGLE_SITE_VERIFICATION` accepts the verification token from the Search Console HTML tag. Docker accepts both as build arguments. Rebuild when these values change. Development and builds without a valid origin emit noindex and a restrictive robots.txt, and do not generate a sitemap.

A configured production build emits absolute canonical, Open Graph and Twitter metadata, JSON-LD, robots.txt and sitemap.xml. The sitemap contains only `/`, because the existing learning sections use component state rather than independent URLs. Nginx sends X-Robots-Tag on all non-home page requests; React also updates metadata on navigation. Admin, login, preview and errors remain noindex; this does not replace authentication. The legacy /practice URL redirects to /.

After deployment, verify the homepage HTML and HTTP headers, robots.txt, sitemap.xml, social preview and favicon, then verify the domain and submit sitemap.xml in Google Search Console. No claim of indexing or ranking is made until the production site is verified. Do not deploy an unconfigured build expecting public indexing.