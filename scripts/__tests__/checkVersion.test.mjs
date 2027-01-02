import { describe, expect, it } from 'vitest';
import {
  compareSemver,
  extractChangelogSection,
  isRuntimeAppPath,
  parseSemver,
  validateVersionState,
} from '../check-version.mjs';

const SAMPLE_CHANGELOG = `# Changelog

## [1.5.0] - 2027-01-02

### Added
- Automated SemVer check and release workflow.

## [1.4.1] - 2026-12-30

## [1.4.0] - 2026-12-28

### Added
- Phase 4 expand features.
`;

describe('check-version helpers', () => {
  it('parses and compares strict X.Y.Z SemVer values', () => {
    expect(parseSemver('1.5.0')).toEqual([1, 5, 0]);
    expect(parseSemver('0.0.1')).toEqual([0, 0, 1]);
    expect(parseSemver('v1.5.0')).toBeNull();
    expect(parseSemver('1.5')).toBeNull();
    expect(parseSemver('1.5.0-beta.1')).toBeNull();

    expect(compareSemver('1.4.0', '1.5.0')).toBe(-1);
    expect(compareSemver('1.5.0', '1.5.0')).toBe(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.10.0', '1.2.0')).toBe(1);
  });

  it('distinguishes runtime app files from tests, docs, CI, and scripts', () => {
    expect(isRuntimeAppPath('src/App.tsx')).toBe(true);
    expect(isRuntimeAppPath('src\\components\\AppHeader.tsx')).toBe(true);
    expect(isRuntimeAppPath('index.html')).toBe(true);
    expect(isRuntimeAppPath('public/icon.svg')).toBe(true);
    expect(isRuntimeAppPath('vite.config.ts')).toBe(true);

    expect(isRuntimeAppPath('src/utils/__tests__/foo.test.ts')).toBe(false);
    expect(isRuntimeAppPath('src/components/Foo.test.tsx')).toBe(false);
    expect(isRuntimeAppPath('e2e/app.spec.ts')).toBe(false);
    expect(isRuntimeAppPath('README.md')).toBe(false);
    expect(isRuntimeAppPath('.github/workflows/ci.yml')).toBe(false);
    expect(isRuntimeAppPath('scripts/check-version.mjs')).toBe(false);
  });

  it('extracts matching changelog release notes and rejects missing or empty sections', () => {
    expect(extractChangelogSection(SAMPLE_CHANGELOG, '1.5.0')).toBe(
      '### Added\n- Automated SemVer check and release workflow.',
    );
    expect(extractChangelogSection(SAMPLE_CHANGELOG, '1.4.0')).toBe(
      '### Added\n- Phase 4 expand features.',
    );
    expect(extractChangelogSection(SAMPLE_CHANGELOG, '1.4.1')).toBeNull();
    expect(extractChangelogSection(SAMPLE_CHANGELOG, '9.9.9')).toBeNull();
  });

  it('validates synced state, catches drift/missing notes/downgrades, and enforces bumps only for runtime changes', () => {
    expect(
      validateVersionState({
        pkgVersion: '1.5.0',
        lockVersion: '1.5.0',
        lockRootPkgVersion: '1.5.0',
        changelogText: SAMPLE_CHANGELOG,
        baseVersion: '1.4.0',
        changedFiles: ['src/App.tsx'],
      }),
    ).toEqual({ ok: true, errors: [] });

    // Lockfile drift
    const drift = validateVersionState({
      pkgVersion: '1.5.0',
      lockVersion: '1.4.0',
      lockRootPkgVersion: '1.3.0',
      changelogText: SAMPLE_CHANGELOG,
    });
    expect(drift.ok).toBe(false);
    expect(drift.errors).toHaveLength(2);

    // Missing changelog entry
    const missingNotes = validateVersionState({
      pkgVersion: '1.6.0',
      lockVersion: '1.6.0',
      lockRootPkgVersion: '1.6.0',
      changelogText: SAMPLE_CHANGELOG,
    });
    expect(missingNotes.ok).toBe(false);
    expect(missingNotes.errors[0]).toContain('CHANGELOG.md');

    // Version downgrade
    const downgrade = validateVersionState({
      pkgVersion: '1.4.0',
      lockVersion: '1.4.0',
      lockRootPkgVersion: '1.4.0',
      changelogText: SAMPLE_CHANGELOG,
      baseVersion: '1.5.0',
      changedFiles: ['README.md'],
    });
    expect(downgrade.ok).toBe(false);
    expect(downgrade.errors[0]).toContain('regressed');

    // Runtime change without version bump
    const unbumpedRuntime = validateVersionState({
      pkgVersion: '1.5.0',
      lockVersion: '1.5.0',
      lockRootPkgVersion: '1.5.0',
      changelogText: SAMPLE_CHANGELOG,
      baseVersion: '1.5.0',
      changedFiles: ['src/utils/dates.ts'],
    });
    expect(unbumpedRuntime.ok).toBe(false);
    expect(unbumpedRuntime.errors[0]).toContain('Runtime app files changed');

    // Docs/CI-only change without version bump is allowed
    const docsOnly = validateVersionState({
      pkgVersion: '1.5.0',
      lockVersion: '1.5.0',
      lockRootPkgVersion: '1.5.0',
      changelogText: SAMPLE_CHANGELOG,
      baseVersion: '1.5.0',
      changedFiles: ['README.md', '.github/workflows/ci.yml', 'src/utils/__tests__/x.test.ts'],
    });
    expect(docsOnly).toEqual({ ok: true, errors: [] });
  });
});
