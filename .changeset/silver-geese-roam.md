---
"@lunariajs/core": patch
---

Stops logging an error when `getFileStatus()` gets a file it has no status for. It still returns `undefined`.
