'use strict';

const fs = require('fs/promises');
const path = require('path');
const os = require('os');

async function copyOnce(source, target) {
  try { if ((await fs.stat(target)).size > 10 * 1024 * 1024) return false; } catch {}
  const temporary = target + '.partial';
  await fs.rm(temporary, { force: true });
  try { await fs.link(source, temporary); } catch { await fs.copyFile(source, temporary); }
  await fs.rename(temporary, target);
  return true;
}

async function findCachedArchive(name) {
  const roots = [
    path.join(os.homedir(), 'Library', 'Caches', 'electron'),
    path.join(os.homedir(), '.cache', 'electron'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'electron', 'Cache')
  ].filter(Boolean);
  async function visit(directory, depth) {
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch { return ''; }
    for (const entry of entries) {
      const candidate = path.join(directory, entry.name);
      if (entry.isFile() && entry.name === name) return candidate;
      if (entry.isDirectory() && depth > 0) { const found = await visit(candidate, depth - 1); if (found) return found; }
    }
    return '';
  }
  for (const root of roots) { const found = await visit(root, 3); if (found) return found; }
  return '';
}

async function main() {
  const { downloadArtifact } = await import('@electron/get');
  const root = path.resolve(__dirname, '..');
  const version = require(path.join(root, 'node_modules', 'electron', 'package.json')).version;
  const targetDir = path.join(root, '.cache', 'electron-dist', version);
  await fs.mkdir(targetDir, { recursive: true });
  const targets = [
    { platform: 'darwin', arch: 'arm64' },
    { platform: 'darwin', arch: 'x64' },
    { platform: 'win32', arch: 'x64' }
  ];
  for (const target of targets) {
    const name = `electron-v${version}-${target.platform}-${target.arch}.zip`;
    const destination = path.join(targetDir, name);
    try { if ((await fs.stat(destination)).size > 10 * 1024 * 1024) { console.log('已缓存 ' + name); continue; } } catch {}
    await fs.rm(destination, { force: true });
    const source = await findCachedArchive(name) || await downloadArtifact({ version, artifactName: 'electron', platform: target.platform, arch: target.arch });
    await copyOnce(source, destination);
    console.log('已准备 ' + name);
  }
  console.log(targetDir);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
