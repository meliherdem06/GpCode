<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest">
    <img src="./apps/desktop/mobile/gpcode.png" width="96" height="96" alt="GpCode logo" />
  </a>
</p>

<h1 align="center">GpCode</h1>

<p align="center">An open-source workspace for coding agents on macOS and Windows.</p>

<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest"><strong>Download for macOS or Windows</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#command-line">CLI</a> ·
  <a href="./docs/README.md">Türkçe</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="https://github.com/meliherdem06/GpCode/issues">Issues</a>
</p>

GpCode brings your project files, agent conversations, terminal and Git changes into one window. Open a folder, ask Codex or Claude Code to fix a bug, then review the patch and run your tests alongside the conversation.

![GpCode workspace preview with project chats on the left, a coding conversation in the center and a Git diff on the right](./.github/readme/workspace.png)

*Illustrated workspace preview using GpCode’s sidebar and styles with a sample conversation and diff.*

## Working in GpCode

- **Projects and chats** — Keep conversations grouped by project. Save conventions and test commands in project memory to include them in new prompts when enabled.
- **Accounts and models** — Switch between separate profiles, check reported usage limits and choose a model and reasoning level. To continue with another model, review the excerpt you want to transfer.
- **Coding agents** — Compare two independent answers or ask an architect, a reviewer and a test engineer to examine the same problem. Each role uses a separate request.
- **Task center** — Find a running task, stop it or open a conversation that needs your approval.
- **Code review** — Trace dependencies in the project map, inspect Git diffs and send a terminal error to an agent for a fix.
- **Device preview** — Test an iPhone app on Apple Silicon with Xcode and an iOS runtime, or use an Android virtual device on Windows with the Android SDK.

Apple Silicon and Windows x64 share the workspace shown here. Intel Macs use the classic Atölye interface.

<details>
<summary>Explore the project tools</summary>

These panels use sample data from a calendar app.

### Task center

![Project threads, running tasks and pending approvals](./.github/readme/2.0/tasks.png)

### Agent team

![Model selection for architecture, code review and testing](./.github/readme/2.0/team.png)

### Project map

![Files that import events.ts and the modules it depends on](./.github/readme/2.0/map.png)

</details>

## Install

### Desktop app

| Platform | Download |
| --- | --- |
| macOS · Apple Silicon (M series) | [Mac release · choose arm64](https://github.com/meliherdem06/GpCode/releases/latest) |
| macOS · Intel | [Mac release · choose x64](https://github.com/meliherdem06/GpCode/releases/latest) |
| Windows · x64 | [Windows release · choose the EXE](https://github.com/meliherdem06/GpCode/releases/latest) |

**EN** — On Windows, run the x64 EXE. On Mac, open the DMG and drag GpCode to Applications.

**TR** — Windows’ta x64 EXE’yi çalıştırın. Mac’te DMG’yi açıp GpCode’u Uygulamalar’a sürükleyin.

**Türkçe arayüz** — Windows x64 ve Apple Silicon’da **Settings → General → Language → Türkçe** seçin.

### Command line

From a local checkout, run `npm ci` and `npm link` with Node.js 24. Create a profile in Atölye, then run these commands from your project folder.

```sh
gpcode accounts
gpcode models
gpcode limits
gpcode
```

The CLI keeps its own account selection and chat history.

### Phone

In Atölye, open **Telefon** and scan the pairing QR code with your phone. The [pairing guide](./docs/README.md#telefon-ve-uzaktan-erişim) covers network setup and permissions.

### Sign in to an agent

On Apple Silicon and Windows x64, open **Settings → Providers**, select Codex and sign in with ChatGPT. To access older chats and profiles, choose **GpCode → Önceki sohbetler ve hesaplar**.

> [!IMPORTANT]
> New threads in the shared workspace default to **Full access**. Agents can run commands and edit files without confirmation. Change **Permissions** in the model menu or disable device access in **Settings → Devices**.

## What does it cost?

GpCode is free and open source. You use your own provider accounts. Each provider sets its own pricing and usage limits.

## Documentation

- [Görev merkezi ve proje araçları](./docs/desktop-update.md)
- [Türkçe kullanım kılavuzu](./docs/README.md)
- [Build, sign and publish for macOS](./platforms/macos/README.md)
- [Repository layout, Windows builds and testing](./docs/development.md)

## Repository layout

| Folder | Purpose |
| --- | --- |
| [apps](./apps) | Desktop entry point, browser UI and CLI |
| [packages/core](./packages/core) | Accounts, quota, models, projects, Git, devices and terminal |
| [packages/workbench](./packages/workbench) | Local server, shared client, branding and project tools |
| [platforms](./platforms) | Native helpers, macOS DMG and Windows NSIS packaging |
| [tests](./tests) | Unit and integration suites |

## Contributing

[Report a bug](https://github.com/meliherdem06/GpCode/issues/new) with your OS version, processor, GpCode version and steps to reproduce it. Remove credentials and private project details from logs and screenshots.

Use Node.js 24. On Mac, install Xcode. On Windows x64, use PowerShell and the .NET Framework 4.8 desktop tools. From the repository root, run the following commands.

```sh
npm ci
npm test
npm start
```

## License

GpCode is available under the [MIT License](./LICENSE). The Apple Silicon workspace incorporates [T3 Code 0.1.16](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) under its [MIT License](./LICENSE-T3-Code).

## Trademarks and forks

GpCode is an independent, unofficial project. It is not affiliated with or endorsed by T3 Tools, Inc., OpenAI or Anthropic. The upstream license does not grant rights to T3 Code branding. See the [upstream trademark policy](https://github.com/pingdotgg/t3code/blob/main/TRADEMARK.md).
