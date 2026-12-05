import type { File } from '../config/types.ts';
import type { KeyPath } from '../dictionaries/types.ts';
import type { diffSource } from './diff.ts';

/** Frozen, since histories share it. */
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
	/** The latest commit that Lunaria tracks, or `latestCommit` when all of them are ignored. */
	latestTrackedCommit: Commit;
};

export type StatusLocalizationEntry =
	| { lang: string; path: string; status: 'missing' }
	| {
			lang: string;
			path: string;
			status: 'outdated' | 'up-to-date';
			type: 'universal';
			git: FileGitData;
			contents: string;
	  }
	| {
			lang: string;
			path: string;
			status: 'outdated' | 'up-to-date';
			type: 'dictionary';
			git: FileGitData;
			contents: string;
			missingKeys: KeyPath[];
			/** Keys whose text wasn't updated since their source text last changed. */
			outdatedKeys: KeyPath[];
	  };

export type StatusEntry = File & {
	source: {
		path: string;
		lang: string;
		git: FileGitData;
		contents: string;
	};
	localizations: StatusLocalizationEntry[];
};

export type LunariaStatus = StatusEntry[];

export interface SourceChanges {
	/** Since the localization was last updated, latest first. */
	commits: readonly { commit: Commit; tracked: boolean }[];
	/** Only for an outdated localization, when Git has both versions. */
	diff: ReturnType<typeof diffSource> | undefined;
}
