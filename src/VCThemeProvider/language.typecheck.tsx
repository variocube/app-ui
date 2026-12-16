/**
 * Compile-time rules of the language types, checked by `npm run typecheck` (CI). Not a spec: spec files are excluded
 * from `tsc`, and Vitest does not type-check, so a `@ts-expect-error` there would be checked by nothing. Not emitted
 * or published either (excluded in tsconfig.json). A line that stops failing is an error: the rule broke.
 */
import * as React from "react";
import {VCLanguage, VCLanguageTag} from "./language";
import {VCThemeProvider} from "./VCThemeProvider";

// An app's own languages must all be mapped by app-ui.
export const supported = ["de", "en", "fr", "el"] as const satisfies readonly VCLanguageTag[];
export const regional = ["de-CH", "fr-BE"] as const satisfies readonly VCLanguageTag[];

// @ts-expect-error "xx" is not mapped: adding a language app-ui lacks must not compile.
export const unmapped = ["de", "xx"] as const satisfies readonly VCLanguageTag[];

export const accepted: VCLanguage = "de";

// @ts-expect-error a regional tag is a tag, not a language of the table.
export const notALanguage: VCLanguage = "de-CH";

declare const plain: string;
declare const appLanguage: "de" | "xx";
declare const mapped: "de" | "en-GB";

export const elements = [
	<VCThemeProvider language="de" />,
	<VCThemeProvider language="de-CH" />,
	<VCThemeProvider language={mapped} />,
	<VCThemeProvider />,
	// @ts-expect-error not in the table
	<VCThemeProvider language="xx" />,
	// @ts-expect-error a plain string is not a mapped language
	<VCThemeProvider language={plain} />,
	// @ts-expect-error an app's language union with an unmapped member
	<VCThemeProvider language={appLanguage} />,
];

// The recipe of the README, compiled: an app narrows the loaded language (a string) with its own list.
const LANGUAGES = ["de", "en", "fr", "el"] as const satisfies readonly VCLanguageTag[];
const isAppLanguage = (language: string): language is typeof LANGUAGES[number] =>
	(LANGUAGES as readonly string[]).includes(language);

export function Themed({language}: { language: string }) {
	return <VCThemeProvider language={isAppLanguage(language) ? language : undefined} />;
}
