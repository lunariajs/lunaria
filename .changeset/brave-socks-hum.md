---
"@lunariajs/core": patch
---

Fixes files that start with a byte order mark. JSON dictionaries with one failed to be read, and files with frontmatter were left out of the status when `tracking.localizableProperty` was set.
