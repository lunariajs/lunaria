---
"@lunariajs/core": major
---

Removes support for `lunaria.config.cjs` and `lunaria.config.cts`. Rename the file to `lunaria.config.mjs` or `lunaria.config.mts`, and export your configuration as the default export.

```diff
- module.exports = {
+ export default {
    // your options go here...
  };
```
