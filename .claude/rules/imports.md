# Import conventions

- This project uses ESM (`"type": "module"`). All relative imports MUST use `.js` extensions, even for TypeScript files: `import { foo } from './bar.js'`.
- Never use `.ts` extensions in import paths.
- Use `type` imports for type-only usage: `import type { Step } from '../core/types.js'`.
