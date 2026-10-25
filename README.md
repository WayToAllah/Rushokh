# رسوخ — أكاديمية العلم الشرعي

منصة تعليمية متدرجة: مراحل ← مواد ← سلاسل دروس وكتب واختبارات، وانتقال تلقائي وشهادة عند إتمام كل مرحلة.

- المعمارية والقرارات: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- التشغيل على السيرفر والتحويل: [`deploy/README.md`](deploy/README.md)

## Development

Requirements: Node 22.5+, PostgreSQL 16 (databases `rasokh_dev`, `rasokh_test`, `rasokh_e2e`; user `rasokh` / password `rasokh`).

```bash
npm ci
cp .env.example .env          # then adjust if needed
npm run db:migrate && npm run db:seed
npm run dev                    # http://localhost:3000 — owner@rasokh.test / student@rasokh.test, password123
```

| Command | What it does |
|---|---|
| `npm run lint` / `npm run typecheck` | ESLint, TypeScript (with generated route types) |
| `npm test` | Unit + integration tests (Vitest, against `rasokh_test`) |
| `npm run test:e2e` | Production build + Playwright (desktop and mobile), against `rasokh_e2e` |
| `npm run db:generate` | New migration from schema changes (`src/server/db/schema`) — additive changes only |
| `npm run import:legacy -- <file.db> [--commit]` | Import the v1 SQLite data (dry run without `--commit`) |

In development, emails aren't sent: they're printed in the terminal and stored in the `email_log` table.
