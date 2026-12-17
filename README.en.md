# Cabrestero

[![CI](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml/badge.svg)](https://github.com/cristianamad0/cabrestero/actions/workflows/ci.yml) [![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18016/badge)](https://www.bestpractices.dev/projects/18016) [![OpenSSF Baseline](https://www.bestpractices.dev/projects/18016/baseline)](https://www.bestpractices.dev/projects/18016) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/cristianamad0/cabrestero/badge)](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero) [![REUSE status](https://api.reuse.software/badge/github.com/cristianamad0/cabrestero)](https://api.reuse.software/info/github.com/cristianamad0/cabrestero) [![MIT License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Español](README.md) · English

A Claude Code plugin made in Spanish, focused on security and transparency. No telemetry, no network calls, and every permission documented.

In the Colombian Llanos, the *cabrestero* is the cowhand who rides at the front of the herd and leads it along the trail. This plugin plays that role inside Claude Code: it checks each sensitive action before it happens, tells you what it found, and lets you decide.

> **Status:** version 0.6.0. It includes two modules: the **Guardian**, which reviews every sensitive action before it happens and, if you want, keeps a local log of what it checked, and the **Auditor**, which reviews another plugin before you install it. The other modules are on the [roadmap](#roadmap).

## Why Cabrestero

Before writing any code, we reviewed what users criticize about other security plugins and hooks for Claude Code. Cabrestero answers those complaints:

| Common complaint | How Cabrestero handles it |
| --- | --- |
| Warnings for everything, even when writing Markdown | It only steps in for files that usually hold secrets, environment variable dumps, and keys with a known format. It does not guess from "entropy". The tests include the normal files, commands and text that must not trigger a warning |
| Warnings that don't say which plugin they come from or how to turn them off | Every message starts with "Cabrestero · Guardian", says what it found and how to turn it off, and fits in the permission dialog without scrolling |
| Rules you can't override, which end up disabled | By default it **asks you** and you decide. Full blocking is optional (strict mode) |
| Python dependencies, cloud accounts, or data sent to a server | It only needs Node.js. Everything runs on your machine, with no account and no network. CI tests it on Windows, macOS and Linux |
| Hundreds of rules nobody can audit | Seven code files, and what each piece does is in [PERMISOS.md](PERMISOS.md) (Spanish). Every promise has its test or CI check ([Promises and how they are checked](#promises-and-how-they-are-checked)) |
| Plugins installed without knowing what they ship | The Auditor shows you, before installing, which hooks, servers and commands a plugin ships and what its code does, without running it |

## What it protects and what it doesn't

Cabrestero reduces risk; it does not remove it. Before installing it, check what it does and where it stops.

| Cabrestero does | Cabrestero does not |
| --- | --- |
| Ask you before Claude reads, searches or writes `.env` files, private keys, certificates and credential folders | Remove a secret that is already in the conversation: if you pasted it or Claude wrote it, Claude already knows it |
| Ask you before a command that names those files or may print environment variables with secrets (`printenv`, `env`, `echo $API_KEY`, `docker compose config`) | Stop someone who deliberately works around the filters, for example with a script that opens the file without naming it, nor check searches over a whole folder |
| Ask you before Claude writes into a file a real key with a known format: GitHub, AWS, Stripe, OpenAI, Anthropic, Slack, npm, Wompi, Mercado Pago, private keys and others | Recognize every secret: loose passwords, keys without their own prefix, or keys inside Bash commands get through without a warning |
| Stop a message of yours that contains one of those keys, before it reaches Claude | Delete that message from your machine: it may stay in Claude Code's local history |
| In strict mode, block Claude from reading or searching those files | Replace Claude Code's sandbox, a container or a virtual machine |
| Explain every warning, in Spanish or English, with the file and the reason | Protect against flaws in Claude Code itself or in other installed plugins |
| Show you what another plugin ships before you install it: hooks, permissions without asking, MCP servers, network use, secret files, obfuscated code and invisible text | Prove a plugin is safe: the Auditor reads its files without running it, and a clean report is no guarantee |
| Send no data anywhere: no telemetry and no network calls, and CI checks this on every change | Step in if Node.js is not installed or the hook fails: in that case Claude Code lets the action through and shows a `hook failed` notice |

## Installation

In Claude Code:

```text
/plugin marketplace add cristianamad0/cabrestero
/plugin install cabrestero@cabrestero
```

Requirements: Node.js 20 or later on your `PATH`, because the Guardian runs with `node`. The plugin passes `claude plugin validate --strict` with Claude Code 2.1.341 and 2.1.345.

Before installing you can read everything that runs on your machine: `hooks/hooks.json`, the two skills in `skills/` and the seven files in `scripts/`.

**Updating** from an earlier version: in the desktop app, open Settings → Plugins → Cabrestero → **Update**. From the terminal:

```bash
claude plugin marketplace update cabrestero
claude plugin update cabrestero@cabrestero
```

Then start a new session, because hooks are loaded at startup.

**Uninstalling:** from the terminal, or with the plugin manager that `/plugin` opens inside Claude Code:

```bash
claude plugin uninstall cabrestero@cabrestero
claude plugin marketplace remove cabrestero   # if you no longer need the marketplace
```

If you turned on the local log, its file is in the plugin data folder (`~/.claude/plugins/data/cabrestero-cabrestero/`), and Claude Code deletes that folder when you uninstall, unless you use `--keep-data`. Other than that, Cabrestero writes no files on your machine.

To get the warnings in English, turn on the **Mensajes en inglés (English messages)** option in `/config`.

## The Guardian

It runs before every call to these tools and decides like this:

| Tool | If the call touches something sensitive | In strict mode |
| --- | --- | --- |
| `Read`, `Grep` | Asks you whether to continue | Blocks it and explains the reason to Claude |
| `Write`, `Edit`, `MultiEdit`, `NotebookEdit` | Asks you whether to continue, because of the file or because of a real key in the text | Asks you whether to continue |
| `Bash`, `PowerShell` | Asks you whether to continue | Asks you whether to continue |
| `Glob` and the rest | Does not step in. `Glob` only lists names; it reads no content | Does not step in |

This is what you see when Claude wants to read a `.env` (with English messages on):

> Cabrestero · Guardian: .env looks like an environment variables file and may hold secrets. If you allow it, its contents enter the conversation. Turn it off in /plugin.

**Sensitive files:**

- `.env`, `.env.*`, `*.env` and `.envrc`, except the templates `.env.example`, `.env.sample`, `.env.template`, `.env.dist` and `.env.defaults`.
- Private SSH keys: `id_rsa`, `id_ed25519`, `id_ecdsa` and `id_dsa`. Not the `.pub` files.
- Keys and certificates: `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore` and `*.ppk`.
- Credential folders: `.ssh/`, `.gnupg/`, `.aws/`, `.azure/`, `.kube/`, `.config/gcloud/`, `.config/gh/` and `.docker/config.json`.
- Credential files: `.git-credentials`, `.netrc`, `_netrc`, `.pgpass`, `.npmrc`, `.pypirc` and `credentials.json`.

**Commands that dump environment variables:** many tools load `.env` into environment variables, so printing them can show your secrets without naming the file. The Guardian asks before `printenv` and `env` with no arguments, `export -p`, `docker compose config`, `Get-ChildItem env:`, and any variable whose name contains `KEY`, `TOKEN`, `SECRET`, `PASSWORD`, `AUTH` or `CREDENTIAL`, such as `$GITHUB_TOKEN`. It lets `printenv PATH`, `echo $HOME` or `env DEBUG=1 npm test` through.

It recognizes Linux, macOS and Windows paths, regardless of case.

### Keys in what Claude writes

Besides the path, the Guardian checks the text Claude is about to write and asks you if it finds a real key. That way a key doesn't end up written in your code and, from there, in git.

> Cabrestero · Guardian: Claude is about to write what looks like a live Stripe secret key to config.js (sk_live_…, 32 characters, line 3). It could end up in git; use an environment variable instead. Turn it off in /config.

The message only shows the start of the key and its length, never the whole key. If a file name contains a key, it is masked the same way.

**Formats it recognizes:** private keys (`-----BEGIN … PRIVATE KEY-----`), AWS access keys, GitHub, GitLab, Slack, npm, PyPI and Hugging Face tokens, Slack webhooks, live Stripe secret keys, OpenAI, Anthropic and SendGrid keys, Telegram bot tokens, Wompi production private keys and secrets, and Mercado Pago access tokens.

**To avoid needless warnings:**

- It only recognizes formats with their own prefix; it does not guess from how random a piece of text looks.
- It does not flag test keys (`sk_test_`, `prv_test_`) or public keys (Wompi's `pub_prod_`, or Google's `AIza…` keys, which usually live in the frontend).
- It ignores sample values such as `EXAMPLE` or `xxxxxx`.
- In `Edit`, it does not ask about a key that was already in the text being replaced.

### Keys you paste into the chat

If you send a message that contains a real key in one of those formats, the Guardian stops it before it reaches Claude:

> Cabrestero · Guardian: your message was not sent because it seems to contain a GitHub token (ghp_…, 40 characters). Remove it and send again: whatever Claude reads stays in the chat. Turn it off in /config.

The warning repeats neither your message nor the key. What it cannot do is delete it from your machine: the text may stay in Claude Code's local history. If you really need to send a key, turn off the **Avisar si pegas una clave en el chat** option.

**Known false positive:** a command such as `echo ".env" >> .gitignore` also asks, because it names `.env`. This is on purpose: asking too often is better than too rarely.

### Configuration

- **Options:** in Claude Code, open `/config` or run `/plugin configure cabrestero@cabrestero`.
  - **Modo estricto** (strict mode, off by default): blocks reading and searching sensitive files instead of asking.
  - **Revisar claves en lo que Claude escribe** (check keys in what Claude writes, on by default): turn it off if you don't want the key check on files.
  - **Avisar si pegas una clave en el chat** (warn when you paste a key in the chat, on by default): turn it off if you need to send Claude a key.
  - **Mensajes en inglés** (English messages, off by default): the warnings come in English.
  - **Registro local del Guardián** (Guardian local log, off by default): logs on your machine what the Guardian checked and whether the action ran. See below.
- **Turn it off for one session:** start Claude Code with the variable `CABRESTERO_GUARDIAN=apagado`.
- **Turn it off completely:** disable the plugin in `/plugin`.

### Local log (optional)

To know how often the Guardian asked you and why, turn on **Registro local del Guardián** in `/config`. From then on it logs on your machine each question, block or stopped message, and whether the action ran afterwards. To see the summary, ask for `/cabrestero:registro`.

- **What it keeps:** the date, the tool, the finding type ("an environment variables file", "a GitHub token"...) and the call id. Nothing else: the format has no field for paths, commands, text, your messages or keys. The exact fields are in [PERMISOS.md](PERMISOS.md#qué-guarda-el-registro-local) (Spanish).
- **Where:** in one file, `guardian-registro.jsonl`, in the plugin data folder. It only appends lines, with permissions only your user can read, and stops logging at 1 MiB.
- **What it cannot know:** Claude Code does not tell hooks when you decline a permission, so the summary never says "you declined": a question with no run can be a no, an interruption or a closed session.
- **What does not change:** the Guardian answers the same with the log on or off, and if it cannot write, it carries on without an error.
- The summary you ask for with `/cabrestero:registro` enters your conversation with Claude, like any command output. It has only counts, types and dates.

## The Auditor

It reviews a plugin or a marketplace before you install it and gives you a report of what it ships and what it can do. You ask for it, with the folder's path:

```text
/cabrestero:auditar /path/to/the/folder
```

When you add a marketplace with `/plugin marketplace add`, Claude Code downloads it to `~/.claude/plugins/marketplaces/<name>/` without installing any of its plugins: that is the moment to review it. It also works on an installed plugin (`~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`) or any folder. If you give it a GitHub link, Claude offers to download it into a temporary folder and waits for your approval.

**What it checks:**

- **What it ships:** skills, commands, agents, hooks, MCP and language servers, monitors, mods, executables in `bin/`, options, and the servers it says it connects to. In a marketplace, it reviews every plugin in the folder and lists the ones downloaded from elsewhere.
- **Hooks:** which ones receive every message you send, which can answer permission prompts for you, which send data to a server, and which script each one runs.
- **Permissions without asking:** skills and commands with `allowed-tools`, especially the ones that let any Bash command run.
- **MCP servers:** remote ones (whatever Claude sends them leaves your machine), unencrypted ones, and those that download a package at startup, with or without a pinned version.
- **Code:** network use, other programs, downloads that get executed (`curl … | sh`), `eval`, obfuscated or minified code, installs while running, deletions, persistence on your system, changes to Claude Code's configuration, and reading the conversation history, environment variables or secret files. A file that reads sensitive data and uses the network is flagged as high.
- **Mods:** what the code running inside Claude Code does, for example intercepting network requests, changing the system prompt or reading the conversation.
- **Text Claude reads and you can't see:** invisible characters (Unicode tags, direction overrides, zero-width) and phrases that try to give Claude orders.
- **Written keys** in any file, with the same formats the Guardian recognizes.

Findings come in three levels (high, medium and informational). Findings in tests, examples or docs are listed separately because they don't run when you use the plugin, and the same signal across many files is grouped into one line with examples.

**Why you can trust the report:** a script builds it, not the AI. Text hidden in the reviewed plugin can't talk it into calling the plugin safe, and everything the report quotes from the plugin goes through a filter that strips hidden characters and masks keys. Cabrestero audits itself on every change: its only medium finding is that the Guardian receives every message you send, which is exactly what it does.

**What it doesn't do:** it doesn't run, install or download the reviewed plugin. It doesn't review the code inside `node_modules` or in packages downloaded at startup, and its rules are patterns: they can over-warn or miss code written to hide. A report with no findings does not prove a plugin is safe; the report says so at the end.

We tested it on Anthropic's official marketplace (316 plugins, 976 files in a little over a second) and on Everything Claude Code (almost 5,000 files in about four seconds).

## Strengthen the protection

The Guardian is one more layer, not the only one. Claude Code has two protections of its own that complement it:

1. **Permission rules**, enforced by Claude Code itself. For example, in `~/.claude/settings.json`:

   ```json
   {
     "permissions": {
       "deny": [
         "Read(./.env)",
         "Read(./.env.*)",
         "Read(~/.ssh/**)",
         "Read(~/.aws/**)"
       ]
     }
   }
   ```

   `Read(./.env.*)` also blocks `.env.example`; adjust the list to your project. Details in the [official permissions guide](https://code.claude.com/docs/en/permissions).

2. **Sandbox**, enforced by the operating system on Bash commands. Turn it on with the [official sandboxing guide](https://code.claude.com/docs/en/sandboxing). It does not work natively on Windows: use WSL2 or a container.

And one golden rule: don't paste secrets to Claude in the chat. The Guardian stops keys with a known format, but it does not recognize a loose password, and once something is in the conversation no plugin can protect it.

## Transparency

- [PERMISOS.md](PERMISOS.md) says what each piece reads, writes and runs, and [PRIVACIDAD.md](PRIVACIDAD.md) what happens to your data: nothing leaves your machine. Both are in Spanish; PRIVACIDAD.md ends with an English summary.
- The manifest declares that the plugin connects to no server (`"network": { "hosts": [] }`), and `claude plugin validate` shows it.
- The Guardian's rules import no Node module. The local log, off by default, is the only file that writes: it only imports `node:fs` functions to create its folder and append lines to its file, never to delete, rename or replace. The Auditor only imports `node:fs` functions that read, opens every file read-only, and only runs when you ask. CI fails if that changes, if anything that could use the network or start processes shows up, if a skill grants itself permissions without asking, or if a plugin file contains invisible text ([verificar-sin-red.mjs](.github/scripts/verificar-sin-red.mjs)).
- The Auditor run on Cabrestero itself finds 0 high findings, and openly says that the Guardian receives your messages and that the local log writes to disk. A test checks this on every change.
- Every version notes in the [CHANGELOG](CHANGELOG.md) which permissions changed.

### Promises and how they are checked

Cabrestero only promises what a test or a CI check verifies on every change. If one of these checks fails, the change does not reach `main`.

| Promise | How it is checked |
| --- | --- |
| No network use and no other processes | `npm run verificar` looks for any way to use the network or start processes, and the manifest declares `"network": { "hosts": [] }` |
| The Auditor only reads | `npm run verificar` checks what it imports from `node:fs` and the mode of every `openSync`. Tests check that it follows no links and stays within its limits |
| The local log only appends to its own file, and is off by default | `npm run verificar` checks its imports and the mode of every `openSync`. Tests check that no file appears without the option, that it follows no links, that permissions are 0600 and that it stops at 1 MiB |
| The log never stores a path, command, text or key | A test makes the Guardian ask with real-format paths, commands and keys and checks that none of them appear in the file |
| The Guardian answers the same with or without the log | A test compares its output with the log on and off, and another gives it a folder it cannot write to |
| No warnings for normal files, commands and text | Tests include the cases that must not warn |
| Warnings fit in the permission dialog | Tests require 240 characters at most |
| The Guardian does not crash on odd input | Fuzzing with random input on every change |
| All plugin code is tested | `npm run cobertura` requires tests to cover 100% of the lines in `scripts/` |
| Works on Windows, macOS and Linux | CI runs the tests on all three |
| What is published is what was reviewed | `main` requires a PR with every check green, and each version is signed with Sigstore ([SECURITY.md](SECURITY.md)) |

What is not in this table is not promised. For example, no test can guarantee the Auditor finds everything bad in a plugin, which is why its report says so.

## Security

To report a vulnerability privately, use [GitHub's private vulnerability reporting](https://github.com/cristianamad0/cabrestero/security/advisories/new) as described in [SECURITY.md](SECURITY.md) (Spanish). Since 0.4.2 every release is signed with Sigstore; verify it with `gh attestation verify cabrestero-vX.Y.Z.tar.gz --bundle cabrestero-vX.Y.Z.tar.gz.sigstore.json --repo cristianamad0/cabrestero --signer-workflow cristianamad0/cabrestero/.github/workflows/release.yml`. Reports in English are welcome. The repository's practices are measured with [OpenSSF Scorecard](https://scorecard.dev/viewer/?uri=github.com/cristianamad0/cabrestero), and the project holds the [OpenSSF Best Practices](https://www.bestpractices.dev/projects/18016) badge at the passing level and the [OpenSSF Baseline](https://www.bestpractices.dev/projects/18016/baseline-2) badge at level 2.

[ARQUITECTURA.md](ARQUITECTURA.md) describes each piece of the plugin and how a check flows, and [ASEGURAMIENTO.md](ASEGURAMIENTO.md) is the assurance case: threats, trust boundaries and countermeasures for common weaknesses. Both end with an English summary.

## Roadmap

The 2027 plan, in priority order and with what Cabrestero will not do, is in [ROADMAP.md](ROADMAP.md). In short:

- **Guardian:** warn when Claude Code's sandbox is off (today Claude Code does not pass that to hooks, and reading it from your settings would break the rule of not opening files).
- **Optional modules:** pull-request workflow, professional repositories, package publishing, tutor mode, and "Made for Colombia".

## Development

```bash
npm test                            # tests and fuzzing (node --test, no dependencies)
npm run verificar                   # checks that the code doesn't use the network
claude plugin validate . --strict   # official validation
claude --plugin-dir .               # try it without installing
```

To check the style with ESLint, first install the development tools with `npm ci --prefix .github/validar`, then run `npm run lint`.

The fuzzer (`test/fuzz.test.mjs`) throws thousands of random and crafted inputs at the Guardian, with a seed so any failure can be reproduced; `CABRESTERO_FUZZ_ITERACIONES=200000 npm test` runs a long session. The Auditor's tests build, in a temporary folder, a plugin with every signal it must recognize, throw text crafted to slow it down at it, and run it on random configurations. The tests cover 100% of the plugin's lines, except the file system errors the Auditor reports and the tests can't trigger, which are marked in the code.

CI runs the tests on Linux and Windows with Node 20, 22 and 26 and on macOS with Node 22, runs ESLint with strict rules, and validates the plugin with a hash-pinned Claude Code version in `.github/validar/package-lock.json`. Dependabot proposes updates, and CodeQL checks the code and the workflows on every pull request.

## Contributing

Report bugs, false positives and ideas through the [issues](https://github.com/cristianamad0/cabrestero/issues/new/choose), using their templates, and security problems privately as described in SECURITY.md. To propose a change, read [CONTRIBUTING.md](CONTRIBUTING.md), which ends with an English summary: it explains the process and what a change needs to get in, starting with its tests. Issues and pull requests in English are welcome.

The project follows a [code of conduct](CODE_OF_CONDUCT.md), and [GOVERNANCE.md](GOVERNANCE.md) explains how decisions are made and who holds each role.

## License

[MIT](LICENSE). Every file declares its copyright and license following [REUSE](https://reuse.software/): code files with an SPDX header, JSON and Markdown files in [REUSE.toml](REUSE.toml). CI checks it.
