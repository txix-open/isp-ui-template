#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'

import {
  createProject,
  installDependencies,
  presets,
  runScript
} from '../generator/create-project.mjs'
import { generateSection, parseContract } from '../generator/create-section.mjs'

const help = `Create an ISP UI project (Node.js LTS)

  npm run create -- <directory> [options]
  node /path/to/isp-ui-template/bin/create-isp-ui.mjs <directory> [options]

  --preset <minimal|isp-app|isp-admin>  Default: minimal
  --name <npm-name>                    Default: directory basename
  --title <title>                      Default: package name
  --public-path </path/>               Default: /; never inferred from names
  --api-upstream <http(s)://host:port>  Enable production nginx proxy
  --nginx-port <1..65535>              Container nginx port (default: 8001)
  --section <contract.json>            Generate a CRUD section in the new project (ISP presets)
  --install                           Run npm ci after creation
  --no-install                        Files only (default)
  --verify                            Install, then run npm run check and npm run build
  --demo                              ISP presets only; run the demo smoke test after install
  --yes                               Skip prompts
  --help, -h                          Usage

Existing directories are refused. No Git operations or npm publication.
`

function parseArgs(args) {
  const options = {}
  const seen = new Set()
  const values = new Map([
    ['preset', 'preset'],
    ['name', 'name'],
    ['title', 'title'],
    ['public-path', 'publicPath'],
    ['api-upstream', 'apiUpstream'],
    ['nginx-port', 'nginxPort'],
    ['section', 'section']
  ])
  for (let index = 0; index < args.length; index++) {
    const argument = args[index]
    if (argument === '--help' || argument === '-h') {
      options.help = true
      continue
    }
    if (
      ['--install', '--no-install', '--yes', '--verify', '--demo'].includes(
        argument
      )
    ) {
      const key = {
        '--yes': 'yes',
        '--install': 'install',
        '--no-install': 'install',
        '--verify': 'verify',
        '--demo': 'demo'
      }[argument]
      if (seen.has(key)) throw new Error(`Duplicate option: ${argument}`)
      seen.add(key)
      options[key] = argument !== '--no-install'
      continue
    }
    if (argument.startsWith('--')) {
      const equals = argument.indexOf('=')
      const flag = equals < 0 ? argument.slice(2) : argument.slice(2, equals)
      const key = values.get(flag)
      if (!key) throw new Error(`Unknown option: --${flag}`)
      if (seen.has(key)) throw new Error(`Duplicate option: --${flag}`)
      seen.add(key)
      const value = equals < 0 ? args[++index] : argument.slice(equals + 1)
      if (value === undefined || value.startsWith('--') || !value.trim())
        throw new Error(`Option --${flag} requires a value`)
      options[key] = value
      continue
    }
    if (argument.startsWith('-')) throw new Error(`Unknown option: ${argument}`)
    if (options.directory !== undefined)
      throw new Error('Specify one project directory')
    options.directory = argument
  }
  return options
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(help)
    return
  }
  let contract
  if (options.section) {
    try {
      contract = parseContract(
        JSON.parse(await readFile(options.section, 'utf8'))
      )
    } catch (error) {
      throw new Error(`Section contract: ${error.message}`)
    }
    if (options.preset && options.preset !== contract.preset)
      throw new Error(
        `Preset mismatch: --preset ${options.preset} vs contract preset ${contract.preset}`
      )
    options.preset ??= contract.preset
    if (options.preset === 'minimal')
      throw new Error('Sections require the isp-app or isp-admin preset')
  }
  if (!options.yes && process.stdin.isTTY && process.stdout.isTTY) {
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout
    })
    try {
      options.directory ??=
        (await prompt.question('Project directory [my-isp-app]: ')).trim() ||
        'my-isp-app'
      if (!options.preset) {
        console.log(
          '1. minimal: small SPA\n2. isp-app: custom ISP shell\n3. isp-admin: AdminBase'
        )
        const choice = (await prompt.question('Preset [1]: ')).trim() || '1'
        options.preset = presets[Number(choice) - 1] || choice
      }
      if (!options.title)
        options.title =
          (await prompt.question('App title [package name]: ')).trim() ||
          undefined
      if (!options.publicPath)
        options.publicPath =
          (await prompt.question('Public path [/]: ')).trim() || '/'
    } finally {
      prompt.close()
    }
  }
  if (!options.directory)
    throw new Error('Specify a new directory. Usage: npm run create -- --help')
  if (options.demo && (options.preset ?? 'minimal') === 'minimal')
    throw new Error('Demo requires the isp-app or isp-admin preset')
  const result = await createProject(options)
  let section
  if (contract) {
    try {
      section = await generateSection({
        directory: result.directory,
        contract
      })
    } catch (error) {
      console.error(
        `Project created in ${result.directory}, but section generation failed: ${error.message}`
      )
      process.exitCode = 1
      return
    }
  }
  if (options.install || options.verify || options.demo) {
    try {
      await installDependencies(result.directory)
      if (options.verify) {
        await runScript(result.directory, 'check')
        await runScript(result.directory, 'build')
      }
      if (options.demo) await runScript(result.directory, 'test:browser')
    } catch (error) {
      console.error(
        `Project files preserved in ${result.directory}: ${error.message}`
      )
      process.exitCode = 1
      return
    }
  }
  console.log(
    `\nCreated ${result.name} (${result.preset}) in ${result.directory}`
  )
  if (section)
    console.log(
      `Section ${section.routeComponent}: route ${section.route}, API ${section.apiName}.`
    )
  const quote = (value) => `'${value.replace(/'/g, "'\\''")}'`
  console.log(
    `\n  cd ${quote(result.directory)}\n${options.install || options.verify || options.demo ? '' : '  npm ci\n'}  ${result.command}`
  )
  console.log(`\n  http://localhost:${result.port}${result.publicPath}`)
  if (result.preset !== 'minimal')
    console.log(
      '  Demo: editor@example.test or viewer@example.test, password demo.'
    )
  console.log(
    `\nDocker: /opt/msp/${result.deploymentName}${result.publicPath}; nginx: cfg/${result.nginxConfig}.`
  )
}

main().catch((error) => {
  console.error(`Error: ${error.message}`)
  process.exitCode = 1
})
