<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest">
    <img src="./apps/desktop/mobile/gpcode.png" width="96" height="96" alt="GpCode logo" />
  </a>
</p>

<h1 align="center">GpCode 2.0</h1>

<p align="center">Run coding agents, review changes and test your project in one desktop workspace.</p>

<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest"><strong>Download for macOS or Windows</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#command-line">CLI</a> ·
  <a href="./docs/README.md">Türkçe</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="https://github.com/meliherdem06/GpCode/issues">Issues</a>
</p>

![GpCode 2.0 Task center showing six Calendar threads, two running tasks and one approval request](./.github/readme/2.0/tasks.png)

*Screenshots show the GpCode 2.0 panels with sample data from a Calendar project.*

## What's new in 2.0

Open a project and choose **Task center** in the sidebar. Search threads by title or status, stop a running task, or open a thread that needs your approval. These tools are available on Apple Silicon and Windows x64. Intel Macs use the classic Atölye interface.

### Compare answers or ask a team

Use **Compare** to send one question to two models or accounts in separate threads. For a broader review, open **Agent team** and pick a model for each role. The architect, reviewer and test engineer each get the same question and instructions to analyze the project without editing files.

![Agent team with three model selectors and a question about a daylight saving time bug](./.github/readme/2.0/team.png)

Compare uses two requests and Agent team uses three. Once all replies arrive, **Synthesize** uses one more request to reconcile the findings and propose a plan.

### Trace a change through the project

Select a file in **Project map** to see which files use it and which dependencies it imports. In the Calendar example, three views use `events.ts`, which in turn imports the recurrence and time zone modules.

![Project map showing the views that use events.ts and the two modules it imports](./.github/readme/2.0/map.png)

After you approve the local folder, the map refreshes every eight seconds while open. It scans up to 1,200 source files and shows the links it can resolve.

### Continue work across models

| Tool | What you can do |
| --- | --- |
| **Accounts** | Compare reported quotas and switch to another account that supports the selected model. |
| **Project memory** | Save decisions and test commands locally. When enabled, GpCode sends these notes with new prompts to the selected model. Keep secrets out of the notes. |
| **Transfer chat** | Review and edit up to 8,000 characters from the last 12 user and assistant messages before starting a new thread. The original thread stays available. |
| **Fix error** | Review a captured error or paste your own, remove sensitive details and start a fix in a new thread. |
| **Undo** | Restore a file checkpoint when the provider supports it. Restoring can overwrite manual edits made after the checkpoint. |

## Workspace tools

- **Agents and plugins** — Connect Codex or Claude Code, choose a model and adjust reasoning effort where supported. Browse provider catalogs under **Plugins** and manage MCP servers.
- **Files, terminal and Git** — Open files, run tests and review diffs alongside a conversation.
- **Device preview** — Test an iPhone app on Apple Silicon with Xcode and an iOS runtime, or select an Android virtual device on Windows with the Android SDK.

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

- [GpCode 2.0 · Görev merkezi ve proje araçları](./docs/desktop-update.md)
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
