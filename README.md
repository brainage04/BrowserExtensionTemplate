# Browser Extension Template

Reusable Chrome Manifest V3 extension structure based on Better Rhythia Downloader, Copy Selected Tab Links, and X Age Restriction Fixer.

The included example is deliberately small but functional: clicking the extension action toggles a marker on the active page. It demonstrates a service worker, `activeTab` access, and `chrome.scripting` without requesting persistent host access.

See [PRIVACY.md](./PRIVACY.md) for the example extension's privacy policy.

## Start a project

The development tooling requires Node.js `^20.19.0`, `^22.13.0`, or `>=24`.

1. Copy this directory and rename it for the extension.
2. Update the package name, version, and description in `package.json`.
3. Update the name, version, description, permissions, and entry points in `manifest.json`.
4. Replace the example in `src/` and update the runtime files included by `manifest.json`.
5. Replace `icons/icon.svg` and its generated PNG variants.
6. Customize the editable pages in `store-assets/` and the output list in `scripts/render-store-assets.js`.
7. Replace this README and review `PRIVACY.md` against the extension's actual behavior.
8. Run `npm install`, then `npm run check`.
9. On GitHub, turn on Dependabot security updates and auto-merge, add a ruleset on `main` that requires the `validate` check, and add an Actions policy that allows `pull_request_target` for `dependabot-auto-merge.yml`. Minor and patch security updates that only change the lockfile then merge on their own.

The package and manifest versions should remain identical because the ZIP builder uses the package version in its output filename while Chrome uses the manifest version for the extension release.

## Load in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this directory.
5. Open a regular web page and click the extension action to toggle the example marker.

Chrome blocks script injection on internal pages such as `chrome://extensions` and on the Chrome Web Store.

## Development

The extension has no compile or bundle step. Edit the runtime files directly, then reload the unpacked extension in `chrome://extensions`. Chrome can be asked to reload it from the command line with:

```sh
npm run reload:extension
```

The reload helper requires Chrome to already be running with `--remote-debugging-port=9222`. It finds the extension by the manifest name by default. Set `EXTENSION_ID`, `EXTENSION_NAME`, or `CDP_PORT` to override discovery or the port.

Run all static checks with:

```sh
npm run check
```

Run the tests with `npm test`, or run or fix each tool independently with:

```sh
npm run lint
npm run format:check
npm run format
npm test
```

ESLint treats `src/` as browser/extension code and `scripts/` as Node.js tooling. Prettier covers supported JavaScript, JSON, HTML, CSS, and Markdown files.

## Store assets

Customize `store-assets/screenshot-demo.html`, `store-assets/small-promo-tile.html`, and `store-assets/listing.css`, then render the Chrome Web Store images with:

```sh
npm run render:store-assets
```

The renderer uses local headless Chrome. Set `CHROME_BIN` if Chrome or Chromium is not available under a standard executable name.

## Release package

Build the Chrome Web Store upload package with:

```sh
npm run build:zip
```

This writes `dist/browser-extension-template-0.1.0.zip` containing only `manifest.json`, `icons/`, and `src/`.

## Files

- `manifest.json`: Chrome extension metadata, permissions, and runtime entry points.
- `icons/`: Editable SVG icon source and generated PNG assets.
- `src/`: Runtime extension code.
- `scripts/build-extension-zip.js`: Reproducible Chrome Web Store ZIP builder.
- `scripts/reload-extension.js`: Chrome DevTools Protocol helper for reloading the unpacked extension.
- `scripts/render-store-assets.js`: Local Chrome renderer for Web Store listing images.
- `store-assets/`: Editable Web Store listing pages and generated images.
- `test/`: `node --test` checks of the template tooling.
- `.github/workflows/`: Checks for every PR and auto-merge for lockfile-only security updates.
- `eslint.config.js`: ESLint flat configuration for browser and Node.js files.
- `.prettierrc.json`: Shared formatting policy.
