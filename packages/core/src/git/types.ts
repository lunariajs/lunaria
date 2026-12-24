import type { diffSource } from './changes.ts';

export type Commit = {
	readonly author: {
		readonly name: string;
		readonly email: string;
	};
	readonly message: string;
	readonly body: string;
	readonly date: Date;
	readonly hash: string;
	readonly refs: string;
};

export type FileGitData = {
	latestCommit: Commit;
	latestTrackedCommit: Commit;
};

export interface SourceChanges {
	commits: readonly { commit: Commit; tracked: boolean }[];
	diff: ReturnType<typeof diffSource> | undefined;
}
