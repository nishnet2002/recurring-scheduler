import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const impeccableBin = resolve(process.cwd(), '.agent/skills/impeccable/scripts/impeccable');

if (!existsSync(impeccableBin)) {
  console.error(`Impeccable launcher not found at ${impeccableBin}`);
  process.exit(1);
}

const args = new Set(process.argv.slice(2));
const useChanged = args.has('--changed');
const useGithubAnnotations = args.has('--github');

function runImpeccable(cmdArgs, options = {}) {
  return execFileSync(impeccableBin, cmdArgs, {
    encoding: 'utf8',
    stdio: options.capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });
}

// 1. Verify design artifacts, sidecar freshness, and hook config integrity
const doctorRaw = runImpeccable(['doctor', '--json'], { capture: true });
const doctor = JSON.parse(doctorRaw);
const findings = Array.isArray(doctor.findings) ? doctor.findings : [];

if (findings.length > 0) {
  console.error(`impeccable doctor found ${findings.length} artifact issue(s):`);
  for (const finding of findings) {
    console.error(`- [${finding.severity}] ${finding.id} (${finding.path}): ${finding.summary}`);
    if (finding.fix) console.error(`  Fix: ${finding.fix}`);
  }
  process.exit(2);
}

// 2. Run universal static detector (exit 0 on clean or advisory-only, exit 2 on primary findings)
const detectArgs = ['detect'];
if (useGithubAnnotations) detectArgs.push('--github');
if (useChanged) {
  detectArgs.push('--changed');
} else {
  detectArgs.push('src');
}

try {
  runImpeccable(detectArgs);
} catch (error) {
  const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 1;
  process.exit(status || 1);
}
