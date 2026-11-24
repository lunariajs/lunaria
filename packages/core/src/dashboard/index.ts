import { collapsePath } from './data/paths.ts';
import type { DashboardOptions } from './types.ts';

/** Removes the first matching `basesToHide` base from a path, to shorten it the way the dashboard does. */
export function getCollapsedPath(dashboard: DashboardOptions | false, path: string) {
	return collapsePath(path, dashboard ? dashboard.basesToHide : []);
}
