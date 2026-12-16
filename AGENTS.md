# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

`@variocube/app-ui` is a React/TypeScript component library providing common UI components for Variocube applications. It's published as an npm package with Material-UI 5.x as the foundation.

**Key characteristics:**

- React 17.x based component library
- TypeScript with strict mode enabled
- Material-UI (MUI) 5.x peer dependency
- Emotion for CSS-in-JS styling
- Published as ESM module with TypeScript definitions

## Development Commands

```bash
# Development server (Vite dev server on port 3000 with TypeScript type-checking)
npm run dev

# Build the library (TypeScript compilation to esm/)
npm run build

# Run tests (Vitest)
npm test

# Check the compile-time rules in *.typecheck.tsx files (spec files are not type-checked)
npm run typecheck

# Build demo site (Vite production build)
npm run build:demo

# Clean build output
npm run clean

# Format code (dprint)
npx dprint fmt
```

## Local Development and Testing

To test changes locally in a consumer project:

1. In this project: `npm pack` (creates a `.tgz` file matching the current version)
2. In consumer project: `npm install ../app-ui/variocube-app-ui-<version>.tgz`

Live demo: https://variocube.github.io/app-ui

## Architecture

### Component Library Structure

The library follows a flat module structure with categorical organization:

- **Core Infrastructure**: `VCThemeProvider`, `AppShell`, `layout`, `storage`
- **Data Display**: `data-table`, `content-table`, `filter`, `tabs`, `list`
- **Forms & Input**: `forms`, `Input/*` (TextField, NumberField, CodeField, Select, Checkbox, etc.)
- **Interactions**: `confirm/*` (ConfirmButton, ConfirmDialog, ConfirmMenuItem)
- **Utilities**: `fetch`, `localization`, `formats`, `temporal`, `utils`
- **UI Components**: `logo`, `icons`, `country`, `help`, `code`, `ErrorAlert`

All exports are available from the main entry point (`src/index.ts`) for tree-shaking.

### Key Architectural Patterns

#### 1. Context + Hooks Pattern

Global state managed through React Context with custom hooks:

- **VCThemeProvider**: Theme mode (light/dark), custom branding, palette context
  - Hook: `usePaletteMode()`, `useCustomLogo()`
- **LocalizationProvider**: i18n with typed translation objects
  - Hook: `useLocalization()`
- **LayoutProvider**: Page title and app name management
  - Hook: `useLayoutContext()`

#### 2. Factory Pattern

Configuration-based factory functions for creating instances:

- **`createApiFetcher(baseUrl, baseHeaders, baseHeadersModifier?)`**: Returns API client with methods: `fetch`, `fetchJson`, `get`, `post`, `put`, `patch`, `del`
  - Handles error parsing, query strings, file uploads
  - Supports RFC 7807 Problem JSON format
- **`createLocalizationContext(options)`**: Returns `LocalizationProvider`, `StorageLocalizationProvider`, `useLocalization`
  - Deep TypeScript typing for translation objects
  - Mustache template interpolation
  - Storage-backed language persistence

#### 3. Storage Abstraction

Global singleton `storage` wrapper:

- Auto-detects available storage: localStorage → sessionStorage → MemoryStorage
- Event listener pattern for cross-tab synchronization
- React hook: `useStorage<T>(key, defaultValue, storageType?)` (plus `useLocalStorage`/`useSessionStorage`)
- Change listeners for reactive updates

The setter returned by `useStorage` takes a value **or an updater** (`StorageSetter<T>` /
`StorageUpdater<T>`):

```ts
const [pageable, setPageable] = useStorage("Deliveries", {pageIndex: 0});
setPageable(previous => ({...previous, pageIndex: previous.pageIndex + 1}));
```

An updater is applied to the **currently persisted** value, not to the one captured in the caller's
render closure, so concurrent writers don't overwrite each other. The hook re-reads when its `key` or
`storageType` changes, and persists every written value — including one that equals the default value,
because writing is how a consumer states a choice, and that must not be indistinguishable from never
having chosen (a later change of the default would otherwise silently overrule it).

The default value is resolved on every read instead of being captured at mount, so a changed default
takes effect while nothing is persisted. Keep it stable or memoized: one rebuilt with fresh content on
every render (a timestamp, a generated id) makes the returned value change with it until something is
written.

#### 4. Data Table State

`useDataTableStorage(key, options?)` persists paging and sorting of a `DataTable`
(`UseDataTableStorageResult`), `useDataTableColumnStorage(key, availableColumns)` the visible columns.

Pass the **available** columns (not only the visible ones) to guard against a stale sort:

```ts
const storage = useDataTableStorage("Deliveries", {defaults: {pageSize: 25}, columns: availableColumns});
```

A persisted `sortField` that no sortable column matches is then hidden from the returned state, so it
never reaches a query — a column that stops being `sortable` would otherwise keep breaking the
server-side query for everyone who ever sorted by it (see issue #84). The persisted value is not
modified to hide it: a column list can be incomplete (not resolved yet, or filtered by permissions), so
the sort is only suppressed and returns as soon as its column does — unless the user sorts in the
meantime, which replaces it like any other sort.

A `sortField` given through `defaults` is exempt from the rule, for the returned state and for clicks
alike: it states how the initial query is sorted and may name a display-only column or a field with no
column at all, and a header the table shows as sorted must stay clickable. It is also what a hidden
field falls back to, so the query keeps the baseline the consumer declared instead of going out
unsorted.

Three trade-offs:

- A truly dead `sortField` stays in browser storage, where code reading that key *without* passing
  `columns` still sees it.
- A column list that does not match what the `DataTable` renders turns clicks on the headers it does not
  know about into logged no-ops — which is what a consumer passing the *visible* columns will hit. Only
  the header of `defaults.sortField` is exempt.
- A list that starts out empty hides the sort field until it resolves, so the first query goes out
  unsorted — one request more than a list built synchronously. Note that omitting `columns` and passing
  `[]` are opposites — without columns anything is handed out, an empty list matches nothing — so
  `{columns: query.data?.available}` is unguarded while it loads.

**The page index is reset by whoever owns the sort state, not by the `DataTable`.** `onSort` of
`useDataTableStorage` writes `pageIndex: 0` together with a new sort field, in one update, and keeps the
page for a direction-only toggle. A consumer keeping the sort in its own state or in the URL does the
same in its own handler:

```ts
function handleSort(field: string) {
	if (field == sortField) {
		setSortDirection(previous => previous == "asc" ? "desc" : "asc");
	} else {
		setSortField(field);
		setSortDirection("asc");
		setPageIndex(0); // the rows are re-ordered, so the page has lost its meaning
	}
}
```

`DataTable` reporting that page change itself would be a second write in the same tick as the sort, and
would overwrite a handler that spreads the same state (`setState({...state, ...})`, or react-router's
`setSearchParams({...params, ...})`). It also could not tell a click from `useDataTableStorage`
revealing a sort field it had been hiding, which would cost the user a page they never left.

Three consequences worth knowing: nothing resets the page when the sort field merely appears or
disappears — that is what hiding and revealing look like; nothing resets it for a sort that does not go
through `onSort` either, so binding `defaults.sortField` to a saved view or a URL parameter changes the
shown sort but keeps the page, because that is indistinguishable from a hidden field being revealed; and
a column selection emptied through `useDataTableColumnStorage` stays empty rather than reverting to the
default columns.

#### 5. Wrapper Components

Many Input components wrap MUI components with enhancements:

- `TextField`: Custom validation, lazy validation (after first interaction)
- `Select`, `Checkbox`, `Switch`, `RadioGroup`: Type-safe MUI wrappers
- `Confirm*` components: Wrap Button/IconButton/MenuItem with confirmation dialogs
- `CodeField`: access code entry for touch terminals (kiosks), a MUI `TextField` with an on-screen keypad. Demo page:
  `demo/code-field/`. Design decisions worth knowing before changing it:
  - It is controlled and does not check codes: the app disables it while checking and sets `error`/`helperText`.
    Brute-force protection (lockout after failed attempts) is deliberately the backend's job (issue #92).
  - `keypad="popup"` (default) shows the keypad in a MUI `Popper` below the field, as wide as the field, while the
    field has the focus and is enabled. Escape closes it (without closing an enclosing dialog), a tap into the focused
    field reopens it, taps while disabled are ignored. It stays open on Enter and submit, so it is there for the next
    attempt should a check fail without disabling the field. It only opens when the field really has the focus: a
    hidden field can't take it and would never close the keypad. The `Popper` is anchored to the whole `TextField`,
    so it never covers the helper text (e.g. "Invalid code"), follows the field's width through a `ResizeObserver`
    (Popper itself only reacts to scrolling and window resizes), and is portaled with
    `zIndex.modal + 1`, so it works inside a `Dialog`. Its default `tooltip` role is replaced, because a tooltip
    must not contain buttons. It covers whatever is below the field, so dialogs with actions use `keypad="inline"`,
    which keeps the keypad permanently below the field.
  - Opening on focus is fine for kiosks: their browsers have no OS soft keyboard, and scanners and NFC readers don't
    type into form fields (they arrive as separate events), so nothing else needs the focus.
  - Keypad keys, the reveal toggle and `action` must never take the focus (`preventDefault` on `mousedown`):
    otherwise a tap closes the pop-up, and a hardware keyboard types into nothing. As a fallback, a key tap also
    focuses the field (unless `softKeyboard` is set). A field that had the focus gets it back, and the pop-up
    reopens, when it is enabled again after a check: disabling a focused input blurs it.
  - `action` renders inside the field at the right edge (after the reveal toggle, outside MUI's `InputAdornment`,
    whose height is capped), typically the `type="submit"` button. It fills the field up to its border on the top,
    right and bottom, with square corners on the left; the outline is drawn over it. Those styles use a doubled
    `&&` selector, because a MUI `Button`'s own radius and shadows have the same specificity and are inserted later
    (jsdom ignores specificity, so only a browser can verify this). With `onSubmit` the component
    renders its own `<form>`, so Enter submits natively and does nothing while the submit button is disabled.
    Without `onSubmit`, Enter submits the enclosing form.
  - `status` shows messages like "Checking code…" / "Invalid code" inside the field, laid over the input by a
    custom `inputComponent` that wraps only the input (so it doesn't cover the toggle and the action). Unlike
    `helperText`, it doesn't change the field's height, so the pop-up keypad doesn't jump. The label is forced to
    shrink while a status is shown, and the live region is always rendered, so screen readers announce a status
    that appears; it is also in the input's `aria-describedby`, next to the helper text.
  - `size="large"` scales the field's text by 1.5. MUI's outlined field has no large size and positions the
    label and padding in px, so `LARGE_FIELD_STYLES` adjusts those; the outline's gap for the label follows the
    font size by itself. The keypad keeps its size.
  - Labels default to English and are overridden with `labels`: app-ui ships no translations, and kiosk apps switch
    the language at runtime through their own localization, so a navigator-based default would not follow it.
  - `type="password"` is safe on the kiosk: there is no "Save password?" prompt on either kiosk stack. The current
    stack, Cog (WPE WebKit), has no password manager UI; the legacy Chromium stack disables it by policy
    (`kiosk/chromium/debian/etc/chromium-browser/policies/managed/chrome.json`).

### Provider Chain and Integration

Typical application structure:

```
StorageLocalizationProvider (i18n with persistence; renders no MUI)
└── VCThemeProvider (theme + branding, language={the loaded language, narrowed to the app's own list; README, _Language_})
    └── AppShell (layout structure)
        └── LayoutProvider (page title management)
            └── Your app components
```

### Theming and Branding

`VCThemeProvider` provides:

- Light/dark mode with system preference detection
- Branding v1 (`branding`): custom primary/secondary colors, logos (mode-specific URLs), raw MUI theme options
- Branding v2 (`brandingV2`, wins over v1): a structured theme per mode from Center (variocube/center#518), built by
  the pure `createBrandingV2Theme` in `src/VCThemeProvider/brandingV2.ts`
- Roboto and JetBrains Mono font integration
- Deep MUI theme merging with `deepmerge`
- `language` (`VCLanguageTag`) merges MUI's locale (core, then pickers) between the built theme and `themeOptions`. The
  table in `src/VCThemeProvider/language.ts` is static on purpose: MUI ships all core locales in one module, so lazy
  loading would load all of them (~14 KB gzipped), while static imports let the bundler keep only the mapped ones.
  `VCLanguage` derives from the table, so an app's `satisfies readonly VCLanguageTag[]` fails to compile for a
  language without a row (`language.typecheck.tsx`, run by `npm run typecheck` in the CI build job: spec files are not
  type-checked). The theme memo keys on the resolved language, not the raw tag.

Both versions build on `createVariocubeThemeOptions` (`variocubeTheme.ts`). v1's output must stay unchanged for
existing consumers. The README (_Theming with `VCThemeProvider`_) documents v2: the card vs. floating paper rules,
the mode selection (stored choice → system preference unless `ignoreSystemMode` → `defaultMode`), the anchor helper
and previews. Design decisions worth knowing before changing it:

- Card rules (no shadow without `shadows`, border with `outlines`) apply to a `Paper` of elevation 1..3 only, through
  a `MuiPaper` `styleOverrides.root` function reading `ownerState`. Floating paper (elevation ≥ 4, and the
  `Autocomplete` list, which floats at elevation 1) keeps its shadow and gets the surface composited opaque over the
  page background: a translucent or edgeless menu or dialog is unreadable. `theme.shadows` is untouched, so
  switches and the like keep theirs (buttons: see below). A raised `Card` (elevation 8) gets the card rules back
  through a `MuiCard` override, an inline `Autocomplete` list with elevation 0 stays plain paper, and with outlines
  the `Accordion`'s `::before` divider is hidden (the borders already separate stacked accordions).
- Without shadows, contained buttons, button groups and FABs are flat too (product decision): `disableElevation`
  default props, so an app's `MuiButton` `defaultProps` merge with it, and a `MuiFab` style override, since `Fab` has
  no such prop. Menus, dialogs and popovers keep their shadows.
- A function override (not class selectors) so an app's `sx` or `styled` overrides of a card still win.
- `selectPaletteMode` is used for v1 too, with both modes supported and default `light`, which is exactly v1's old rule.
- `setMode` stores `null` (follow the system again) for v1 when the choice equals the automatic mode, as before; for
  v2 only when it equals a known system preference, so an explicit choice survives a branding with another
  `defaultMode`.

### Temporal

`src/temporal/polyfill.ts` provides the Temporal exports (README, _Temporal_). Design decisions worth knowing before
changing it:

- Native first: the polyfill (`temporal-polyfill`, FullCalendar) is loaded with a dynamic `import()` only when there is
  no spec-current Temporal, so it lands in a chunk of its own that browsers with native Temporal never download.
- A top-level `await` waits for it, so importing modules can use Temporal at module load (no async API, no "not loaded
  yet" state). It requires `target` ES2017 and a bundler supporting top-level await (consumers: README).
- "Spec-current" is checked by `Now.timeZoneId` and `ZonedDateTime#timeZoneId`, not by `globalThis.Temporal` existing:
  Node 24 with `--harmony-temporal` and outdated browser releases have a Temporal without them. For the same reason it
  uses `installImplementation()` of `temporal-polyfill/shim`, which replaces an existing `globalThis.Temporal`, not
  `temporal-polyfill/global`, which keeps it. Pinned by `polyfill.spec.ts`.
- `installImplementation()` also installs a Temporal-aware `Intl.DateTimeFormat`, so `DateTimeFormat` is
  `Intl.DateTimeFormat` in both cases. Types come from `temporal-polyfill` (`import type`), never its runtime.
- Per spec, `Intl.DateTimeFormat` throws for a `ZonedDateTime`. `TemporalFormat` and `TemporalRangeFormat` keep
  accepting one (`useTemporalFormatOptions`): they format its instant in its own time zone (or the `timeZone` prop),
  with 0.4's default fields plus the zone name when neither `dateStyle` nor `timeStyle` is set, which reproduces the
  output of `@js-temporal/polyfill` 0.4.
- `Duration.total()` with a calendar unit (years, months, weeks) needs `relativeTo`: the date pickers' `getDiff` passes
  its value; for `PlainTime` calendar units are 0.
- Tests run on Vitest rather than Jest because the top-level await needs an ESM test runner; Jest only supports it
  with `--experimental-vm-modules`.

### Type-Safe Localization

The localization system uses recursive TypeScript types for deep object navigation:

- Translation objects with nested structure
- Dot-notation access (e.g., `t("common.actions.save")`)
- Mustache template parameters
- Context-based language switching with storage persistence

### API Communication

`createApiFetcher` factory creates type-safe API clients:

- Base URL and headers configuration
- Request builders: `createJsonRequest(method, body)`
- Query string builder: `createQueryString(...args)`
- Error parsing with Problem JSON support
- File upload with multipart/form-data

## Testing

**Framework:** Vitest (`vitest.config.ts`, separate from the demo's `vite.config.ts`)
**Default environment:** Node (some tests override to jsdom via a `/** @vitest-environment jsdom */` docblock)
**Node version:** 24 (specified in `.nvmrc`); CI also runs the tests on Node 26
**Test files:** Located alongside source files with a `.spec.ts` / `.spec.tsx` extension. They import `describe`,
`test`, `expect`, `vi`, … from `"vitest"` explicitly (no globals).

```bash
# Run all tests
npm test

# Compile-time rules (@ts-expect-error cases of *.typecheck.tsx)
npm run typecheck

# Run specific test
npx vitest run src/fetch.spec.ts

# Run the tests on Node 26 (native Temporal)
nvm exec 26 npm test
```

Node 24 has no Temporal, so the tests run against `temporal-polyfill`; Node 26 has a native, spec-current Temporal
with the same ICU (78.3). Both must pass with the same expected strings, so CI runs the tests on both.

### Node Version Considerations

Each Node version ships its own ICU (International Components for Unicode) data, which affects date/time formatting. Examples of past changes:

- **German locale (de-AT):** Timezone formatting changed from `"GMT+2"` to `"MESZ"` (localized abbreviation) in Node 22

If upgrading Node versions and tests fail with formatting mismatches, the expected values likely need updating to match the new ICU data output. Some `Intl`-dependent tests (e.g. the `Intl.DurationFormat` cases in `DurationFormat.spec.tsx`) are skipped automatically on Node versions without the required API.

V8 replaces the narrow no-break space (U+202F) that ICU puts before AM/PM with a plain space in `format()`, and in
`formatRange()` only since Node 26. `TemporalRangeFormat.spec.tsx` therefore compares en-US ranges with plain spaces.

### Known Test Warnings

**MUI v5 + React 17 Compatibility:**
Console warnings about `"Function components cannot be given refs"` from `ForwardRef(InputBase)` are expected and harmless. These come from MUI's internal components and don't affect functionality. The date picker components properly handle refs via `useRenderInput` hook.

## Code Formatting

**Tool:** dprint (v0.46.3)
**Config:** `dprint.json` (symlink to `.devtools/dprint.json` — shared across Variocube projects)

**Configuration:**

- Line width: 120 characters
- Indentation: Tabs (4 spaces width for TypeScript)
- JSON/Markdown: 2-space indentation (no tabs)

```bash
# Format code
npx dprint fmt

# Check formatting
npx dprint check
```

## Pull Request Guidelines

Before submitting a PR, ensure:

**Coder Checklist:**

- Fix IDE warnings/errors where appropriate
- Write unit/integration tests where applicable
- Test issue resolution and that no regressions were introduced
- Test edge cases and error handling
- Verify build and tests succeed
- Resolve conflicts with main branch

**Code Quality:**

- Code is easy to understand and follows best practices
- Components follow existing patterns (wrapper, context+hooks, factory)
- TypeScript types are properly defined
- Error handling is appropriate

## CI/CD Pipeline

GitHub Actions workflow runs on push and PRs:

1. `test` job, on Node 24 (Temporal polyfill) and Node 26 (native Temporal): `npm ci`, `npm run test`
2. `build` job, on Node 24, after both test runs passed:
   1. `npm ci` - Clean install
   2. `npm run typecheck` - compile-time rules (`*.typecheck.tsx`)
   3. `npm run build` - TypeScript compilation
   4. `npm run build:demo` - Vite demo build
   5. NPM publish on tags
   6. GitHub Pages deployment on tags

## Dependencies

**Peer Dependencies** (must be provided by consumer):

- `react@17.x`
- `@mui/material@5.x`, `@mui/icons-material@5.x`, `@mui/lab@>5.0.0-alpha`
- `@mui/x-date-pickers@>=5.0.20 <6`
- `@emotion/react@11.x`, `@emotion/styled@11.x`
- `mustache@4.x`

**Key Dependencies:**

- `temporal-polyfill` - Temporal API for date/time handling where the browser has no spec-current native one
- `deepmerge` - Theme configuration merging
- `@fontsource-variable/roboto`, `@fontsource/jetbrains-mono` - Local fonts
- `error-stack-parser` - Error stack analysis
- `react-async-hook` - Async operations

## Build System

The demo application uses **Vite** (v7+) with the following plugins:

- `@vitejs/plugin-react` - React support with Fast Refresh
- `@variocube/vite-plugins` - Splash screen plugin
- `vite-plugin-checker` - TypeScript type-checking during dev and build
- Custom `?source` plugin - Imports files as raw strings for code display in demos

**Key Vite Configuration** (`vite.config.ts`):

- Entry: `index.html` → `demo/index.tsx`
- Output directory: `build/` (for GitHub Pages)
- Dev server port: 3000
- Base path: `""` (empty for flexible deployment)
- VERSION constant injected from package.json

### Custom ?source Plugin Implementation

The demo uses a custom Vite plugin to import source files as raw strings for code display:

```typescript
function sourcePlugin(): Plugin {
	return {
		name: "vite-plugin-source",
		transform(_code, id) {
			const [filepath, query] = id.split("?");
			if (query === "source") {
				const fs = require("fs");
				const rawSource = fs.readFileSync(filepath, "utf-8");
				return {
					code: `export default ${JSON.stringify(rawSource)}`,
					map: null,
				};
			}
		},
	};
}
```

This allows demo files to import their own source code:

```typescript
import source from "./index.tsx?source";
```

## Important: ESM Module Exports

**TypeScript interfaces and types MUST use `export type` in index files:**

Vite uses native ESM, which doesn't export TypeScript interfaces as runtime values. Always separate type and value exports:

```typescript
// ❌ Wrong - causes "does not provide an export" errors
export { FilterTimeFrame, TimeframePicker, TimeFrameType } from "./file";

// ✅ Correct - separate type and value exports
export { TimeframePicker, TimeFrameType } from "./file";
export type { FilterTimeFrame } from "./file";
```

**Affected files in this codebase:**

- `src/date-pickers/index.ts` - `FilterTimeFrame` is a type
- `src/Paging/index.ts` - `Page`, `Pageable`, `PagingSettings`, `Paging` are types (only `PagingImpl` is a value)
- `src/storage/index.ts` - `StorageType` is a type

This issue only occurs with Vite/native ESM, not with webpack's bundler.

**Modules must not have import-time side effects:**

`package.json` declares `"sideEffects": false`, which lets the consumer's bundler drop every module whose exports
the app does not use, along with what only that module imports. That is what keeps the Temporal loader and the fonts
out of an app that never uses the Temporal exports or `VCThemeProvider`. Top-level code
may define constants, contexts, styled components and singletons that are used through their export, but must not do
work that is needed even when nothing of the module is imported: installing a polyfill on `globalThis`, registering
something globally, importing CSS. Such a module would silently be dropped; list it in a `sideEffects` array instead.
The Temporal loader is no exception: it installs the polyfill on `globalThis` only to provide its own exports, so
consumers must use those, not `globalThis.Temporal`.

## Splash Screen Integration

**For Webpack users:**
Reference splash template in webpack config:

```javascript
new HtmlWebPackPlugin({
	filename: "./index.html",
	template: "./node_modules/@variocube/app-ui/src/splash/template.html",
	title: "My splashy app",
});
```

**For Vite users:**
Use the splash plugin from `@variocube/vite-plugins`:

```typescript
import {splash} from "@variocube/vite-plugins";

export default defineConfig({
	plugins: [splash()],
});
```

Then use the `render` function from `@variocube/app-ui`:

```javascript
import {render} from "@variocube/app-ui";
render(<App />);
```

## Font Loading

For local Google Fonts, add `VCThemeProvider` or `RobotoFont` component to your app. Vite handles font asset loading automatically.
`RobotoFont` declares the Roboto variable font in script subsets with `unicode-range` and `font-display: swap`. Where
ranges overlap, the browser tries the face declared last first, so keep Latin last and Greek after math. Consumers
preload the Latin subset themselves (README, "Preloading Roboto").

## Troubleshooting

### Dev Server Shows Splash Screen but Nothing Loads

Check browser console for module export errors. Common causes:

1. **TypeScript interfaces exported as values** - Use `export type` instead of `export` for interfaces/types
2. **Missing dependencies** - Run `npm install` to ensure all packages are installed
3. **Port conflicts** - Vite dev server runs on port 3000 by default

### Production Build Output Location

The demo build **must** output to `build/` directory for GitHub Pages deployment. This is configured in `vite.config.ts`:

```typescript
build: {
  outDir: "build",
  emptyOutDir: true,
}
```

Do not change this without updating the GitHub Actions workflow (`.github/workflows/ci.yml`).

### Vite vs Webpack Differences

**Key differences when migrating from webpack:**

- Native ESM requires proper type/value export separation
- HTML template is at project root (`index.html`), not in `src/splash/`
- Environment variables use `import.meta.env` instead of `process.env`
- Asset imports use Vite's native asset handling (no webpack loaders needed)
- Dev server uses different port (3000 vs webpack-dev-server's default 8080)
