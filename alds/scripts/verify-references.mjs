#!/usr/bin/env node
// Check the external reference catalog (alds/catalog/external-references.json) against the source
// list's own data file, so every attribution, link and flag is traceable to the pinned commit.
//
//   curl.exe -L -o "$env:TEMP\videos.json" https://raw.githubusercontent.com/yihui-dev/awesome-opus5-5-videos/<commit>/data/videos.json
//   node alds/scripts/verify-references.mjs --data "$env:TEMP\videos.json"
//
// (Download with curl.exe, not `> file` in Windows PowerShell 5.1: that writes UTF-16 and can damage
// non-English text on the way through the console.)
//
// The data file is read as JSON only (nothing from it is executed) and is not kept in the repo.
// Checks per reference: creator handle and profile link, post link, remake link and flag, prompt
// availability flag, source category and tags, date added. It also checks that no ALDS-written text
// (title, note, techniques, applications) repeats 40 or more characters of the creator's prompt.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const dataArg = args[args.indexOf("--data") + 1];
if (!args.includes("--data") || !dataArg) {
  console.error("usage: node alds/scripts/verify-references.mjs --data <path to videos.json at the pinned commit>");
  process.exit(2);
}
const catalog = JSON.parse(readFileSync(join(repo, "alds", "catalog", "external-references.json"), "utf8"));
const raw = readFileSync(dataArg);
if ((raw[0] === 0xff && raw[1] === 0xfe) || (raw[0] === 0xfe && raw[1] === 0xff)) {
  console.error(
    `${dataArg} is UTF-16 (Windows PowerShell 5.1 writes that with "> file", and may already have damaged non-English text).\n` +
      "Download it again with curl.exe -L -o <file> <raw URL> (see the top of this script).",
  );
  process.exit(2);
}
const source = new Map(JSON.parse(raw.toString("utf8").replace(/^﻿/, "")).map((v) => [v.slug, v]));
const truthy = (v) => v === true || v === "True" || v === "true";
const norm = (s) => String(s ?? "").toLowerCase().replace(/\s+/g, " ");

const problems = [];
for (const r of catalog.items) {
  const s = source.get(r.slug);
  const bad = (what) => problems.push(`${r.id}: ${what}`);
  if (!s) {
    bad("slug not in the source data");
    continue;
  }
  if (r.creator.handle !== s.author) bad(`creator ${r.creator.handle} ≠ ${s.author}`);
  if (r.creator.url !== s.author_url) bad(`creator link ${r.creator.url} ≠ ${s.author_url}`);
  if (r.links.post !== s.post_url) bad(`post link ${r.links.post} ≠ ${s.post_url}`);
  const remake = truthy(s.has_remake) ? s.skillry_url : null;
  if (r.links.remake !== remake) bad(`remake link ${r.links.remake} ≠ ${remake}`);
  if (r.prompt !== (truthy(s.prompt_partial) ? "partial" : "full")) bad(`prompt flag ${r.prompt} ≠ prompt_partial ${s.prompt_partial}`);
  if (r.sourceCategory !== s.category) bad(`source category ${r.sourceCategory} ≠ ${s.category}`);
  if (JSON.stringify(r.sourceTech) !== JSON.stringify(s.tech_tags ?? [])) bad(`source tags ${r.sourceTech} ≠ ${s.tech_tags}`);
  if (r.added !== s.added) bad(`added ${r.added} ≠ ${s.added}`);
  const prompt = norm(s.prompt);
  for (const text of [r.title, r.note, ...r.techniques, ...r.applications].map(norm)) {
    for (let i = 0; i + 40 <= text.length; i++) {
      if (prompt.includes(text.slice(i, i + 40))) {
        bad(`ALDS text repeats the creator's prompt: "${text.slice(i, i + 40)}…"`);
        break;
      }
    }
  }
}

console.log(`source: ${catalog.source.list} @ ${catalog.source.commit.slice(0, 7)} (${source.size} entries in the data file)`);
console.log(`references: ${catalog.items.length}, problems: ${problems.length}`);
for (const p of problems) console.log(`  ✗ ${p}`);
process.exit(problems.length ? 1 : 0);
