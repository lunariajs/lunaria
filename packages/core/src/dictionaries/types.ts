export type Dictionary = {
	[k: string]: string | Dictionary;
};

export type KeyPath = string[];

export interface DictionaryFormat {
	name: string;
	extensions: string[];
	parse: (contents: string, path: string) => Dictionary | Promise<Dictionary>;
	/** Runs in the browser, so it can't use anything outside of its body. */
	serialize?: (input: {
		path: string;
		lang: string;
		dictionary: Dictionary;
		contents: string | undefined;
		source: string;
	}) => string;
}
