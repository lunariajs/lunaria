---
"@lunariajs/core": patch
---

Matches `tracking.ignoredKeywords` as plain text, ignoring case. Previously, they were read as a regular expression, so a keyword with characters like `[` or `.` matched the wrong commits.
