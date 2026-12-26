---
"@lunariajs/core": major
---

Renames the `LunariaOpts`, `Dashboard` and `DashboardUserConfig` types.

```diff
- import type { Dashboard, DashboardUserConfig, LunariaOpts } from '@lunariajs/core';
+ import type { DashboardOptions, DashboardUserOptions, LunariaOptions } from '@lunariajs/core';
```
