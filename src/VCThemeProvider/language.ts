import type {ThemeOptions} from "@mui/material";
import {
	deDE as coreDeDE,
	elGR,
	enUS as coreEnUS,
	frFR as coreFrFR,
	itIT as coreItIT,
	plPL as corePlPL,
} from "@mui/material/locale";
import {deDE, enUS, frFR, itIT, plPL} from "@mui/x-date-pickers/locales";

interface LanguageLocales {
	/** MUI's core locale: pagination, Autocomplete, … */
	core: object;
	/** MUI X's date picker locale; none where MUI X has no such language (the pickers stay English). */
	pickers?: object;
}

/** A row of the table. A function, so the emitted declaration stays small instead of inlining MUI's locale types. */
function locales(core: object, pickers?: object): LanguageLocales {
	return {core, pickers};
}

/**
 * The languages with MUI texts. Static imports on purpose: MUI ships all core locales in one module, so loading on
 * demand would load all of them; this way the bundler keeps only the mapped ones. Adding a language is one row.
 */
const LOCALES = {
	de: locales(coreDeDE, deDE),
	en: locales(coreEnUS, enUS),
	fr: locales(coreFrFR, frFR),
	el: locales(elGR),
	it: locales(coreItIT, itIT),
	pl: locales(corePlPL, plPL),
};

/** A language app-ui maps to MUI's locales. */
export type VCLanguage = keyof typeof LOCALES;

/** A language or a regional variant of it (`de`, `de-CH`). */
export type VCLanguageTag = VCLanguage | `${VCLanguage}-${string}`;

const FALLBACK: VCLanguage = "en";

/**
 * The mapped language of a tag: the part before the first `-`. Anything not in the table, which only a cast lets
 * through, is English.
 */
export function resolveVCLanguage(tag: string): VCLanguage {
	const base = tag.split("-")[0];
	return Object.prototype.hasOwnProperty.call(LOCALES, base) ? base as VCLanguage : FALLBACK;
}

/** The MUI locale theme options of a language: core, then pickers. */
export function getVCLocaleOptions(language: VCLanguage): readonly ThemeOptions[] {
	const {core, pickers} = LOCALES[language];
	return (pickers ? [core, pickers] : [core]) as ThemeOptions[];
}
