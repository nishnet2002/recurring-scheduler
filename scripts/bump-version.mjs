import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

function parseSemver(value) {
  const match = SEMVER_RE.exec(value);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

const args = process.argv.slice(2);
const allowSame = args.includes('--allow-same');
const positional = args.filter((arg) => !arg.startsWith('--'));
const target = positional[0];

if (!target || positional.length !== 1) {
  console.error('Usage: npm run version:bump -- <patch|minor|major|X.Y.Z> [--allow-same]');
  process.exit(1);
}

const pkgPath = resolve(process.cwd(), 'package.json');
const lockPath = resolve(process.cwd(), 'package-lock.json');

const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const lock = JSON.parse(readFileSync(lockPath, 'utf8'));

const current = pkg.version;
const parsedCurrent = parseSemver(current);
if (!parsedCurrent) {
  console.error(`Current package.json version "${current}" is not valid X.Y.Z SemVer.`);
  process.exit(1);
}

const [major, minor, patch] = parsedCurrent;
let nextVersion;

if (target === 'patch') {
  nextVersion = `${major}.${minor}.${patch + 1}`;
} else if (target === 'minor') {
  nextVersion = `${major}.${minor + 1}.0`;
} else if (target === 'major') {
  nextVersion = `${major + 1}.0.0`;
} else if (parseSemver(target)) {
  const cmp = compareSemver(target, current);
  if (cmp === null || cmp < 0 || (cmp === 0 && !allowSame)) {
    console.error(
      `Explicit version "${target}" must be greater than current version "${current}" (pass --allow-same to re-sync).`,
    );
    process.exit(1);
  }
  nextVersion = target;
} else {
  console.error(
    `Invalid bump argument "${target}". Expected patch, minor, major, or X.Y.Z.`,
  );
  process.exit(1);
}

pkg.version = nextVersion;
lock.version = nextVersion;
if (lock.packages && lock.packages['']) {
  lock.packages[''].version = nextVersion;
}

writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);

console.log(`Bumped version: ${current} -> ${nextVersion} (package.json & package-lock.json)`);
console.log(`Next step: add a "## [${nextVersion}] - YYYY-MM-DD" section to CHANGELOG.md.`);
