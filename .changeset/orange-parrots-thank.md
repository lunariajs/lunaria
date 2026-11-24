---
"@lunariajs/core": major
---

Removes `lunaria.git.simpleGit`, as Lunaria now runs Git without `simple-git`. Use `lunaria.git.run()` to run Git commands instead.

```diff
- const branches = await lunaria.git.simpleGit.raw(['branch', '--list']);
+ const branches = await lunaria.git.run(['branch', '--list']);
```
