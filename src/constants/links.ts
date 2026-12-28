import {
  BUILD_SHA,
  CURRENT_SCHEMA_VERSION,
  FULL_VERSION_LABEL,
  HAS_COMMIT_SHA,
} from './version';

export const GITHUB_REPO_URL = 'https://github.com/nishnet2002/recurring-scheduler';
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_COMMIT_URL = HAS_COMMIT_SHA
  ? `${GITHUB_REPO_URL}/commit/${BUILD_SHA}`
  : GITHUB_REPO_URL;

const bugReportBody = encodeURIComponent(
  [
    '**Environment**',
    `- App Version: ${FULL_VERSION_LABEL}`,
    `- Data Schema: v${CURRENT_SCHEMA_VERSION}`,
    '',
    '**What happened?**',
    '',
    '**Steps to reproduce**',
    '1. ',
  ].join('\n'),
);

export const GITHUB_BUG_REPORT_URL = `${GITHUB_REPO_URL}/issues/new?labels=bug&title=%5BBug%5D%20&body=${bugReportBody}`;
export const GITHUB_FEATURE_REQUEST_URL = `${GITHUB_REPO_URL}/issues/new?labels=enhancement&title=%5BFeature%5D%20`;
