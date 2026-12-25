import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, relative, sep } from "node:path";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const pages = "https://gstyleerp.github.io/g-style-app-project/";
const stamp = Date.now();

async function download(file) {
  const url = new URL(file.split("/").map(encodeURIComponent).join("/"), pages);
  url.searchParams.set("check", String(stamp));
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    if (file === "version.json" && response.status === 404) {
      throw new Error("На GitHub Pages ещё нет version.json. Дождитесь публикации новой сборки.");
    }
    throw new Error(`${file}: GitHub Pages вернул HTTP ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function parseVersion(data, source) {
  let version;
  try {
    version = JSON.parse(data.toString("utf8")).version;
  } catch {
    throw new Error(`${source}: получен некорректный version.json`);
  }
  if (typeof version !== "string" || !/^v\d{2}\.\d{2}\.\d{2}-\d{6}$/.test(version)) {
    throw new Error(`${source}: неверный формат версии`);
  }
  return version;
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

async function verifyFiles(remoteVersion) {
  const files = await readdir(dist, { recursive: true, withFileTypes: true });
  let count = 0;
  const mismatches = [];
  for (const file of files) {
    if (!file.isFile()) continue;
    const path = join(file.parentPath, file.name);
    const name = relative(dist, path).split(sep).join("/");
    const remote = name === "version.json" ? remoteVersion : await download(name);
    if (sha256(await readFile(path)) !== sha256(remote)) mismatches.push(name);
    count++;
  }
  if (mismatches.length) throw new Error("Отличаются файлы: " + mismatches.join(", "));
  console.log(`Совпадают все файлы сборки (${count}, SHA-256).`);
}

async function checkVersion() {
  const local = parseVersion(await readFile(join(dist, "version.json")), "Локальная сборка");
  console.log("Локальная сборка:", local);
  const data = await download("version.json");
  const published = parseVersion(data, "GitHub Pages");
  console.log("GitHub Pages:    ", published);
  if (local !== published) throw new Error("Версии не совпадают.");
  console.log("Версии совпадают.");
  if (process.argv.includes("--verify")) await verifyFiles(data);
}

checkVersion().catch((error) => {
  console.error(
    error.code === "ENOENT"
      ? "Нет локальной сборки с version.json. Выполните npm run build."
      : error.message,
  );
  process.exitCode = 1;
});
