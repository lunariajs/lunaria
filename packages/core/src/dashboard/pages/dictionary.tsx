import { allFormats, findFormat } from '../../dictionaries/dictionaries.ts';
import { createTranslator } from '../../i18n/format.ts';
import { ActionBar } from '../components/actionbar.tsx';
import { Icon, StatusIcon } from '../components/icons.tsx';
import { ProgressBar } from '../components/progress.tsx';
import { Toolbar } from '../components/toolbar.tsx';
import { textDirection } from '../data/pages.ts';
import type { DictionaryPage, PartContext } from '../types.ts';
import { SourceLinks } from './file.tsx';

export function dictionaryTitle({
	page: {
		file: { entry, localization, path },
		keys,
	},
	options,
	links,
	hosting,
}: PartContext<DictionaryPage>) {
	const { t } = createTranslator(options.ui);

	// Optional keys don't count toward progress, as nothing requires them.
	const required = keys.filter(({ optional }) => !optional);
	const counts = {
		upToDate: required.filter(({ status }) => status === 'up-to-date').length,
		outdated: required.filter(({ status }) => status === 'outdated').length,
		missing: required.filter(({ status }) => status === 'missing').length,
		total: required.length,
	};

	return (
		<section class="ln-section">
			<div class="ln-row">
				<h1 class="ln-h1 ln-mono">
					<bdi>{path}</bdi>
				</h1>
				<span class={`ln-pill ln-pill-${localization.status}`}>
					<Icon
						name={`status-${localization.status}`}
						class={`ln-i-sm ln-c-${localization.status}`}
					/>
					{t(`status.${localization.status}`)}
				</span>
			</div>
			<div class="ln-row" style="align-items: flex-end;">
				<div class="ln-stack" style="flex: 1 1 420px; max-width: 560px;">
					<ProgressBar counts={counts} label={t('locale.barLabel', counts)} large />
					<p class="ln-muted ln-body-sm num">{t('locale.summary', counts)}</p>
				</div>
				<div class="ln-spacer" />
				<SourceLinks
					file={{ entry, localization }}
					links={links}
					hosting={hosting}
					options={options}
				/>
			</div>
		</section>
	);
}

export function keysTable({
	config,
	page: {
		locale,
		file: { entry, localization },
		keys,
		extraTexts,
	},
	options,
	links,
	hosting,
}: PartContext<DictionaryPage>) {
	const { t } = createTranslator(options.ui);
	const format = findFormat(localization.path, config.dictionary.formats);
	// Imported by the page's script, from the same folder.
	const writer =
		format?.serialize && `./format-${allFormats(config.dictionary.formats).indexOf(format)}.js`;
	const isNew = localization.status === 'missing';

	// A text can start with a placeholder, which would give the wrong direction.
	const sourceDir = textDirection(config.sourceLocale.lang);

	// Dictionaries keyed by their source text don't need a key column.
	const keyedBySource = keys.every(({ key, source }) => key.length === 1 && key[0] === source);
	const optionalTag = <span class="ln-pill ln-pill-quiet">{t('keys.optional')}</span>;

	const placeholderPattern = new RegExp(
		options.placeholders.source,
		`${options.placeholders.flags.replace('g', '')}g`,
	);

	return (
		<section
			aria-labelledby="keys-h"
			class="ln-section"
			data-file={localization.path}
			data-lang={locale.lang}
			data-format={writer}
		>
			<h2 id="keys-h" class="ln-sr">
				{t('keys.title')}
			</h2>
			<Toolbar
				options={options}
				of="keys"
				total={keys.length}
				statuses={keys.map(({ status }) => status)}
			/>
			{/* Before the keys, which take a while to load. The stylesheet shows it after them. */}
			<ActionBar
				options={options}
				links={links}
				hosting={hosting}
				localization={localization}
				// Only GitHub is known to take a new file's text from the URL.
				prefills={isNew && writer !== undefined && hosting === 'GitHub'}
				hint="send.hintKey"
				blocked="send.blockedKeys"
			/>
			<div class="ln-card" style="overflow: hidden;">
				<div
					class={keyedBySource ? 'ln-kt ln-kt-src' : 'ln-kt'}
					role="table"
					aria-label={t('keys.tableLabel', { locale: locale.label })}
				>
					<div role="row">
						<div role="columnheader" class="ln-kh">
							<span class="ln-sr">{t('files.status')}</span>
						</div>
						{!keyedBySource && (
							<div role="columnheader" class="ln-kh">
								{t('keys.key')}
							</div>
						)}
						<div role="columnheader" class="ln-kh" lang={config.sourceLocale.lang}>
							{config.sourceLocale.label}
						</div>
						<div role="columnheader" class="ln-kh" lang={locale.lang}>
							{locale.label}
						</div>
					</div>
					{[
						// After a group, ungrouped keys would read as part of it.
						...new Set(['', ...keys.map(({ key }) => (key.length > 1 ? key[0] : ''))]),
					].map((group) => (
						<>
							{group && (
								<div role="row" data-group={group}>
									<div role="rowheader" class="ln-kg">
										<bdi>{group}</bdi>
									</div>
								</div>
							)}
							{keys.map(({ key, source, optional, text, previous, status }, index) => {
								if ((key.length > 1 ? key[0] : '') !== group) return undefined;

								const placeholders = [...source.matchAll(placeholderPattern)].filter((match) => {
									const before = source.slice(0, match.index);
									// Inside an odd number of braces, others are the text of a plural form, like `{#
									// file}` in `{count, plural, one {# file} other {# files}}`.
									const isForm = (before.split('{').length - before.split('}').length) % 2 === 1;

									return match[0] && !isForm;
								});

								// Where each text around the placeholders starts.
								const starts = [0, ...placeholders.map((match) => match.index + match[0].length)];
								const sourceText = (
									<bdi dir={sourceDir}>
										{placeholders.flatMap((match, placeholderIndex) => [
											source.slice(starts[placeholderIndex], match.index),
											<bdi class="ln-ph">{match[0]}</bdi>,
										])}
										{source.slice(starts.at(-1))}
									</bdi>
								);

								return (
									<div
										role="row"
										class={optional ? 'ln-opt' : undefined}
										data-in={group}
										data-status={status}
										data-path={`${key.join('.')} ${source}`.toLowerCase()}
									>
										<div role="cell" class="ln-kc ln-ic">
											{status === 'optional' ? (
												<span class="ln-skip" role="img" aria-label={t('keys.optionalMark')} />
											) : (
												<StatusIcon t={t} status={status} class="ln-i" />
											)}
										</div>
										{!keyedBySource && (
											<div role="cell" class="ln-kc">
												<span class="ln-mono ln-key">
													<bdi>
														{key.length > 1 && <span class="ln-subtle">{group}.</span>}
														{key.slice(key.length > 1 ? 1 : 0).join('.')}
													</bdi>
												</span>
												{optional && optionalTag}
											</div>
										)}
										<div
											role="cell"
											class="ln-kc ln-body-sm"
											lang={config.sourceLocale.lang}
											data-source
										>
											{previous === undefined ? (
												<span>{sourceText}</span>
											) : (
												<>
													<span class="ln-chg ln-chg-del">
														<span class="ln-sr">{t('keys.before')}</span>
														<s dir={sourceDir}>{previous}</s>
													</span>
													<span class="ln-chg ln-chg-add">
														<span class="ln-sr">{t('keys.now')}</span>
														{sourceText}
													</span>
												</>
											)}
											{keyedBySource && optional && optionalTag}
										</div>
										<div role="cell" class="ln-kc ln-last">
											<label class="ln-sr" for={`k${index}`}>
												{t('keys.fieldLabel', { locale: locale.label, key: key.join('.') })}
											</label>
											<textarea
												class="ln-field"
												id={`k${index}`}
												lang={locale.lang}
												dir={locale.dir}
												autocapitalize="off"
												autocorrect="off"
												rows={Math.max(
													1,
													Math.ceil(Math.max(text?.length ?? 0, source.length) / 48),
												)}
												data-key={JSON.stringify(key)}
												// Tells an empty text in the file from a key that isn't in it.
												data-has-empty={text === ''}
											>
												{/* Browsers drop a textarea's first line break, so this keeps the text's own. */}
												{'\n'}
												{text}
											</textarea>
											{placeholders.length > 0 && (
												<span id={`kd${index}`} class="ln-warn" style="display:none">
													<Icon name="warning" class="ln-i-sm" />
													<span>
														{t('keys.placeholder', { placeholder: <bdi class="ln-ph" /> })}
													</span>
												</span>
											)}
											<span class="ln-draft" style="display:none">
												<Icon name="pen" class="ln-i-sm" />
												{t('keys.edited')}
											</span>
										</div>
									</div>
								);
							})}
						</>
					))}
					<div role="row" data-empty style="display:none">
						<div role="cell" class="ln-kc" style="grid-column: 1 / -1;">
							<span class="ln-muted">{t('keys.none')}</span>
						</div>
					</div>
				</div>
			</div>
			<textarea
				class="ln-textarea"
				rows="6"
				readonly
				aria-label={t('keys.copyLabel', { hosting })}
				style="display:none"
				data-copy-text
			/>
			{/* For the writer, with the line breaks that browsers give texts. */}
			{writer && (
				<>
					{localization.status !== 'missing' && (
						<JsonScript id="ln-dictionary" value={localization.contents.replaceAll('\r\n', '\n')} />
					)}
					<JsonScript id="ln-source" value={entry.source.contents.replaceAll('\r\n', '\n')} />
					<JsonScript id="ln-extra" value={extraTexts} />
				</>
			)}
		</section>
	);
}

function JsonScript({ id, value }: { id: string; value: unknown }) {
	return (
		<script type="application/json" id={id}>
			{JSON.stringify(value).replaceAll('<', '\\u003c')}
		</script>
	);
}
