import type { File } from '../config/types.ts';
import type { KeyPath } from '../dictionaries/types.ts';
import type { FileGitData } from '../git/types.ts';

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
