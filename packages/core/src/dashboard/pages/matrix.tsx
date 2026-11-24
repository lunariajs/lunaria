import type { LunariaConfig } from '../../config/types.ts';
import { createTranslator } from '../../i18n/format.ts';
import type { StatusEntry } from '../../status/types.ts';
import { Icon } from '../components/icons.tsx';
import { SortIcons } from '../components/sort-header.tsx';
import { Toolbar } from '../components/toolbar.tsx';
import { textDirection } from '../data/pages.ts';
import { collapsePath, groupByFolder, patternName, topFolder } from '../data/paths.ts';
import { html } from '../html.ts';
import type { DictionaryKey, OverviewPage, PartContext } from '../types.ts';

type Context = PartContext<OverviewPage>;
type Locale = LunariaConfig['locales'][number];
type Translate = ReturnType<typeof createTranslator>['t'];

type MatrixFile = {
	entry: StatusEntry;
	/** Only for a dictionary, by `lang`. */
	keys: OverviewPage['dictionaryKeys'][string] | undefined;
	path: string;
	folder: string;
};

export function filesMatrix(context: Context) {
	const { config, status, page, options } = context;
	const { t } = createTranslator(options.ui);

	const files = status.map((entry): MatrixFile => {
		const path = collapsePath(
			// A dictionary has a file per locale, so its row is named by their pattern.
			entry.type === 'dictionary'
				? patternName(
						entry.source.path,
						entry.localizations.map((localization) => localization.path),
					)
				: entry.source.path,
			options.basesToHide,
		);

		return {
			entry,
			keys: page.dictionaryKeys[entry.source.path],
			path,
			folder: topFolder(path),
		};
	});

	return (
		<section aria-labelledby="files-h" class="ln-section">
			<h2 id="files-h" class="ln-h2">
				{t('files.title')}
			</h2>
			<Toolbar options={options} of="files" total={files.length} />
			<div class="ln-mx-wrap" role="region" aria-label={t('matrix.region')}>
				<div
					class="ln-mx"
					role="grid"
					aria-label={t('matrix.label')}
					style={`--ln-mx-cols: ${config.locales.length};`}
					data-sort-name={t('matrix.sortName')}
					data-sort-outdated={t('matrix.sortOutdated')}
					data-sort-locale={t('matrix.sortLocale', { locale: '{locale}' })}
					data-sort-name-label={t('matrix.sortNameLabel')}
					data-sort-outdated-label={t('matrix.sortOutdatedLabel')}
					data-sort-by={t('matrix.sortBy', { locale: '{locale}', lang: '{lang}' })}
					data-sorted-by={t('matrix.sortedBy', { locale: '{locale}', lang: '{lang}' })}
				>
					<div role="row">
						<div role="columnheader" class="ln-mx-h ln-first" aria-sort="ascending">
							<button
								class="ln-sort"
								type="button"
								aria-label={t('matrix.sortNameLabel')}
								data-c="0"
							>
								{t('files.file')}
								<SortIcons />
							</button>
							<span class="ln-meta">{t('matrix.sortName')}</span>
						</div>
						{config.locales.map(({ lang, label }, column) => (
							<div role="columnheader" class="ln-mx-h" aria-sort="none">
								<button
									class="ln-sort"
									type="button"
									aria-label={t('matrix.sortBy', { locale: label, lang })}
									title={label}
									data-c={column + 1}
									data-by={lang}
								>
									<span class="ln-mono">{lang}</span>
									<SortIcons />
								</button>
							</div>
						))}
					</div>
					{groupByFolder(files, ({ folder }) => folder).map(([folder, rows]) => (
						<>
							{folder !== '.' && (
								<FolderRow t={t} locales={config.locales} folder={folder} files={rows} />
							)}
							{rows.map((file) => (
								<FileRow t={t} context={context} file={file} />
							))}
							<div role="row" data-more={folder} style="display:none">
								<div role="gridcell" class="ln-mx-f ln-mx-wide">
									<button class="ln-btn ln-btn-sm ln-btn-ghost ln-more" type="button" data-c="0" />
								</div>
							</div>
						</>
					))}
					<div role="row" data-empty style="display:none">
						<div role="gridcell" class="ln-mx-f ln-mx-wide">
							<span class="ln-muted">{t('files.none')}</span>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}

function FolderRow({
	t,
	locales,
	folder,
	files,
}: {
	t: Translate;
	locales: Locale[];
	folder: string;
	files: MatrixFile[];
}) {
	return (
		<div role="row" data-folder={folder}>
			<div role="rowheader" class="ln-mx-f ln-mx-g">
				<button class="ln-disclosure" type="button" aria-expanded="true" data-c="0">
					<Icon name="chevron-right" class="ln-i-sm" />
					<span class="ln-mono ln-folder">
						<bdi>{folder}/</bdi>
					</span>
					<span class="ln-meta num">{t('files.count', { count: files.length })}</span>
				</button>
			</div>
			{locales.map(({ lang, label }, column) => {
				const upToDate = files.filter(({ entry }) =>
					entry.localizations.some(
						(localization) => localization.lang === lang && localization.status === 'up-to-date',
					),
				).length;
				const percent = Math.floor((upToDate * 100) / files.length);

				return (
					<div
						role="gridcell"
						class="ln-mx-c ln-mx-g"
						aria-label={t('matrix.folder', { folder, locale: label, percent: `${percent}%` })}
						data-c={column + 1}
					>
						<span
							class={`ln-pct${percent === 100 ? ' ln-pct-full' : percent === 0 ? ' ln-pct-zero' : ''}`}
							aria-hidden="true"
						>
							{percent}%
						</span>
					</div>
				);
			})}
		</div>
	);
}

function FileRow({ t, context, file }: { t: Translate; context: Context; file: MatrixFile }) {
	const { entry, keys, path, folder } = file;
	const { locales } = context.config;
	const name = path.slice(folder === '.' ? 0 : folder.length + 1);
	const sourceKeys = keys && (Object.values(keys)[0] ?? []);

	return (
		<>
			<div
				role="row"
				data-in={folder}
				data-path={path.toLowerCase()}
				data-dictionary={keys && entry.source.path}
			>
				<div role="rowheader" class="ln-mx-f">
					{sourceKeys ? (
						<button class="ln-disclosure ln-mx-dict" type="button" aria-expanded="true" data-c="0">
							<Icon name="chevron-right" class="ln-i-sm" />
							<Icon name="dictionary" class="ln-i ln-subtle" />
							<span class="ln-mono ln-mx-name">
								<bdi>{name}</bdi>
							</span>
							<span class="ln-meta num">{t('keys.count', { count: sourceKeys.length })}</span>
						</button>
					) : (
						<>
							<span class="ln-mx-pad">
								<Icon name="file" class="ln-i ln-subtle" />
							</span>
							<a
								class="ln-quiet ln-mono ln-trunc-start ln-mx-name"
								href={context.links.source(entry.source.path)}
								data-c="0"
							>
								<bdi>{name}</bdi>
							</a>
						</>
					)}
				</div>
				{locales.map((locale, column) => (
					<FileCell t={t} context={context} file={file} locale={locale} column={column + 1} />
				))}
			</div>
			{sourceKeys && (
				<>
					{sourceKeys.map((key, index) => (
						<KeyRow t={t} context={context} file={file} sourceKey={key} index={index} />
					))}
					<div role="row" data-no-keys={entry.source.path} style="display:none">
						<div role="gridcell" class="ln-mx-f ln-mx-k ln-mx-wide">
							<span class="ln-meta">{t('matrix.noKeys')}</span>
						</div>
					</div>
				</>
			)}
		</>
	);
}

function FileCell({
	t,
	context: { links, options, hosting },
	file: { entry, keys, path },
	locale: { lang, label },
	column,
}: {
	t: Translate;
	context: Context;
	file: MatrixFile;
	locale: Locale;
	column: number;
}) {
	const localization = entry.localizations.find((localization) => localization.lang === lang);
	if (!localization) return <div role="gridcell" class="ln-mx-c" />;

	const isMissing = localization.status === 'missing';
	const cellLabel = t(isMissing ? 'matrix.cellCreate' : 'matrix.cellOpen', {
		path: keys ? collapsePath(localization.path, options.basesToHide) : path,
		locale: label,
		status: t(`status.${localization.status}`),
		hosting,
	});

	const count =
		keys?.[lang]?.filter(({ status }) => status === 'missing' || status === 'outdated').length ?? 0;
	const keysToUpdate =
		localization.status === 'outdated' && count > 0 && t('matrix.keysToUpdate', { count });

	return (
		<div role="gridcell" class="ln-mx-c" data-s={localization.status}>
			<a
				class="ln-cell-link"
				href={isMissing ? links.create(localization.path) : links.source(localization.path)}
				aria-label={keysToUpdate ? html`${cellLabel}. ${keysToUpdate}` : cellLabel}
				data-c={column}
			>
				{keysToUpdate ? (
					<span class="ln-mx-mark">
						<StatusMark status={localization.status} />
						<span class="ln-keys num" aria-hidden="true" title={keysToUpdate}>
							{count}
						</span>
					</span>
				) : (
					<StatusMark status={localization.status} />
				)}
			</a>
		</div>
	);
}

function KeyRow({
	t,
	context,
	file,
	sourceKey: { key, source, optional },
	index,
}: {
	t: Translate;
	context: Context;
	file: MatrixFile;
	sourceKey: DictionaryKey;
	index: number;
}) {
	const { sourceLocale, locales } = context.config;

	return (
		<div role="row" data-in={file.folder} data-key-of={file.entry.source.path}>
			<div role="rowheader" class="ln-mx-f ln-mx-k">
				<span class="ln-mono ln-mx-key">
					<bdi>{key.join('.')}</bdi>
				</span>
				<span
					class={`${optional ? 'ln-subtle' : 'ln-muted'} ln-mx-ken`}
					dir={textDirection(sourceLocale.lang)}
				>
					{source}
				</span>
				{optional && <span class="ln-pill ln-pill-quiet">{t('keys.optional')}</span>}
			</div>
			{locales.map((locale, column) => (
				<KeyCell
					t={t}
					context={context}
					file={file}
					localeKey={file.keys?.[locale.lang]?.[index]}
					locale={locale}
					column={column + 1}
				/>
			))}
		</div>
	);
}

function KeyCell({
	t,
	context: { links, options, hosting },
	file: { entry },
	localeKey,
	locale: { lang, label },
	column,
}: {
	t: Translate;
	context: Context;
	file: MatrixFile;
	localeKey: DictionaryKey | undefined;
	locale: Locale;
	column: number;
}) {
	const localization = entry.localizations.find((localization) => localization.lang === lang);
	if (!localization || !localeKey) return <div role="gridcell" class="ln-mx-c ln-mx-kc" />;

	const { key, status } = localeKey;
	const { path } = localization;
	const needsUpdate = status === 'missing' || status === 'outdated';

	let href = needsUpdate ? links.edit(path) : links.source(path);
	if (localization.status === 'missing') href = links.create(path);

	return (
		<div role="gridcell" class="ln-mx-c ln-mx-kc" data-s={status}>
			<a
				class="ln-cell-link"
				href={href}
				aria-label={t(needsUpdate ? 'matrix.keyEdit' : 'matrix.keyOpen', {
					key: key.join('.'),
					path: collapsePath(path, options.basesToHide),
					locale: label,
					status: t(status === 'optional' ? 'keys.optionalMark' : `status.${status}`),
					hosting,
				})}
				data-c={column}
			>
				<StatusMark status={status} />
			</a>
		</div>
	);
}

function StatusMark({ status }: { status: DictionaryKey['status'] }) {
	if (status === 'optional') return <span class="ln-skip" aria-hidden="true" />;
	return <Icon name={`status-${status}`} class={`ln-i ln-c-${status}`} />;
}
