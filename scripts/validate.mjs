#!/usr/bin/env node
/**
 * Validation for the pi-freebuff Pi package.
 *
 * Checks that the package manifest is coherent, that every declared Pi resource
 * exists, and that the extension actually loads and registers what it promises.
 *
 * Run with `npm test` (alias: `npm run validate`). Requires the host packages
 * listed in peerDependencies to be installed, which npm does automatically.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const failures = [];
const checks = [];

function check(label, fn) {
  try {
    const detail = fn();
    checks.push({ ok: true, label, detail });
  } catch (error) {
    checks.push({ ok: false, label, detail: error instanceof Error ? error.message : String(error) });
    failures.push(label);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readManifest() {
  const path = resolve(root, "package.json");
  assert(existsSync(path), "package.json is missing");
  return JSON.parse(readFileSync(path, "utf8"));
}

const manifest = readManifest();

check("manifest: required fields", () => {
  assert(typeof manifest.name === "string" && manifest.name.length > 0, "name is required");
  assert(/^\d+\.\d+\.\d+/.test(manifest.version), `version must be semver, got ${manifest.version}`);
  assert(manifest.license, "license is required");
  assert(manifest.repository?.url, "repository.url is required");
  return `${manifest.name}@${manifest.version}`;
});

check("manifest: pi-package keyword", () => {
  assert(Array.isArray(manifest.keywords), "keywords must be an array");
  assert(manifest.keywords.includes("pi-package"), "keywords must include 'pi-package'");
  return manifest.keywords.join(", ");
});

check("manifest: node engine", () => {
  assert(manifest.engines?.node, "engines.node is required");
  assert(manifest.type === "module", "type must be 'module' for ESM extensions");
  return `node ${manifest.engines.node}, ${manifest.type}`;
});

check("manifest: pi resources exist", () => {
  const resources = manifest.pi?.extensions ?? [];
  assert(resources.length > 0, "pi.extensions must list at least one extension");
  for (const resource of resources) {
    assert(!resource.includes("*"), `pi.extensions must use explicit paths, got ${resource}`);
    const absolute = resolve(root, resource);
    assert(existsSync(absolute), `pi.extensions entry does not exist: ${resource}`);
  }
  return resources.join(", ");
});

check("manifest: published files cover resources", () => {
  const files = manifest.files;
  assert(Array.isArray(files), "files must be an array");
  for (const resource of manifest.pi?.extensions ?? []) {
    const relative = resource.replace(/^\.\//, "");
    assert(files.includes(relative), `${relative} is declared in pi.extensions but not listed in files`);
  }
  assert(files.includes("README.md"), "README.md must be published");
  assert(files.includes("LICENSE"), "LICENSE must be published");
  return files.join(", ");
});

check("manifest: host packages are peers, not dependencies", () => {
  const host = [
    "@earendil-works/pi-ai",
    "@earendil-works/pi-agent-core",
    "@earendil-works/pi-coding-agent",
    "@earendil-works/pi-tui",
    "typebox",
  ];
  const peers = Object.keys(manifest.peerDependencies ?? {});
  const deps = Object.keys(manifest.dependencies ?? {});
  for (const name of host) {
    if (!peers.includes(name)) continue;
    assert(!deps.includes(name), `${name} is both a dependency and a peerDependency`);
  }
  return peers.join(", ");
});

check("changelog: has entries", () => {
  const path = resolve(root, "CHANGELOG.md");
  assert(existsSync(path), "CHANGELOG.md is missing");
  const text = readFileSync(path, "utf8");
  assert(/^## \[?\d+\.\d+\.\d+/m.test(text), "CHANGELOG.md needs at least one version heading");
  return "ok";
});

const extensionPath = resolve(root, "extensions/freebuff.js");

check("extension: file present", () => {
  assert(existsSync(extensionPath), "extensions/freebuff.js is missing");
  return `${Buffer.byteLength(readFileSync(extensionPath, "utf8"))} bytes`;
});

const mod = await import(pathToFileURL(extensionPath).href).catch((error) => {
  failures.push("extension: module evaluation");
  checks.push({ ok: false, label: "extension: module evaluation", detail: error.message });
  return undefined;
});

check("extension: exports", () => {
  assert(mod, "extension failed to evaluate");
  assert(typeof mod.default === "function", "default export must be the extension factory");
  assert(typeof mod.createFreebuffProvider === "function", "createFreebuffProvider must be exported");
  return "default, createFreebuffProvider";
});

check("extension: registers provider, command and hooks", () => {
  assert(mod, "extension failed to evaluate");

  const registered = { providers: [], commands: [], events: new Map(), tools: [] };

  const pi = {
    registerProvider(provider) {
      registered.providers.push(provider);
    },
    registerCommand(name, definition) {
      registered.commands.push({ name, definition });
    },
    registerTool(tool) {
      registered.tools.push(tool);
    },
    getAllTools() {
      return [];
    },
    on(event, handler) {
      const list = registered.events.get(event) ?? [];
      list.push(handler);
      registered.events.set(event, list);
    },
  };

  mod.default(pi);

  assert(registered.providers.length === 1, "expected exactly one registered provider");
  const provider = registered.providers[0];
  assert(provider.id === "freebuff", `provider id must be 'freebuff', got ${provider.id}`);
  assert(typeof provider.baseUrl === "string" && provider.baseUrl.startsWith("https://"), "provider needs an https baseUrl");
  assert(typeof provider.auth?.oauth?.login === "function", "provider needs an oauth login function");
  assert(typeof provider.refreshModels === "function", "provider needs refreshModels");
  assert(typeof provider.stream === "function", "provider needs stream");
  assert(typeof provider.streamSimple === "function", "provider needs streamSimple");

  assert(registered.commands.length === 1, "expected exactly one registered command");
  const command = registered.commands[0];
  assert(command.name === "freebuff", `command must be 'freebuff', got ${command.name}`);
  assert(typeof command.definition.handler === "function", "command needs a handler");
  assert(typeof command.definition.getArgumentCompletions === "function", "command needs completions");

  for (const event of ["session_start", "agent_end", "model_select", "session_shutdown"]) {
    assert(registered.events.has(event), `missing hook: ${event}`);
  }

  // session_start also registers the official tool set, which must stay unique by name.
  for (const handler of registered.events.get("session_start")) {
    handler({}, { hasUI: false, ui: { notify() {} } });
  }

  const names = registered.tools.map((tool) => tool.name);
  assert(names.length > 0, "session_start did not register the official tool set");
  assert(new Set(names).size === names.length, "duplicate tool names registered");

  return `${provider.id}, /${command.name}, ${registered.events.size} hooks, ${names.length} tools`;
});

check("extension: no bundled host packages", () => {
  const text = readFileSync(extensionPath, "utf8");
  assert(!/from\s+["']\.\/node_modules/.test(text), "extension must not import from a local node_modules");
  return "ok";
});

const width = Math.max(...checks.map((entry) => entry.label.length));
for (const entry of checks) {
  const mark = entry.ok ? "PASS" : "FAIL";
  process.stdout.write(`${mark}  ${entry.label.padEnd(width)}  ${entry.detail}\n`);
}

process.stdout.write(`\n${checks.length - failures.length}/${checks.length} checks passed\n`);

if (failures.length > 0) {
  process.stdout.write(`\nFailed:\n${failures.map((label) => `  - ${label}`).join("\n")}\n`);
  process.exitCode = 1;
}
