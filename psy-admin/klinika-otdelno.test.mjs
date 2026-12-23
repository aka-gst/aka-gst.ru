import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { isClinicHost, markDemoLink } from "./widget-contract.js";

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, "..");
const read = (name) => readFileSync(join(here, name), "utf8");
// Две двери выкладки портфолио; у каждой берём исключения из её собственного текста.
const doors = ["deploy.sh", "tools/vylozhit.sh"];
const exclusionsOf = (door) => readFileSync(join(site, door), "utf8").replace(/^\s*#.*$/gm, "")
  .match(/--(?:exclude|include)(?:-from)?=(?:'[^']*'|[^\s"']+)/g)
  .map((arg) => arg.replaceAll("'", "").replace("=psy-admin/tools", `=${here}/tools`));

// Всё, что тянет за собой загрузчик, — обходом ссылок, а не списком по памяти.
function clinicFiles() {
  const found = new Set(["psy-widget.js"]);
  for (const name of found) {
    if (!name.endsWith(".js")) continue;
    for (const [, next] of read(name).matchAll(/["'`]\.\/([\w./-]+\.(?:js|css|wav|mp3))/g)) found.add(next);
  }
  return [...found];
}

// Витрина выкладывается настоящим rsync с настоящими исключениями во временную папку.
function deployShowcase(args) {
  const box = mkdtempSync(join(tmpdir(), "klinika-"));
  const target = join(box, "srv");
  try {
    mkdirSync(join(box, "src"));
    mkdirSync(target);
    cpSync(here, join(box, "src/psy-admin"), { recursive: true });
    cpSync(here, join(target, "psy-admin"), { recursive: true });
    for (const name of [...clinicFiles(), "index.html"]) writeFileSync(join(box, "src/psy-admin", name), "СЛОМАНО");
    execFileSync("rsync", ["-a", "--checksum", ...args, "psy-admin", `${target}/`], { cwd: join(box, "src") });
    const broken = (name) => readFileSync(join(target, "psy-admin", name), "utf8") === "СЛОМАНО";
    return { clinic: clinicFiles().filter(broken), page: broken("index.html") };
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
}

for (const door of doors) {
  test(`${door}: сломанная выкладка портфолио не доходит до файлов сайта центра`, () => {
    assert.ok(clinicFiles().length >= 8, clinicFiles().join());
    assert.deepEqual(deployShowcase(exclusionsOf(door)), { clinic: [], page: true });
  });
}

test("контроль: без исключений та же выкладка ломает все файлы центра", () => {
  for (const door of doors) {
    const old = exclusionsOf(door).filter((arg) => !arg.includes("fayly-kliniki"));
    assert.deepEqual(deployShowcase(old).clinic, clinicFiles(), door);
  }
});

test("каждый модуль центра разрешён ему в Caddyfile", () => {
  const allowed = readFileSync(join(site, "Caddyfile"), "utf8").match(/@orion_widget_assets \{\s*path ([^\n]+)/)[1].split(" ");
  for (const name of clinicFiles().filter((file) => file.endsWith(".js"))) assert.ok(allowed.includes(`/psy-admin/${name}`), name);
});

test("настоящий помощник только на домене центра", () => {
  for (const host of ["orion-center.ru", "www.orion-center.ru", "ORION-CENTER.RU"]) assert.equal(isClinicHost(host), true, host);
  for (const host of ["aka-gst.ru", "www.aka-gst.ru", "localhost", "", "orion-center.ru.evil.example", "notorion-center.ru"]) assert.equal(isClinicHost(host), false, host);
});

test("ссылка на форму записи с витрины помечена, с сайта центра — нет", () => {
  const form = "https://aka-gst.ru/psy-admin/booking/?kind=seminar";
  assert.equal(markDemoLink(form, false), `${form}&demo=1`);
  assert.equal(markDemoLink(form, true), form);
  assert.equal(markDemoLink("https://orion-center.ru/schedule", false), "https://orion-center.ru/schedule");
});

test("команда помощника выкладывает его и возвращает прежнюю версию", () => {
  if (process.env.VIDZHET_KOPII) return; // этот же файл запускает сама команда — не заходим по второму кругу
  const box = mkdtempSync(join(tmpdir(), "vidzhet-"));
  try {
    const live = join(box, "srv/psy-admin");
    cpSync(here, live, { recursive: true });
    writeFileSync(join(live, "psy-widget.js"), "ПРЕЖНЯЯ");
    writeFileSync(join(live, "index.html"), "СТРАНИЦА");
    const run = (flag) => execFileSync("sh", [join(here, "tools/vylozhit-vidzhet.sh"), flag], {
      encoding: "utf8",
      env: { ...process.env, NODE_TEST_CONTEXT: "", DEPLOY_HOST: "", DEPLOY_ROOT: join(box, "srv"), VIDZHET_KOPII: join(box, "kopii") },
    });
    run("--go");
    for (const name of clinicFiles()) assert.deepEqual(readFileSync(join(live, name)), readFileSync(join(here, name)), name);
    assert.equal(readFileSync(join(live, "index.html"), "utf8"), "СТРАНИЦА");
    run("--otkat");
    assert.equal(readFileSync(join(live, "psy-widget.js"), "utf8"), "ПРЕЖНЯЯ");
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
});
