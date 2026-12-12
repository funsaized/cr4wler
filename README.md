# cr4wler

A little neon spider walks across the page you’re reading and pulls words loose. Press **Esc** to put everything back and keep reading.

[Try it now](https://cr4wler.s11a.com/) · [Add to Chrome](https://chromewebstore.google.com/detail/cr4wler-%E2%80%94-a-little-web-mi/bnocpddjakljegjfehmjcpjbbilonmnf) · [Privacy](PRIVACY.md) · [Changelog](CHANGELOG.md)

[![A jumping spider tears letters and loosens image tiles. A long-legged widow continues the trail, then Restore clears the page.](docs/cr4wler-demo.gif)](docs/cr4wler-demo.webm)

## Install

1. Choose **Add to Chrome** above and confirm.
2. On a regular website, open **Extensions → cr4wler → Summon your spider**. Pin it for quicker access.

The popup closes when the spider arrives. Reopen it to change settings or try the playground. Chrome’s own pages and some other restricted pages won’t allow a spider.

<a id="a-small-set-of-controls"></a>

## Controls

- **Curious** inspects each bite. **Dreamy** peels words away slowly. **Feral** pounces and shreds. **Speed & force** changes how fast they move and how hard they pull.
- **Follow my cursor** lets you point at a word or a small object. Blank space and old bites get left alone. Move away before the bite to change your mind.
- **Pause** holds the spider still. **Resume** continues the visit. **Restore** or **Esc** removes the spider and its trail, keeping your edits.

With cursor guidance on, hold near the top or bottom edge to scroll. Move inward to stop. Each trip stops after at most six seconds or 1,800 pixels. Your own scrolling takes priority.

The playground starts on its own. Open **Settings** to switch spiders. Choose **Try a longer page** at the bottom to follow a trail across 60 volumes. On touch-only screens it hunts by itself. With reduced motion enabled it stays still.

## What happens to the page?

The spider copies small pieces of text and eligible images into a temporary overlay. It can tug at cards, plain buttons and rules without clicking anything. It skips forms, editors, dialogs, live regions, frames and recognized sensitive areas. Page authors can exclude a section with `data-cr4wler-ignore`.

The extension uses only `activeTab` and `scripting`. It saves your preferences locally. Each open tab keeps its own choices. Reloading a website clears the visit. [Read how the extension handles page data](PRIVACY.md).

<details>
<summary>Install or update an unpacked ZIP</summary>

Download the [release ZIP](https://github.com/funsaized/cr4wler/releases/download/v0.5.0/cr4wler-0.5.0.zip) and its [checksum](https://github.com/funsaized/cr4wler/releases/download/v0.5.0/cr4wler-0.5.0.zip.sha256). Verify with `sha256sum -c cr4wler-0.5.0.zip.sha256` on Linux or `shasum -a 256 -c cr4wler-0.5.0.zip.sha256` on macOS.

Extract it to a folder you’ll keep. In `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the folder containing `manifest.json`.

For a manual update, restore active visits, replace the unpacked files in the same folder, click **Reload** on the extension, then reload website tabs. Chrome handles Store updates automatically.

</details>

## Run locally

Use Node.js 22.12+ and npm. From a checkout, run `npm ci`, then `npm run dev`. Open [the playground](http://127.0.0.1:4173) or load `dist/` unpacked. Add `?autostart=off` to control startup yourself.

[Contributing](CONTRIBUTING.md) · [Testing and packaging](docs/TESTING.md) · [Inspiration from rybinfx](https://x.com/rybinfx/status/2105700296760688790?s=20)
