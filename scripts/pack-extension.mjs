// Packs the extension twice: for installing by hand, and for the stores.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Windows' own tar writes zip files; the one in Git Bash does not.
const tar = process.platform === "win32" ? join(process.env.SystemRoot, "System32", "tar.exe") : "bsdtar";
const FILES = ["manifest.json", "panel.js", "reader.js", "icons"];
const pack = (folder, zip) => execFileSync(tar, ["-a", "-cf", resolve(zip), "-C", folder, ...FILES]);

pack("extension", "public/kripto-takip-eklenti.zip");

const temp = mkdtempSync(join(tmpdir(), "kripto-takip-"));
cpSync("extension", temp, { recursive: true });
const manifest = JSON.parse(readFileSync(join(temp, "manifest.json"), "utf8"));
delete manifest.key; // Stores give their own id.
writeFileSync(join(temp, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
pack(temp, "store/kripto-takip-magaza.zip");
rmSync(temp, { recursive: true });
