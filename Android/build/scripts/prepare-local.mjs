// SPDX-License-Identifier: AGPL-3.0-only
// Prepares build/out for building the app with Gradle directly, without Docker (Windows, macOS,
// Linux). Does what the Dockerfiles' core, sdkjs-native and dictionaries stages do:
//   build/out/core-android/<abi>  core's libraries, prebuilt by core's CI for the pinned core
//                                 (checked against the SHA-256 in their manifest)
//   build/out/sdkjs               the sdkjs bundles the engine loads
//   build/out/dictionaries        the English dictionary and the index of the others
// Needs Node.js 20+, git and tar. Usage: node build/scripts/prepare-local.mjs [core] [sdkjs] [dictionaries]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'build/out');
const work = path.join(root, 'build/work');
const steps = process.argv.slice(2);
const wants = (step) => steps.length === 0 || steps.includes(step);
const git = (dir, ...args) => execFileSync('git', ['-C', path.join(root, dir), ...args], { encoding: 'utf8' }).trim();
const sha256 = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function core() {
    const base = 'https://s3.eu-central-4.ionoscloud.com/eo-build-assets/core/main';
    const tree = git('core', 'rev-parse', 'HEAD^{tree}');
    for (const abi of ['arm64-v8a', 'x86_64']) {
        const url = `${base}/android-${abi}/android/${tree}`;
        const response = await fetch(`${url}.json`);
        if (!response.ok) throw new Error(`No prebuilt core for tree ${tree} (${abi}): build it with Docker, see build/README.md`);
        const manifest = await response.json();
        const archive = path.join(work, `core-${abi}-${tree}.tar.gz`);
        fs.mkdirSync(work, { recursive: true });
        if (!fs.existsSync(archive) || sha256(archive) !== manifest.sha256) {
            console.log(`Downloading core for ${abi} (${Math.round(manifest.size / 1e6)} MB)`);
            const download = await fetch(`${url}.tar.gz`);
            if (!download.ok) throw new Error(`HTTP ${download.status} for ${url}.tar.gz`);
            fs.writeFileSync(archive, Buffer.from(await download.arrayBuffer()));
        }
        if (sha256(archive) !== manifest.sha256) throw new Error(`Wrong SHA-256: ${archive}`);
        const target = path.join(out, 'core-android', abi);
        fs.rmSync(target, { recursive: true, force: true });
        fs.mkdirSync(target, { recursive: true });
        // Relative paths: GNU tar takes "C:" for a host name
        execFileSync('tar', ['xzf', path.relative(target, archive).replaceAll('\\', '/')], { cwd: target, stdio: 'inherit' });
    }
}

function sdkjs() {
    const build = path.join(root, 'sdkjs/build');
    const deploy = path.join(work, 'sdkjs-package');
    const npm = (...args) => execFileSync('npm', args, {
        cwd: build, stdio: 'inherit', shell: process.platform === 'win32',
        env: { ...process.env, SDK_ADDONS: path.join(root, 'sdkjs-forms'), SKIP_DEVELOP: '1', BUILD_ROOT: deploy }
    });
    if (!fs.existsSync(path.join(build, 'node_modules'))) npm('ci', '--no-audit', '--no-fund');
    if (!process.env.SKIP_SDKJS_BUILD) npm('run', 'build');
    const from = path.join(deploy, 'sdkjs');
    const to = path.join(out, 'sdkjs');
    const copy = (base, name) => fs.cpSync(path.join(base, name), path.join(to, name), { recursive: true });
    fs.rmSync(to, { recursive: true, force: true });
    for (const editor of ['word', 'slide', 'cell']) for (const file of ['sdk-all-min.js', 'sdk-all.js']) copy(from, `${editor}/${file}`);
    copy(from, 'slide/themes');
    for (const file of fs.readdirSync(path.join(from, 'common/Native'))) if (file.endsWith('.js')) copy(from, `common/Native/${file}`);
    copy(from, 'common/libfont/engine/fonts_native.js');
    copy(from, 'pdf/src/engine/drawingfile_native.js');
    for (const name of ['common/SmartArts/SmartArtDrawing', 'common/SmartArts/SmartArtData', 'common/Charts/ChartStyles.js', '3DPARTY.md']) copy(path.join(root, 'sdkjs'), name);
}

function dictionaries() {
    const from = path.join(root, 'dictionaries');
    const to = path.join(out, 'dictionaries');
    const commit = git('dictionaries', 'rev-parse', 'HEAD');
    const index = { commit, url: 'https://raw.githubusercontent.com/Euro-Office/dictionaries', languages: {}, files: {} };
    for (const name of fs.readdirSync(from).sort()) {
        const file = (extension) => path.join(from, name, `${name}.${extension}`);
        if (!['aff', 'dic', 'json'].every((extension) => fs.existsSync(file(extension)))) continue;
        index.languages[name] = JSON.parse(fs.readFileSync(file('json'), 'utf8')).codes;
        for (const extension of ['aff', 'dic']) index.files[`${name}.${extension}`] = { size: fs.statSync(file(extension)).size, sha256: sha256(file(extension)) };
    }
    fs.rmSync(to, { recursive: true, force: true });
    fs.mkdirSync(path.join(to, 'en_US'), { recursive: true });
    for (const extension of ['aff', 'dic']) fs.copyFileSync(path.join(from, `en_US/en_US.${extension}`), path.join(to, `en_US/en_US.${extension}`));
    fs.writeFileSync(path.join(to, 'index.json'), JSON.stringify(index) + '\n');
}

if (wants('core')) await core();
if (wants('sdkjs')) sdkjs();
if (wants('dictionaries')) dictionaries();
console.log(`Ready: ${out}`);
