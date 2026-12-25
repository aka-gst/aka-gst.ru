import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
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

// Выкладка целиком, с настоящим скриптом, но в папку вместо сервера. Код едет копией дерева
// в отдельном репозитории: незакоммиченная правка в рабочем проверке не мешает.
test("команда помощника: план ничего не меняет, выкладка полная, откат возвращает прежнее", () => {
  if (process.env.VYLOZHIT_VIDZHET) return; // этот же файл запускает сама команда — не заходим по второму кругу
  const box = mkdtempSync(join(tmpdir(), "vidzhet-"));
  try {
    const repo = join(box, "repo");
    const live = join(box, "srv/psy-admin");
    const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.org", ...args], { cwd: repo, encoding: "utf8" }).trim();
    const run = (...args) => spawnSync("sh", [join(repo, "psy-admin/tools/vylozhit-vidzhet.sh"), ...args], {
      encoding: "utf8",
      // Только окно: сервер и /orion3/ без docker и ssh не поднять, их проверяет стенд выкладки.
      env: { ...process.env, CHASTI: "okno", SAYT_BYL: previous, DEPLOY_HOST: "", DEPLOY_ROOT: join(box, "srv"), VIDZHET_KOPII: join(box, "kopii") },
    });
    const now = () => Object.fromEntries(clinicFiles().map((name) => [name, readFileSync(join(live, name), "utf8")]));
    for (const name of ["deploy.sh", "Caddyfile", "tools/vylozhit.sh", "psy-admin"]) cpSync(join(site, name), join(repo, name), { recursive: true });
    git("init", "-q");
    // Проверки сверяют окно с версией сайта из истории: копии нужны объекты настоящего репозитория.
    const history = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: site, encoding: "utf8" }).trim();
    writeFileSync(join(repo, ".git/objects/info/alternates"), `${join(history, "objects")}\n`);
    let previous = "";
    const loader = join(repo, "psy-admin/psy-widget.js");
    const newLoader = readFileSync(loader, "utf8");
    writeFileSync(loader, newLoader.replace(/psy-widget-\d+-\d+/, "psy-widget-20261003-2"));
    git("add", "-A"); git("commit", "-qm", "прежняя");
    previous = git("rev-parse", "HEAD");
    cpSync(join(repo, "psy-admin"), live, { recursive: true });
    writeFileSync(join(live, "index.html"), "СТРАНИЦА");
    const old = now();
    writeFileSync(loader, newLoader);

    assert.equal(run("--go").status, 1, "незакоммиченное не едет");
    assert.deepEqual(now(), old);
    git("commit", "-qam", "новая");

    const router = join(repo, "psy-admin/router.js");
    const good = readFileSync(router, "utf8");
    writeFileSync(router, good.replace("const REMEMBERED = 5;", "const REMEMBERED = 0;"));
    git("commit", "-qam", "поломка: окно забывает тревогу");
    assert.match(run("--go").stderr, /проверка красная: .*ugroza-zhizni/, "красная проверка останавливает выкладку");
    assert.deepEqual(now(), old);
    writeFileSync(router, good);
    git("commit", "-qam", "починка");

    assert.match(run().stdout, /okno: поедет новое, файлов 1 из 8\n {4}psy-widget\.js/);
    assert.deepEqual(now(), old, "план ничего не меняет");

    // Проверка один раз покраснела из-за загруженного Мака: повтор зелёный, выкладка идёт дальше.
    const voice = join(repo, "psy-admin/voice-clip.test.mjs");
    writeFileSync(voice, `import { existsSync as est, writeFileSync as pishi } from "node:fs";\nconst raz = ${JSON.stringify(join(box, "raz"))};\nif (!est(raz)) { pishi(raz, ""); throw new Error("Мак занят"); }\n${readFileSync(voice, "utf8")}`);
    const done = run("--go");
    assert.equal(done.status, 0, done.stderr);
    assert.equal(done.stdout.split("красная, повторяю").length - 1, 1, done.stdout);
    for (const name of clinicFiles()) assert.deepEqual(readFileSync(join(live, name)), readFileSync(join(repo, "psy-admin", name)), name);
    assert.equal(readFileSync(join(live, "index.html"), "utf8"), "СТРАНИЦА");
    const again = run("--go");
    assert.equal(again.status, 0, again.stderr);
    assert.match(again.stdout, /окно: уже новое/, "второй запуск не плодит копию новой версии под видом прежней");

    assert.equal(run("--otkat").status, 0, "план отката");
    assert.equal(readFileSync(join(live, "psy-widget.js"), "utf8"), newLoader, "план отката ничего не тронул");
    // Подсказка отката — готовая команда: выполняем её дословно из другой папки, без своих переменных.
    // Пустой DEPLOY_HOST даём и сами: подсказка без него пошла бы откатывать настоящий сервер.
    const hint = done.stdout.match(/откат: (.+--otkat --go)$/m)?.[1] ?? "";
    for (const name of ["CHASTI='okno'", `SAYT_BYL='${previous}'`, "SERVER_BYL=", "LLM_BYL=", "VIDZHET_SERVER=", `VIDZHET_KOPIYA='${join(box, "kopii")}`, "DEPLOY_HOST=''", `DEPLOY_ROOT='${join(box, "srv")}'`]) assert.ok(hint.includes(name), `в подсказке нет ${name}: ${hint}`);
    const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CHASTI|SAYT_BYL|SERVER_BYL|LLM_BYL|DEPLOY_|VIDZHET_)/.test(name)));
    const hinted = spawnSync("sh", ["-c", hint], { encoding: "utf8", cwd: box, env: { ...clean, DEPLOY_HOST: "" } });
    assert.equal(hinted.status, 0, hinted.stderr);
    assert.deepEqual(now(), old, "подсказка вернула прежнее");
    assert.equal(run("--otkat", "--go").status, 0);
    assert.deepEqual(now(), old);
    assert.equal(run("--otkat", "--go").status, 0, "повторный откат безвреден");
    assert.deepEqual(now(), old);

    writeFileSync(join(live, "router.js"), "ЧУЖАЯ ПРАВКА НА СЕРВЕРЕ");
    assert.equal(run("--go").status, 1, "чужую правку на бою не затираем");
    assert.equal(now()["router.js"], "ЧУЖАЯ ПРАВКА НА СЕРВЕРЕ");
    assert.equal(run("--otkat", "--go").status, 1, "откат чужую правку тоже не трогает");
    assert.equal(now()["router.js"], "ЧУЖАЯ ПРАВКА НА СЕРВЕРЕ");
  } finally {
    rmSync(box, { recursive: true, force: true });
  }
});
