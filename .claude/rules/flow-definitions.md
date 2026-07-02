# Flow definition files

Flow YAML files in `flows/` define test scenarios. They are parsed with Zod (`FlowDefinitionSchema` in `src/core/types.ts`).

- Step `target` values are natural language descriptions, not CSS selectors. The planner resolves them.
- Mark revenue-critical steps with `critical: true` — the agent stops the flow on failure.
- `preconditions` declare required state (products, users). `postconditions` declare expected outcomes.
- Available actions: navigate, click, fill, select, hover, scroll, verify_text, verify_element, verify_url, wait, screenshot.
