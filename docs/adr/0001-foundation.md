# 0001 — Foundation and validation boundaries

Accepted direction: independent repository, modular monolith; TypeScript-first, Bun/Hono/Zod, React/Vite, PostgreSQL/Drizzle, HTTP/SSE. MUI is a visual prototype candidate. Python/Go/Rust may be introduced for demonstrated benefit. No mandatory v1 migration.

Core application owns domain state and access policies. Reuse mature Agent harnesses via adapters; OMP/Pi/Codex are candidates, not selected dependencies. Model providers are replaceable. Public Web access and optional authorized local execution are complementary. Multi-user deployment requires authentication and isolation before exposure.

Phase 0 tests assumptions using multiple domains and actual workflows. Evaluate public acquisition, authorized local reading, model/tool capability, domain invariants, reference-driven UI and full-flow user tasks. Use authority-backed facts, independent labeling, fixed evidence versions, held-out cases and browser E2E; distinguish live evaluation from replay. Prefer measured outcomes to framework claims. Specific implementation choices remain revisable based on evidence.
