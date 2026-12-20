export type Dictionary = {
	[k: string]: string | Dictionary;
};

export type KeyPath = string[];

export interface DictionaryFormat {
	name: string;
	/** With the dot, like `'.po'`. */
	extensions: string[];
	parse: (contents: string, path: string) => Dictionary | Promise<Dictionary>;
	/**
	 * Writes the file with the edits made on the dashboard. `contents` is the current file, or
	 * `undefined` for a new one, and `source` is the source's. It runs in the browser, so it can only
	 * use what is in its own body.
	 */
	serialize?: (input: {
		path: string;
		lang: string;
		dictionary: Dictionary;
		contents: string | undefined;
		source: string;
	}) => string;
}
