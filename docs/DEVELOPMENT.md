# Development

Use Node.js 22 LTS and the pnpm version specified in `package.json`.
Run `pnpm install --frozen-lockfile`, `pnpm check`, and `pnpm test`.
`pnpm run build` writes the frontend and server bundles to `dist/`; it does not
deploy to a portable installation or install runtime dependencies.

Use a separate data directory, database and unused port when testing changes
alongside an existing installation. Back up SQLite using its backup API or
after a clean shutdown. See the [portable guide](../README-PORTABLE.md) for
an isolated read-only preview example.

Packaging scripts require separate, reviewed launcher and runtime inputs.
Do not package a working installation's data, model library or credentials.
