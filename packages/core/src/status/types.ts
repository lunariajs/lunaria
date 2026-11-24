import type {
	DictionaryFileEntry,
	EntryFileType,
	File,
	UniversalFileEntry,
} from '../config/types.ts';
import type { diffSource } from './diff.ts';

export type Dictionary = {
	[k: string]: string | Dictionary;
};

export type KeyPath = string[];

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
	latestTrackedCommit: Commit;
};

type MissingStatus = 'missing';
type OutdatedStatus = 'outdated';
type UpToDateStatus = 'up-to-date';
type FileStatus = MissingStatus | OutdatedStatus | UpToDateStatus;

type BaseLocalizationEntry = {
	lang: string;
	path: string;
	status: FileStatus;
};

type MissingLocalizationEntry = BaseLocalizationEntry & { status: MissingStatus };

type ExistingLocalizationEntry = BaseLocalizationEntry & {
	type: EntryFileType;
	git: FileGitData;
	status: OutdatedStatus | UpToDateStatus;
	contents: string;
};

type UniversalLocalizationEntry = ExistingLocalizationEntry & {
	type: UniversalFileEntry;
};

type DictionaryLocalizationEntry = ExistingLocalizationEntry & {
	type: DictionaryFileEntry;
	missingKeys: KeyPath[];
};

export type StatusLocalizationEntry<T extends EntryFileType = EntryFileType> =
	| MissingLocalizationEntry
	| (T extends 'dictionary' ? DictionaryLocalizationEntry : UniversalLocalizationEntry);

export type StatusEntry<T extends EntryFileType = EntryFileType> = File & {
	source: {
		path: string;
		lang: string;
		git: FileGitData;
		contents: string;
	};
	localizations: StatusLocalizationEntry<T>[];
};

export type LunariaStatus = StatusEntry[];

export interface SourceChanges {
	/** Since the localization was last updated, latest first. */
	commits: readonly { commit: Commit; tracked: boolean }[];
	/** Only for an outdated localization, when Git has both versions. */
	diff: ReturnType<typeof diffSource> | undefined;
}
