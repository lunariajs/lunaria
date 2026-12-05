---
"@lunariajs/core": patch
---

Fixes external repositories ignoring `repository.branch`, and their builds failing after a force push or a change made in the clone. If the branch of your external repository isn't `main`, set `repository.branch` to it.
