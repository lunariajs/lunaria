---
"@lunariajs/core": major
---

Replaces the `renderer` option with `dashboard.slots` and `dashboard.overrides`, to add content to the dashboard or replace its parts. `defineRendererConfig()` and the `@lunariajs/core/components` entry point are removed, and `html` now escapes every value that isn't the result of another `html`.
