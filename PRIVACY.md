# Privacy

cr4wler works on the tab you choose. The playground starts automatically. The extension runs locally and makes no network requests, collects no analytics and saves no browsing history.

## During a visit

Chrome grants temporary tab access when you use the toolbar (`activeTab`). **Summon** runs the spider in the main frame (`scripting`). The extension requests no permanent website access.

The spider looks for visible text, simple panels and images that are already loaded. It copies short ranges into an overlay and can sample same-origin images or simple panels. Cross-origin images get an outline. Up to 512 marks and 1,048,576 sampled pixels can stay in the tab’s memory while you scroll. Page content stays on the device and is never saved by the extension or sent to a server or AI model.

Forms, editors, submit buttons, dialogs, live regions, frames and recognized sensitive widgets are excluded. A visual effect can touch a plain button outside a form. The spider never activates it, follows a link, submits a form or changes a field. Detection can miss sensitive content, so choose where you run it.

**Follow my cursor** uses the current pointer position to aim. Holding at the top or bottom edge can scroll the page or a nested area. Manual scrolling, Pause, leaving the page and reduced motion stop edge scrolling. Pointer history is never stored.

**Restore** or **Esc** clears the spider, highlights, masks and fragments. Edits you or the page made during the visit stay in place.

## What stays

The extension and hosted demo each use their own local storage for temperament, intensity and cursor preference. The extension also remembers whether it showed the first-use hint. Clearing that origin’s data resets its preferences. The injected script never writes to the visited site’s storage.

The playground’s **Add to Chrome** link opens the Chrome Web Store when you click it. For privacy concerns, [contact the maintainer privately](https://github.com/funsaized/cr4wler/blob/main/CONTRIBUTING.md) without including page text, private links or screenshots.
