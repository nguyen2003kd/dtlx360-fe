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

| Command | Purpose |
| --- | --- |
| npm run dev | Vite development server |
| npm run build | TypeScript check + production bundle |
| npm run preview | Preview production bundle |
| npm run typecheck | TypeScript validation |
| npm run lint | ESLint |
| npm run format | Prettier |
| npm run test | Vitest |
| npm run gen:api | Generate React Query API client from OpenAPI |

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

## Backend integration status

The API contract is not yet confirmed. Set `VITE_API_BASE_URL` and `VITE_AUTH_LOGIN_PATH` after confirming the backend. The login adapter currently expects a provisional response shape `{ accessToken: string, user?: { id: string, name: string } }`; adjust it to the actual contract before integration. No demo credentials or fake authenticated session are provided. Login is disabled when the endpoint is not configured.

The access token is held in memory only; reloading requires re-authentication until a real session/refresh mechanism is integrated. A 401 clears the local session and query cache. Logout is local only until a server logout endpoint is available. Backend authorization is mandatory for protected operations; CASL is intentionally not installed.

Configure `OPENAPI_SPEC` with a local path or URL before running Orval. Generated files should be reviewed against the actual specification.

## Deployment

After generating and committing the npm lockfile:

```bash
docker build --build-arg VITE_API_BASE_URL=https://api.example.invalid --build-arg VITE_AUTH_LOGIN_PATH=/actual-login-path -t dtlx360-fe .
docker run --rm -p 8080:80 dtlx360-fe
```

Replace the sample URL and path with real configuration. Vite environment variables are public and embedded at build time. Never store secrets in them. For same-origin API requests, configure the upstream gateway to route /api to the backend; the provided Nginx serves only static SPA assets and returns 404 for API requests it receives.

No business modules, real API integration or CI/CD environment configuration are assumed in this scaffold.

