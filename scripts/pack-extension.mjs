// Packs the extension twice: for installing by hand, and for the stores.
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// Windows' own tar writes zip files; the one in Git Bash does not.
const tar = process.platform === "win32" ? join(process.env.SystemRoot, "System32", "tar.exe") : "bsdtar";
const FILES = ["manifest.json", "app.js", "bridge.js", "icons"];
const pack = (zip, from, files) => execFileSync(tar, ["-a", "-cf", resolve(zip), "-C", from, ...files]);

// By hand: one folder in the zip, so that unpacking never scatters the files.
const FOLDER = "kripto-takip";
const outer = mkdtempSync(join(tmpdir(), "kripto-takip-"));
const temp = join(outer, FOLDER);
cpSync("extension", temp, { recursive: true });
// The copy used when the site's own file cannot be loaded.
cpSync("public/eklenti/app.js", join(temp, "app.js"));
pack("public/kripto-takip-eklenti.zip", outer, [...FILES, "loader.js"].map((f) => `${FOLDER}/${f}`));

const manifest = JSON.parse(readFileSync(join(temp, "manifest.json"), "utf8"));
delete manifest.key; // Stores give their own id.
// Stores forbid code from elsewhere, and update the extension themselves.
manifest.content_scripts[1].js = ["app.js"];
// The store page follows these languages.
Object.assign(manifest, { default_locale: "en", name: "__MSG_name__", description: "__MSG_description__" });
cpSync("store/_locales", join(temp, "_locales"), { recursive: true });
writeFileSync(join(temp, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
// Stores want the manifest at the top.
pack("store/kripto-takip-magaza.zip", temp, [...FILES, "_locales"]);
rmSync(outer, { recursive: true });
