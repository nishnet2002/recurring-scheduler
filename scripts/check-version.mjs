import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

export function parseSemver(value) {
  if (typeof value !== 'string') return null;
  const match = SEMVER_RE.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    throw new Error(`Invalid SemVer comparison: "${a}" vs "${b}"`);
  }
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

export function isRuntimeAppPath(filePath) {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\.\//, '');
  if (normalized === 'index.html' || normalized === 'vite.config.ts') return true;
  if (normalized.startsWith('public/')) return true;
  if (normalized.startsWith('src/')) {
    if (normalized.includes('/__tests__/') || /\.test\.[cm]?[jt]sx?$/.test(normalized)) {
      return false;
    }
    return true;
  }
  return false;
}

export function extractChangelogSection(markdown, version) {
  if (typeof markdown !== 'string' || !parseSemver(version)) return null;
  const escaped = version.replace(/\./g, '\\.');
  const headingRe = new RegExp(`^##\\s+\\[${escaped}\\](?:\\s+-\\s+.*)?$`, 'gm');
  const match = headingRe.exec(markdown);
  if (!match) return null;

  const rest = markdown.slice(match.index + match[0].length);
  const nextHeadingMatch = /^##\s+/m.exec(rest);
  const body = (nextHeadingMatch ? rest.slice(0, nextHeadingMatch.index) : rest).trim();
  return body.length > 0 ? body : null;
}

export function validateVersionState({
  pkgVersion,
  lockVersion,
  lockRootPkgVersion,
  changelogText,
  baseVersion,
  changedFiles,
}) {
  const errors = [];

  if (!parseSemver(pkgVersion)) {
    errors.push(`package.json version "${pkgVersion}" is not valid X.Y.Z SemVer.`);
    return { ok: false, errors };
  }

  if (lockVersion !== pkgVersion) {
    errors.push(
      `package-lock.json top-level version ("${lockVersion}") does not match package.json ("${pkgVersion}"). Run: npm run version:bump -- ${pkgVersion} --allow-same`,
    );
  }

  if (lockRootPkgVersion !== pkgVersion) {
    errors.push(
      `package-lock.json packages[""].version ("${lockRootPkgVersion}") does not match package.json ("${pkgVersion}"). Run: npm run version:bump -- ${pkgVersion} --allow-same`,
    );
  }

  if (!extractChangelogSection(changelogText, pkgVersion)) {
    errors.push(
      `CHANGELOG.md is missing a non-empty "## [${pkgVersion}]" release notes section.`,
    );
  }

  if (baseVersion !== undefined && baseVersion !== null) {
    if (!parseSemver(baseVersion)) {
      errors.push(`Base package.json version "${baseVersion}" is not valid X.Y.Z SemVer.`);
    } else {
      const cmp = compareSemver(pkgVersion, baseVersion);
      if (cmp < 0) {
        errors.push(
          `package.json version regressed from "${baseVersion}" to "${pkgVersion}".`,
        );
      } else if ((changedFiles ?? []).some(isRuntimeAppPath) && cmp <= 0) {
        errors.push(
          `Runtime app files changed without bumping package.json version (still ${pkgVersion}). Run: npm run version:bump -- patch|minor|major and update CHANGELOG.md.`,
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

function getChangedFiles(baseRef) {
  try {
    const out = execFileSync('git', ['diff', '--name-only', `${baseRef}...HEAD`], {
      encoding: 'utf8',
    });
    return out.split(/\r?\n/).filter(Boolean);
  } catch {
    const out = execFileSync('git', ['diff', '--name-only', baseRef, 'HEAD'], {
      encoding: 'utf8',
    });
    return out.split(/\r?\n/).filter(Boolean);
  }
}

function runCli() {
  const args = process.argv.slice(2);
  let baseRef = null;
  let extractNotes = false;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--extract-notes') {
      extractNotes = true;
    } else if (arg === '--base') {
      baseRef = args[i + 1] ?? null;
      i += 1;
      if (!baseRef) {
        console.error('Missing value for --base <ref>.');
        process.exit(1);
      }
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(1);
    }
  }

  const pkgPath = resolve(process.cwd(), 'package.json');
  const lockPath = resolve(process.cwd(), 'package-lock.json');
  const changelogPath = resolve(process.cwd(), 'CHANGELOG.md');

  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const changelogText = existsSync(changelogPath)
    ? readFileSync(changelogPath, 'utf8')
    : '';

  if (extractNotes) {
    const notes = extractChangelogSection(changelogText, pkg.version);
    if (!notes) {
      console.error(
        `CHANGELOG.md is missing a non-empty "## [${pkg.version}]" release notes section.`,
      );
      process.exit(1);
    }
    process.stdout.write(`${notes}\n`);
    return;
  }

  let baseVersion;
  let changedFiles;
  if (baseRef) {
    const basePkgRaw = execFileSync('git', ['show', `${baseRef}:package.json`], {
      encoding: 'utf8',
    });
    baseVersion = JSON.parse(basePkgRaw).version;
    changedFiles = getChangedFiles(baseRef);
  }

  const result = validateVersionState({
    pkgVersion: pkg.version,
    lockVersion: lock.version,
    lockRootPkgVersion: lock.packages?.['']?.version,
    changelogText,
    baseVersion,
    changedFiles,
  });

  if (!result.ok) {
    for (const err of result.errors) {
      console.error(`ERROR: ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `Version check passed: v${pkg.version} (package.json, package-lock.json, and CHANGELOG.md in sync)`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli();
}
