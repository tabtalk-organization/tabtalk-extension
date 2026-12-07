<p align="center">
  <img src=".github/assets/banner-en.jpg" alt="Tabtalk: Trench with Your Squad" width="100%">
</p>

<p align="center">
  <b>A Chrome side panel for watching charts with friends</b><br>
  Squad watching · Chart signals · Live token comments · Encrypted squad chat · TABS red packets
</p>

<p align="center">
  <a href="https://tabtalk.xyz">Website</a> ·
  <a href="https://tabtalk.xyz/docs">Guides</a> ·
  <a href="https://tabtalk.xyz/security">Security</a> ·
  <a href="https://tabtalk.xyz/privacy">Privacy</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/tabtalk-organization/tabtalk-extension/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/tabtalk-organization/tabtalk-extension/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Chrome 130+" src="https://img.shields.io/badge/Chrome-130%2B-4285F4?logo=googlechrome&logoColor=white">
</p>

## What it does

<table>
  <tr>
    <td colspan="2"><img src=".github/assets/sync-en.gif" alt="See what your squad is watching"><br><b>See what your squad is watching</b> — the tokens your friends have open, live in your side panel.</td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/talk-en.gif" alt="Signal on the chart"><br><b>Signal on the chart</b><br>Drop signals and draw lines. Your squad sees them in real time.</td>
    <td width="50%"><img src=".github/assets/people-en.gif" alt="Follow a friend"><br><b>Follow a friend</b><br>When they switch tokens, your tab follows.</td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/danmaku-en.gif" alt="Live comments on every token"><br><b>Live comments on every token</b><br>Each token keeps its own comments, on every site you open it on.</td>
    <td width="50%"><img src=".github/assets/encryption-en.gif" alt="End-to-end encrypted squads"><br><b>End-to-end encrypted squads</b><br>Keys are made on your device; the server only relays ciphertext.</td>
  </tr>
  <tr>
    <td width="50%"><img src=".github/assets/packet-en.gif" alt="Red packets for your squad"><br><b>Red packets for your squad</b><br>Send TABS in chat. Everyone taps Open for a share.</td>
    <td width="50%"><img src=".github/assets/capture-en.gif" alt="Capture the chart"><br><b>Capture the chart</b><br>Crop it, mark it up and send it straight to your squad chat.</td>
  </tr>
</table>

## Privacy and security

- **Keys stay in the extension** — recovery phrases, keys and signatures never leave it; `apps/extension/src/runtime/wallet/` checks every requested signature against the constrained payment rules before signing.
- **End-to-end encrypted squad chat** — the Matrix SDK encrypts in a single offscreen document, and the service relays ciphertext. Public token comments are separate from private squad chat.
- **Only the pages you allow** — the extension reads a page only on sites you add, and only for the features you turn on. The manifest's permission, CSP and resource allowlists are checked by `scripts/lib/extension-artifact.mjs`.
- **Verifiable store releases** — every version can be rebuilt from its tag and compared file by file with SHA-256.

## Build from source

This repository contains the Chrome extension, the TABS red packet contracts, and the shared packages they are built from. The business service, Matrix gateway, website and operator tools are not in this repository; the extension reaches them only through the public API at `https://api.tabtalk.xyz`.

Use the Node.js version in [`.node-version`](.node-version) and the npm version pinned in [`package.json`](package.json):

```sh
npm ci
npm run build:extension
```

Open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `apps/extension/.output/chrome-mv3/`. After rebuilding, reload the extension before opening the panel again.

<details>
<summary><b>Work on the interface without a service</b></summary>

A local build points at local service addresses, so signing in needs a Tabtalk service you run yourself. To work on the interface without one, open the integration review pages, which render every panel from fixtures:

```sh
node scripts/serve-integration.mjs 5173
```

</details>

<details>
<summary><b>Verify a store release</b></summary>

Each Chrome Web Store version has a matching tag here, and the tag's GitHub release carries the zip, `SHA256SUMS.txt` and a build provenance attestation. To rebuild a version from [Releases](https://github.com/tabtalk-organization/tabtalk-extension/releases) yourself:

```sh
git checkout v<version>
npm ci
SOURCE_DATE_EPOCH=$(git log -1 --format=%ct) npm run package:release
```

The release script builds twice, requires identical output, and writes the zip and `SHA256SUMS.txt` to `apps/extension/.output/release/`. To check an installed copy against a release, run `npm run verify:installed -- <installed extension folder> SHA256SUMS.txt manifest.json` with the files from that release.

</details>

<details>
<summary><b>Contracts</b></summary>

[`contracts/`](contracts/) holds `TabtalkRedPacket` and the test token `MockTABS`. Deployed addresses are published on [tabtalk.xyz/security](https://tabtalk.xyz/security). Install [Foundry](https://getfoundry.sh), then:

```sh
npm run chain:prepare
forge test --root contracts
node scripts/chain/generate.mjs --check
```

`chain:prepare` downloads the pinned OpenZeppelin and forge-std archives listed in [`contracts/dependencies.json`](contracts/dependencies.json) and checks their hashes. `generate.mjs --check` confirms the ABI in `packages/shared` matches the contracts.

</details>

<details>
<summary><b>Full checks</b></summary>

```sh
npm run check
```

This runs lint, type checks, tests, the extension build, generated-asset checks, the integration review pages in headless Chrome, and the extension artifact check. Set `CHROME_PATH` if Chrome is not found.

</details>

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), the [Code of Conduct](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md) for private vulnerability reports.

[Website](https://tabtalk.xyz) · [Issues](https://github.com/tabtalk-organization/tabtalk-extension/issues) · [X](https://x.com/tabtalk_xyz) · [Contact](mailto:tabtalk@pm.me)

## License

The code is licensed under [MIT](LICENSE). The Tabtalk name and logo are not covered by that license; see [TRADEMARKS.md](TRADEMARKS.md). Third-party dependencies, fonts, sounds and logos keep their own terms: the build writes `THIRD-PARTY.txt` to the extension's `licenses/` folder, and source records sit beside each asset folder and in [`licenses/`](licenses/).
