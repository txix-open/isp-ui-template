# Project generator

Requires Node.js LTS. Run from the template, or invoke its CLI from any directory:

```sh
npm run create -- ../orders-ui --preset isp-app --title "Orders" --yes
node /path/to/isp-ui-template/bin/create-isp-ui.mjs ../orders-ui --preset isp-app --yes
```

| Option | Default / behavior |
| --- | --- |
| `<directory>` | Required new output directory; existing directories are refused |
| `--preset minimal\|isp-app\|isp-admin` | `minimal` |
| `--name <npm-name>` | Directory basename; scoped names supported |
| `--title <title>` | Package name; stored in `config.appName` and HTML title |
| `--public-path /path/` | `/`; normalizes trailing slash |
| `--nginx-port <1..65535>` | `8001`; nginx container port and config filename prefix |
| `--api-upstream <origin>` | Optional production proxy; HTTP(S) host/port only |
| `--section <contract.json>` | Generate a CRUD section in the new project; ISP presets only |
| `--install` | Run `npm ci` after generation |
| `--no-install` | Default: files only |
| `--verify` | Install, then run `npm run check` and `npm run build`; failure preserves files |
| `--demo` | ISP presets only; install, then run the demo smoke test (`npm run test:browser`) |
| `--yes` | Skip interactive prompts |
| `--help`, `-h` | Usage |

**Default `PUBLIC_PATH` is `/`. Change it only when the user explicitly specifies a deployment path. Never infer it from the directory, package name, application title, or routes.**

For agents, omit `--public-path` unless the user explicitly supplies it. A request to create `orders-ui` does not imply `/orders-ui/`. Do not ask for a path when the default suffices.

The generator copies an allowlist, resets runtime config, creates `.env` from safe examples, synchronizes manifest/lock metadata and writes standalone instructions and CI. It excludes local env files, dependencies, builds, Git history and symlinks. Installation failure preserves generated files; retry `npm ci` there. No automatic Git operations or npm publication.

```sh
cd ../orders-ui
npm ci
npm run check
npm run build
```

Use `npm run dev:demo` for ISP demo presets; normal dev/production requires real APIs. Confirm backend contracts before connecting a product.

`--section` validates the contract before creating anything, infers the preset from it when `--preset` is omitted, and generates the section after the project exists. A section failure keeps the project and exits non-zero. The contract and `generate:section` details are in the root README. `--verify` and `--demo` imply installation; both stop at the first failing step and preserve project files.

Deployment uses `/opt/msp/<unscoped-package-name><PUBLIC_PATH>` and `cfg/<nginx-port>_<unscoped-package-name>.conf`. For `--name order-ui --nginx-port 8001`, the file is `cfg/8001_order-ui.conf`. Dockerfile, nginx `listen`, `EXPOSE` and entrypoint references are updated together. Vite dev ports keep their preset defaults. Production `--api-upstream` is independent of dev `PROXY_URL`. See [deployment](deployment.md).
