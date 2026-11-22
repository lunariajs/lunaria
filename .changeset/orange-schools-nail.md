---
"@lunariajs/core": patch
---

Fixes dictionary keys named like built-in object properties, such as `constructor`, being reported as missing when a `merge` base locale has them.
