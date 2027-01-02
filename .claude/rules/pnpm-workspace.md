---
paths:
  - '**/package.json'
  - 'pnpm-workspace.yaml'
  - 'pnpm-lock.yaml'
---

# pnpm workspace / lockfile

- **After adding a workspace package or changing any dependency, run `pnpm install --frozen-lockfile --lockfile-only` before finishing** - it is exactly what CI's `setup-node-pnpm` runs. `pnpm install --lockfile-only` alone is not enough proof.
- **A workspace package with no `dependencies`/`devDependencies` gets no importer in `pnpm-lock.yaml`** (pnpm 12 omits it), yet `--frozen-lockfile` fails with `ERR_PNPM_PACKAGE_MANAGER_NO_IMPORTER` and breaks every CI job. Fix: add `  packages/<name>: {}` to the lockfile `importers` (alphabetical), or give the package a real devDependency (e.g. `typescript: 'catalog:'`). Hit by `packages/graphql`.
- Commit `pnpm-lock.yaml` together with the `package.json` change.
- **A new workspace package, or an app that should follow the import borders** goes into the `lint:arch` script (root `package.json`) and, for a new app, `APP_PACKAGES` in `.dependency-cruiser.mjs`.
- **New framework, major library, or workspace app ⇒ invoke the `new-technology` skill before finishing** (checks the vendor's agent skills / MCP server, records the verdict in `docs/vendored-skills.md`). A patch/minor bump of something already checked does not need it.
