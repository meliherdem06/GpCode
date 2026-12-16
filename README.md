<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest">
    <img src="./apps/desktop/mobile/gpcode.png" width="96" height="96" alt="GpCode logo" />
  </a>
</p>

<h1 align="center">GpCode</h1>

<p align="center">An open-source workspace for coding agents on macOS and Windows.</p>

[2.0 · Görev merkezi ve proje araçları](docs/desktop-update.md)

<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest"><strong>Download</strong></a> ·
  <a href="https://github.com/meliherdem06/GpCode/releases/latest">Windows</a> ·
  <a href="#command-line">CLI</a> ·
  <a href="./docs/README.md">Türkçe</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="https://github.com/meliherdem06/GpCode/issues">Issues</a>
</p>

<p align="center">
  <a href="https://github.com/meliherdem06/GpCode/releases/latest">
    <img src="./.github/readme/hero.png" width="100%" alt="GpCode with the project sidebar on the left, a new thread in the center and the right panel open to the tool picker" />
  </a>
</p>

GpCode keeps your project, coding agents and developer tools in one window. Ask Codex to make a change, review the diff, then open the iPhone Simulator next to the conversation.

On Apple Silicon and Windows x64, you can use Codex, Claude Code and other supported agents through the same workspace. Intel Macs use the Atölye interface.

## What you get

- **Separate accounts.** Keep ChatGPT sign-ins separate and switch accounts without changing project folders.
- **Model controls.** Choose a model and adjust reasoning effort when the model supports it.
- **Project tools.** Open files, run terminal commands and review Git changes alongside the conversation.
- **Device preview.** Open an Xcode project on Apple Silicon to bring up the iPhone Simulator in the right panel. You need Xcode and an installed iOS runtime.
- **Updates.** Starting with 1.0, GpCode can reuse unchanged parts of the installed app. It downloads the full package if a differential update fails.

## Install

### Desktop app

| Platform | Download |
| --- | --- |
| macOS · Apple Silicon (M series) | [Mac release · choose arm64](https://github.com/meliherdem06/GpCode/releases/latest) |
| macOS · Intel | [Mac release · choose x64](https://github.com/meliherdem06/GpCode/releases/latest) |
| Windows · x64 | [Windows release · choose the EXE](https://github.com/meliherdem06/GpCode/releases/latest) |

**EN** — On Windows, run the x64 EXE. On Mac, open the DMG and drag GpCode to Applications. For versions before 1.0, unzip the archive first.

**TR** — Windows’ta x64 EXE’yi çalıştırın. Mac’te DMG’yi açıp GpCode’u Uygulamalar’a sürükleyin. 1.0 öncesi sürümlerde önce ZIP’i açın.

**Türkçe arayüz** — GpCode 1.1.2 ve sonrasında Windows x64 ve Apple Silicon için **Settings → General → Language → Türkçe** seçin.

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

- [Türkçe kullanım kılavuzu](./docs/README.md)
- [Build, sign and publish for macOS](./platforms/macos/README.md)
- [Repository layout, Windows builds and testing](./docs/development.md)

## Repository layout

| Folder | Purpose |
| --- | --- |
| [apps](./apps) | Desktop entry point, browser UI and CLI |
| [packages/core](./packages/core) | Accounts, quota, models, projects, Git, devices and terminal |
| [packages/workbench](./packages/workbench) | Local server, shared client, branding and window sharing |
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
