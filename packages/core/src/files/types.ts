export interface PathResolver {
	isSourcePath: (path: string) => boolean;
	isLocalesPath: (path: string) => boolean;
	toPath: (fromPath: string, toLang: string) => string;
	sourcePattern: string;
	localesPattern: string;
}
