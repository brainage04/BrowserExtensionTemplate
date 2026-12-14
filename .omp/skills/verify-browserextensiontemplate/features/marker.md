# Page marker

Click the extension action twice to show and remove the marker without changing pages.

## Sub-features

- `marker-show` adds the message to the current page.
- `marker-remove` removes it on the next click.

## How to get to it (user POV)

Load the unpacked template and open a regular web page. Choose **Toggle the template marker** in the toolbar.

## Driving it with Chromium

Preconditions: Use an isolated test browser with toolbar access, the original unpacked extension and a local test page. Keep the user's profile closed to automation.

- **Show.** Click **Toggle the template marker**. Require an aside named by the text `Browser Extension Template is running` and save a page screenshot.
- **Remove.** Repeat the action on the same tab. Require the original page heading and zero matches for `#browser-extension-template-marker`. Save a second screenshot beside the first under `$proof`.

## Gotchas

Headless Chromium returned `Method not allowed` for `Extensions.triggerAction` on the local tab. Report this route as blocked without toolbar access. Packaging does not establish either action.
