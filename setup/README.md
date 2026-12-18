# OpenKeet setup snapshots

Download the setup file for **Windows 11 x64**, run it, and open **OpenKeet** from Start. These builds are unsigned. Setup downloads Microsoft Edge WebView2 if it is missing. [First run](../docs/getting-started.md#download-and-install)

| Version | Released | Direct download | Verification |
| --- | --- | --- | --- |
| Latest | Changes with each release | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/latest/download/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/latest/download/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/latest) |
| `v0.9` | 18 December 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.9/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.9/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.9) |
| `v0.8` | 18 December 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.8/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.8/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.8) |
| `v0.7` | 18 December 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.7/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.7/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.7) |
| `v0.6` | 18 December 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.6/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.6/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.6) |
| `v0.5` | 18 December 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.5/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.5/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.5) |
| `v0.4` | 17 November 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.4/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.4/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.4) |
| `v0.3` | 14 November 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.3/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.3/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.3) |
| `v0.2` | 10 November 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.2/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.2/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.2) |
| `v0.1.1-preview.2` | 10 November 2026 | [OpenKeet_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.1.1-preview.2/OpenKeet_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.1.1-preview.2/OpenKeet_x64-setup.exe.sha256) · [Release notes](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.1.1-preview.2) |
| `v0.1.1-preview.1` | 9 November 2026 | [OpenKeet_0.1.1_x64-setup.exe](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.1.1-preview.1/OpenKeet_0.1.1_x64-setup.exe) | [SHA-256](https://github.com/Jigsaw777/OpenKeet/releases/download/v0.1.1-preview.1/OpenKeet_0.1.1_x64-setup.exe.sha256) · [Release notes and notices](https://github.com/Jigsaw777/OpenKeet/releases/tag/v0.1.1-preview.1) |

The table lists every published version, newest first. The first two were published as previews before plain `vMAJOR.MINOR` numbering started with `v0.2`. Each merge to `main` that changes the app or build publishes the next version automatically, with its own tag, installer, checksum, and notes. The **Latest** row always points at the newest one, including a version not yet listed here. [All versions](https://github.com/Jigsaw777/OpenKeet/releases) · [Build from source](../docs/getting-started.md#1-build-the-windows-preview)

## What's new since v0.4

- `v0.9`: **Coding round** mode. **Read problem** copies the problem from your screen, and **Clarify**, **Approach**, **Code**, **Check my code** and **Dry run** answer in your chosen language. [Coding round](../docs/live-assistance.md#coding-round)
- `v0.8`: **Capture screen**, or **Ctrl+Alt+S** during a session, shows the answer model one snapshot of the window in front, never OpenKeet's own windows, and asks for an answer right away. **Settings → Answers** marks each model **reads images** or **text only**. [Show the answer model your screen](../docs/live-assistance.md#show-the-answer-model-your-screen)
- `v0.7`: Answers see both sides of the recent conversation, and a question that follows your reply becomes a new follow-up. [Live interview assistance](../docs/live-assistance.md)
- `v0.6`: **Mic on** and **Mic off** in Focus and the live bar, or **Ctrl+Alt+M**, switch your microphone during a session. [Live interview assistance](../docs/live-assistance.md)
- `v0.5`: Dependency updates for published security advisories.

If another app already owns **Ctrl+Alt+M** or **Ctrl+Alt+S**, OpenKeet uses the same key with **Shift** added and shows it on the button.

<details>
<summary>Download the latest setup file from PowerShell</summary>

If the browser download times out, run this from your Downloads folder.

```powershell
curl.exe -fL "https://github.com/Jigsaw777/OpenKeet/releases/latest/download/OpenKeet_x64-setup.exe" -o "OpenKeet_x64-setup.exe"
```

</details>
