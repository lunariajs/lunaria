---
"@lunariajs/core": major
---

Moves gettext PO and POT dictionaries out of `@lunariajs/core` and into the new `@lunariajs/gettext` package. If you track `.po` or `.pot` files, install it and add it to `dictionary.formats`.

```diff
  // lunaria.config.mjs
  import { defineConfig } from '@lunariajs/core/config';
+ import gettext from '@lunariajs/gettext';

  export default defineConfig({
    // your other options go here...
+   dictionary: { formats: [gettext()] },
  });
```
