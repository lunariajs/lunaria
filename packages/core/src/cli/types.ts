export type Option = { name: string; description: string };

export type Command = {
	name: string;
	description: string;
	options?: Option[];
	run: (options: CommandOptions) => Promise<void>;
};

export type CommandOptions = {
	config?: string | undefined;
	/** Only for `lunaria preview`. */
	port?: string | undefined;
};
