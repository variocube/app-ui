/**
 * @vitest-environment jsdom
 */

import {Autocomplete, TablePagination, TextField, Theme, useTheme} from "@mui/material";
import {
	deDE as coreDeDE,
	elGR,
	enUS as coreEnUS,
	frFR as coreFrFR,
	itIT as coreItIT,
	plPL as corePlPL,
} from "@mui/material/locale";
import {deDE, enUS, frFR, itIT, plPL} from "@mui/x-date-pickers/locales";
import * as React from "react";
import {render, unmountComponentAtNode} from "react-dom";
import {act} from "react-dom/test-utils";
import {afterEach, beforeAll, beforeEach, describe, expect, test} from "vitest";
import {PlainDatePicker} from "../date-pickers";
import {BrandingV2} from "./brandingV2";
import {getVCLocaleOptions, resolveVCLanguage} from "./language";
import {VCThemeProvider, VCThemeProviderProps} from "./VCThemeProvider";

beforeAll(() => {
	window.matchMedia = (query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: () => void 0,
		removeListener: () => void 0,
		addEventListener: () => void 0,
		removeEventListener: () => void 0,
		dispatchEvent: () => false,
	});
});

let container: HTMLDivElement;

beforeEach(() => {
	localStorage.clear();
	container = document.createElement("div");
	document.body.appendChild(container);
});

afterEach(() => {
	unmountComponentAtNode(container);
	container.remove();
});

const BRANDING_V2: BrandingV2 = {
	borderRadius: 8,
	shadows: true,
	outlines: false,
	defaultMode: "light",
	light: {primary: "#003366", secondary: null, background: "#f0f0f0", surface: "#ffffff", logoUrl: null},
	dark: null,
	backgroundImage: null,
};

function Texts() {
	return (
		<>
			<TablePagination component="div" count={0} page={0} rowsPerPage={10} onPageChange={() => {}} />
			<Autocomplete open disablePortal options={[]} renderInput={params => <TextField {...params} />} />
		</>
	);
}

function show(props: VCThemeProviderProps, children: React.ReactNode = <Texts />) {
	act(() => {
		render(<VCThemeProvider {...props}>{children}</VCThemeProvider>, container);
	});
}

describe("resolveVCLanguage / getVCLocaleOptions", () => {
	test("each language maps to its MUI locales, Greek without pickers", () => {
		const options = (tag: string) => getVCLocaleOptions(resolveVCLanguage(tag));
		expect(options("de")).toEqual([coreDeDE, deDE]);
		expect(options("en")).toEqual([coreEnUS, enUS]);
		expect(options("fr")).toEqual([coreFrFR, frFR]);
		expect(options("el")).toEqual([elGR]);
		expect(options("it")).toEqual([coreItIT, itIT]);
		expect(options("pl")).toEqual([corePlPL, plPL]);
	});

	test("the base language selects the row, anything unknown is English", () => {
		expect(resolveVCLanguage("de-CH")).toBe("de");
		expect(resolveVCLanguage("fr-BE-x-y")).toBe("fr");
		for (const unknown of ["xx", "", "constructor", "__proto__", "toString", "hasOwnProperty-x"]) {
			expect(resolveVCLanguage(unknown)).toBe("en");
		}
	});
});

describe("VCThemeProvider language", () => {
	test("MUI texts follow the language, and a change of language relabels them", () => {
		show({language: "de"});
		expect(container.textContent).toContain("Zeilen pro Seite");
		expect(container.textContent).toContain("0–0 von 0");
		expect(container.textContent).toContain("Keine Optionen");

		show({language: "en"});
		expect(container.textContent).toContain("Rows per page");
		expect(container.textContent).toContain("0–0 of 0");
		expect(container.textContent).toContain("No options");
	});

	test("a regional tag uses its base language", () => {
		show({language: "de-CH"});
		expect(container.textContent).toContain("Zeilen pro Seite");
	});

	test("the theme is rebuilt only when the resolved language changes", () => {
		const themes: Theme[] = [];
		function Probe() {
			themes.push(useTheme());
			return null;
		}
		show({language: "de"}, <Probe />);
		show({language: "de-CH"}, <Probe />);
		expect(themes[themes.length - 1]).toBe(themes[0]);
		show({language: "fr"}, <Probe />);
		expect(themes[themes.length - 1]).not.toBe(themes[0]);
	});

	test("themeOptions win over the locale", () => {
		show({
			language: "de",
			themeOptions: {components: {MuiTablePagination: {defaultProps: {labelRowsPerPage: "Mine"}}}},
		});
		expect(container.textContent).toContain("Mine");
		expect(container.textContent).not.toContain("Zeilen pro Seite");
		// The rest of the locale stays: function values survive the merge.
		expect(container.textContent).toContain("0–0 von 0");
	});

	test("branding v2 gets the locale too", () => {
		show({language: "de", brandingV2: BRANDING_V2});
		expect(container.textContent).toContain("Zeilen pro Seite");
	});

	test("the pickers get theirs: German under de, English for Greek", () => {
		const picker = <PlainDatePicker value={null} onChange={() => {}} locale="de" />;
		const label = () => container.querySelector("input[aria-label]")?.getAttribute("aria-label");
		show({language: "de"}, picker);
		expect(label()).toBe("Datum auswählen");
		show({language: "el"}, picker);
		expect(label()).toBe("Choose date");
	});

	test("without a language the theme carries no locale", () => {
		let theme: Theme | undefined;
		function Probe() {
			theme = useTheme();
			return null;
		}
		show({}, <Probe />);
		expect(theme!.components?.MuiTablePagination).toBeUndefined();
		expect(theme!.components?.MuiLocalizationProvider).toBeUndefined();
	});
});
