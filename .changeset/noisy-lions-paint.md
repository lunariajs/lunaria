---
"@lunariajs/core": major
---

Simplifies the `dashboard.favicon` option, which now takes a path, a URL or a list of them. Files can be of any image type, and types are read from their extensions.

```diff
  dashboard: {
-   favicon: {
-     external: [{ link: 'https://example.com/favicon.svg', type: 'image/svg+xml' }],
-   },
+   favicon: 'https://example.com/favicon.svg',
  },
```
