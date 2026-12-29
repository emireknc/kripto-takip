// Packs the extension twice: for installing by hand, and for the stores.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Windows' own tar writes zip files; the one in Git Bash does not.
const tar = process.platform === "win32" ? join(process.env.SystemRoot, "System32", "tar.exe") : "bsdtar";
const FILES = ["manifest.json", "app.js", "bridge.js", "icons"];
const pack = (files, zip) => execFileSync(tar, ["-a", "-cf", resolve(zip), "-C", temp, ...files]);

const temp = mkdtempSync(join(tmpdir(), "kripto-takip-"));
cpSync("extension", temp, { recursive: true });
// The copy used when the site's own file cannot be loaded.
cpSync("public/eklenti/app.js", join(temp, "app.js"));
pack([...FILES, "loader.js"], "public/kripto-takip-eklenti.zip");

const manifest = JSON.parse(readFileSync(join(temp, "manifest.json"), "utf8"));
delete manifest.key; // Stores give their own id.
// Stores forbid code from elsewhere, and update the extension themselves.
manifest.content_scripts[0].js = ["bridge.js"];
writeFileSync(join(temp, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
pack(FILES, "store/kripto-takip-magaza.zip");
rmSync(temp, { recursive: true });
