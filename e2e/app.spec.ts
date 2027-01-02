import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Recurring Schedule E2E', () => {
  test('completes onboarding, persists across reload, and passes axe-core checks', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');

    // First visit opens Onboarding automatically
    await expect(
      page.getByRole('heading', { name: 'Welcome to Recurring Schedule' }),
    ).toBeVisible();
    await expect(page.getByText('Zero 4-week pileups')).toBeVisible();

    if (isMobile) {
      // Mobile renders as full-page view, never a <dialog>
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    } else {
      await expect(page.locator('dialog[open]')).toHaveCount(1);
    }

    // Step through the 4-step wizard
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'How tasks, categories & views work' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Set up your schedule' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Private browser storage & backups' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Start Scheduling' }).click();
    await expect(
      page.getByRole('heading', { name: 'Welcome to Recurring Schedule' }),
    ).toHaveCount(0);

    // Reload and confirm onboarding does NOT reopen (IndexedDB persistence)
    await page.reload();
    const modeNav = page.getByRole('navigation', { name: 'App mode' });
    await expect(modeNav).toBeVisible();
    await expect(modeNav.getByRole('button', { name: 'Today' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.getByRole('heading', { name: /^Scheduled \(/ }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Welcome to Recurring Schedule' }),
    ).toHaveCount(0);

    // Accessibility check via axe-core (zero critical or serious violations)
    const axeResults = await new AxeBuilder({ page }).analyze();
    const severeViolations = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toEqual([]);
  });

  test('supports completing a task, Undo, direct Task Edit, Move validation, and About Us', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();

    // Default landing mode is Today without the Plan tab bar
    const modeNav = page.getByRole('navigation', { name: 'App mode' });
    await expect(modeNav).toBeVisible();
    await expect(modeNav.getByRole('button', { name: 'Today' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toHaveCount(0);

    // Switch to Plan mode; mobile Week view should NOT auto-scroll to Today on mount
    await modeNav.getByRole('button', { name: 'Plan' }).click();
    await expect(modeNav.getByRole('button', { name: 'Plan' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(page.url()).toContain('#/plan');
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Week' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    if (isMobile) {
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    }

    // Mark the first pending task done
    const firstDoneBtn = page.locator('button[aria-label^="Mark "][aria-label*=" done "]').first();
    await expect(firstDoneBtn).toBeVisible();
    await firstDoneBtn.click();

    // Persistent Undo works on both desktop and mobile
    if (isMobile) {
      const mobileUndoBtn = page.locator('button[aria-label^="Undo:"]').first();
      await expect(mobileUndoBtn).toBeVisible();
      await mobileUndoBtn.click();
      await expect(page.locator('button[aria-label^="Undo:"]')).toHaveCount(0);
    } else {
      const desktopUndoBtn = page.getByRole('button', { name: 'Undo last change' });
      await expect(desktopUndoBtn).toBeEnabled();
      await desktopUndoBtn.click();
      await expect(desktopUndoBtn).toBeDisabled();
    }

    // Open a task detail drawer/page by clicking the stretched Week card trigger, edit inline, save, and verify updated name + selected date bar stay visible
    const firstTaskCodeBtn = page
      .locator('button[title^="View history for "]')
      .first();
    await firstTaskCodeBtn.click();
    const initialDetailContainer = isMobile
      ? page.getByRole('region', { name: /Task details for / })
      : page.getByRole('dialog');
    await expect(
      initialDetailContainer.getByRole('region', { name: 'Selected date actions' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    const saveTaskBtn = page.getByRole('button', { name: 'Save Task' });
    await expect(saveTaskBtn).toBeVisible();

    const labelInput = page.getByPlaceholder('Descriptive task label');
    await labelInput.fill('Updated Routine Name');
    await saveTaskBtn.click();
    await expect(saveTaskBtn).toHaveCount(0);
    const detailContainer = isMobile
      ? page.getByRole('region', { name: /Task details for Updated Routine Name/ })
      : page.getByRole('dialog');
    await expect(
      detailContainer.getByRole('heading', { name: 'Updated Routine Name', exact: true }),
    ).toBeVisible();

    if (isMobile) {
      expect(page.url()).toContain('#/task/');
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close task details' }).click();
    }

    // Move modal / page opens directly from the Week card's Move button (no ellipsis expansion needed)
    const firstMoveBtn = page.locator('button[aria-label^="Move "]').first();
    await firstMoveBtn.click();
    await expect(page.getByText('Quick reschedule')).toBeVisible();
    await expect(page.getByLabel('Visual move date calendar')).toBeVisible();
    await page.getByRole('button', { name: /Tomorrow|\+1 Week|Next light day/ }).first().click();
    await expect(
      page.getByText(/Good spacing|Dates may be close together|Schedule conflict/),
    ).toBeVisible();

    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close move modal' }).click();
    }

    // WAI-ARIA tablist supports ArrowRight / End / Home keyboard navigation across Plan tabs
    const weekTab = page.getByRole('tab', { name: 'Week' });
    await weekTab.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Month' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Home');
    await expect(weekTab).toHaveAttribute('aria-selected', 'true');

    // About Us <-> Settings navigation, Dark Mode toggle + axe-core audit, and loaded version metadata
    const metaVersion = await page
      .locator('meta[name="app-version"]')
      .getAttribute('content');
    expect(metaVersion).toMatch(/^v\d+\.\d+\.\d+ \(.+\)$/);
    await expect(page.locator('footer').getByText(/^v\d+\.\d+\.\d+ · /)).toBeVisible();

    await page.locator('footer').getByRole('button', { name: 'About Us' }).click();
    await expect(page.getByText('Bugs & Feature Requests')).toBeVisible();
    await expect(page.getByText(/Schema v\d+/)).toBeVisible();
    if (isMobile) {
      expect(page.url()).toContain('#/about');
    }

    await page.getByRole('button', { name: 'Backup & Settings' }).click();
    const settingsTabs = page.getByRole('tablist', { name: 'Settings sections' });
    await expect(settingsTabs).toBeVisible();

    // Toggle Dark Mode on Preferences tab and verify <meta name="color-scheme"> updates
    await page.getByRole('button', { name: /Dark Always dark/ }).click();
    const darkMeta = await page
      .locator('meta[name="color-scheme"]')
      .getAttribute('content');
    expect(darkMeta).toBe('dark');

    if (isMobile) {
      expect(page.url()).toContain('#/settings');
    }

    await settingsTabs.getByRole('tab', { name: 'Schedule & Packs' }).click();
    await expect(page.getByText('Starter Template Packs')).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Backup & Sync' }).click();
    await expect(page.getByText('Storage durability')).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Exports & Reminders' }).click();
    await expect(page.getByText('App Version & Updates')).toBeVisible();
    await page.getByRole('button', { name: 'Check for updates' }).click();
    await expect(
      page.getByText(/latest build|Update found|production builds/),
    ).toBeVisible();

    await page.getByRole('button', { name: /About Us & GitHub Feedback/ }).click();
    await expect(page.getByText('Bugs & Feature Requests')).toBeVisible();
    if (isMobile) {
      expect(page.url()).toContain('#/about');
      await page.getByRole('button', { name: 'Go back' }).click();
      await expect(
        page.getByRole('tablist', { name: 'Settings sections' }),
      ).toBeVisible();
      await expect(page.getByText('Appearance', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Go back' }).click();
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close About Us' }).click();
    }

    // Verify Dark Mode passes axe-core with zero critical/serious violations across Plan tabs and Today mode
    const assertZeroSevereAxe = async (label: string) => {
      await page
        .waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
        .catch(() => undefined);
      await page.evaluate(async () => {
        const finite = document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
        await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
      });
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severe, `axe-core violations on ${label}`).toEqual([]);
    };

    await assertZeroSevereAxe('Dark Mode Week');

    // Switch to Month view and verify dark-mode surfaces (week headers & grid dividers) + contrast
    await page.getByRole('tab', { name: 'Month' }).click();
    await expect(page.getByRole('region', { name: 'Monthly schedule' })).toBeVisible();
    const week1HeaderBg = await page
      .locator('section[aria-label="Monthly schedule"] [data-month-week-header="true"]')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(week1HeaderBg).toBe('rgb(32, 38, 36)');

    const dayDividerColor = await page
      .locator('section[aria-label="Monthly schedule"] [data-month-week-grid="true"] > div')
      .nth(1)
      .evaluate((el) => getComputedStyle(el).borderTopColor);
    if (isMobile) {
      expect(dayDividerColor).toBe('rgb(44, 52, 50)');
    }
    await assertZeroSevereAxe('Dark Mode Month');

    // Clicking a Month one-liner opens the occurrence-aware TaskDetailDrawer
    const firstMonthRowTrigger = page
      .locator('[data-month-task-row="true"] button.rs-card-trigger')
      .first();
    await expect(firstMonthRowTrigger).toBeVisible();
    await firstMonthRowTrigger.click();
    const monthDetail = isMobile
      ? page.getByRole('region', { name: /Task details for / })
      : page.getByRole('dialog');
    await expect(
      monthDetail.getByRole('region', { name: 'Selected date actions' }),
    ).toBeVisible();
    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close task details' }).click();
    }

    // Today button on Month view jumps back from another month and scrolls today's cell into view
    const monthHeading = page.locator('main h2').first();
    const currentMonthLabel = (await monthHeading.textContent())?.trim() ?? '';
    const nextMonthBtn = isMobile
      ? page.locator('[aria-label="Mobile quick navigation"]').getByRole('button', {
          name: 'Next month',
        })
      : page.getByRole('button', { name: 'Next month' }).first();
    const monthTodayBtn = isMobile
      ? page.locator('[aria-label="Mobile quick navigation"]').getByRole('button', {
          name: 'Today',
          exact: true,
        })
      : page.locator('main').getByRole('button', { name: 'Today', exact: true }).first();
    const todayCell = page.locator('section[aria-label="Monthly schedule"] [data-today-cell="true"]');

    await nextMonthBtn.click();
    await expect(monthHeading).not.toHaveText(currentMonthLabel);
    await monthTodayBtn.click();
    await expect(monthHeading).toHaveText(currentMonthLabel);
    await expect(todayCell).toBeInViewport();

    // Clicking Today while already on the current month also scrolls today's cell back into view
    await page.evaluate(() => window.scrollTo(0, 0));
    await monthTodayBtn.click();
    await expect(todayCell).toBeInViewport();

    await page.getByRole('tab', { name: 'Tasks' }).click();
    await assertZeroSevereAxe('Dark Mode Tasks');

    await page.getByRole('tab', { name: 'Overview' }).click();
    await expect(page.getByRole('group', { name: 'Year activity tiles' })).toBeVisible();
    await assertZeroSevereAxe('Dark Mode Overview');

    // Switch back to Today mode and audit dark mode there too
    await modeNav.getByRole('button', { name: 'Today' }).click();
    await expect(modeNav.getByRole('button', { name: 'Today' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(
      page.getByRole('heading', { name: /^Scheduled \(/ }),
    ).toBeVisible();
    await assertZeroSevereAxe('Dark Mode Today');

    // Direct entry-path hash opens straight into Plan -> Tasks
    await page.goto('/#/plan/tasks');
    await expect(modeNav.getByRole('button', { name: 'Plan' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('tab', { name: 'Tasks' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // Return to Week view for keyboard shortcut check
    await page.getByRole('tab', { name: 'Week' }).click();

    // Desktop keyboard shortcut "?" opens Keyboard Shortcuts guide
    if (!isMobile) {
      await page.keyboard.press('?');
      await expect(
        page.getByRole('heading', { name: 'Keyboard Shortcuts' }),
      ).toBeVisible();
      await expect(
        page.getByText('Switch between Today and Plan modes'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Close keyboard shortcuts' }).click();
    }
  });

  test('supports Phase 4 features: blackout windows, ICS/QR sync, overview insights, and shareable routine packs', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();
    const modeNav = page.getByRole('navigation', { name: 'App mode' });
    await expect(modeNav).toBeVisible();

    // Open Settings & verify Phase 4 sections across tabs
    await page.getByRole('button', { name: /Settings and backup/ }).click();
    const settingsTabs = page.getByRole('tablist', { name: 'Settings sections' });
    await expect(settingsTabs).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Schedule & Packs' }).click();
    await expect(page.getByText('Vacation & Blackout Windows')).toBeVisible();

    // Add a blackout window
    await page.getByLabel('Label (optional)').fill('Summer Trip');
    await page.getByRole('button', { name: 'Add blackout window' }).click();
    await expect(page.getByText('Summer Trip')).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Exports & Reminders' }).click();
    await expect(page.getByText('Calendar Export (.ics)')).toBeVisible();
    await expect(page.getByText('Daily Digest Notification (Opt-in)')).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Backup & Sync' }).click();
    await expect(page.getByText('QR & Sync Code Transfer (Zero Server)')).toBeVisible();

    // Generate compact sync code & scannable QR SVG
    await page.getByRole('button', { name: 'Generate Code / QR' }).click();
    const syncCodeTextarea = page.getByLabel('Generated sync code');
    await expect(syncCodeTextarea).toBeVisible();
    await expect(syncCodeTextarea).toHaveValue(/^RS4Q\./);
    await expect(
      page.getByRole('img', { name: 'QR code for schedule transfer' }),
    ).toBeVisible();

    // Save Settings (saves blackout window & closes Settings)
    await page.getByRole('button', { name: 'Save Settings' }).click();
    await expect(page.getByRole('tablist', { name: 'Settings sections' })).toHaveCount(0);

    // Switch to Plan mode -> Overview tab and verify Advisor, Trend Charts, and Share Packs
    await modeNav.getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('tab', { name: 'Overview' }).click();
    await expect(
      page.getByRole('heading', { name: 'Smart Bottleneck Advisor' }),
    ).toBeVisible();
    await expect(page.getByText('Monthly Completion Consistency')).toBeVisible();
    await expect(page.getByText('Day-of-Week Workload')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Shareable Routine Packs' }),
    ).toBeVisible();
    await expect(page.locator('figure')).toHaveCount(2);

    // Open a shared routine pack link via hashchange
    const sharedPack = {
      format: 'recurring-scheduler-pack',
      version: 1,
      name: 'Playwright Shared Pack',
      description: 'Quarterly safety checks shared cleanly.',
      classes: [{ classCode: 'S', name: 'Safety', colorHex: '#0F766E', description: '' }],
      tasks: [
        {
          id: 'SP1',
          classCode: 'S',
          label: 'Check Smoke Detectors',
          notes: '',
          cadenceType: 'quarterly',
          intervalDays: 90,
          effortWeight: 2,
          skipPolicy: 'skip_cycle',
          recurrenceMode: 'floating',
          checklist: [{ id: 's1', text: 'Test alarm button' }],
        },
      ],
    };
    const encodedPack = Buffer.from(JSON.stringify(sharedPack), 'utf8').toString(
      'base64url',
    );
    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/import-pack?pack=${encodedPack}`);

    await expect(page.getByText('Playwright Shared Pack')).toBeVisible();
    await expect(page.getByText('Check Smoke Detectors')).toBeVisible();
    if (isMobile) {
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      await expect(
        page.getByRole('region', { name: 'Preview shared routine pack' }),
      ).toBeVisible();
    } else {
      await expect(page.locator('dialog[open]')).toHaveCount(1);
    }

    await page.getByRole('button', { name: 'Merge into Schedule' }).click();
    await expect(page.getByText('Playwright Shared Pack')).toHaveCount(0);

    // Verify merged task appears in Tasks tab
    await page.getByRole('tab', { name: 'Tasks' }).click();
    await expect(page.getByText('Check Smoke Detectors')).toBeVisible();

    // Verify zero critical/serious axe-core violations
    const axeResults = await new AxeBuilder({ page }).analyze();
    const severeViolations = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toEqual([]);
  });

  test.describe(() => {
    test.use({ serviceWorkers: 'block' });

    test('upgrades existing Dexie v3 data cleanly and shows recovery UI on VersionError instead of hanging', async ({
      page,
    }) => {
      // 1. Seed a real IndexedDB v30 (Dexie v3) database on the app origin
      await page.route('**/seed-v3-e2e', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<html><body>seed</body></html>',
        }),
      );
      await page.goto('/seed-v3-e2e');
      await expect(page.locator('body')).toHaveText('seed');
      await page.evaluate(async () => {
        await new Promise<void>((resolve, reject) => {
          const delReq = indexedDB.deleteDatabase('recurring_scheduler_db');
          delReq.onsuccess = () => resolve();
          delReq.onerror = () => reject(delReq.error);
        });
        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('recurring_scheduler_db', 30);
          req.onupgradeneeded = () => {
            const db = req.result;
            const classes = db.createObjectStore('classes', { keyPath: 'classCode' });
            const tasks = db.createObjectStore('tasks', { keyPath: 'id' });
            tasks.createIndex('classCode', 'classCode');
            tasks.createIndex('cadenceType', 'cadenceType');
            tasks.createIndex('isActive', 'isActive');
            const occs = db.createObjectStore('occurrences', { keyPath: 'occurrenceId' });
            occs.createIndex('taskId', 'taskId');
            occs.createIndex('scheduledDate', 'scheduledDate');
            occs.createIndex('status', 'status');
            occs.createIndex('[taskId+scheduledDate]', ['taskId', 'scheduledDate']);
            occs.createIndex('[status+scheduledDate]', ['status', 'scheduledDate']);
            const arch = db.createObjectStore('archivedOccurrences', {
              keyPath: 'occurrenceId',
            });
            arch.createIndex('taskId', 'taskId');
            arch.createIndex('scheduledDate', 'scheduledDate');
            arch.createIndex('status', 'status');
            arch.createIndex('[taskId+scheduledDate]', ['taskId', 'scheduledDate']);
            const meta = db.createObjectStore('meta', { keyPath: 'key' });

            classes.put({
              classCode: '1',
              name: 'Class 1',
              colorHex: '#2563EB',
              description: '',
            });
            tasks.put({
              id: '1A1',
              classCode: '1',
              label: 'Existing v3 Routine',
              cadenceType: 'weekly',
              intervalDays: 7,
              effortWeight: 1,
              notes: '',
              startDate: '2026-12-01',
              isActive: true,
              skipPolicy: 'skip_cycle',
              createdAt: '2026-12-01T00:00:00.000Z',
            });
            occs.put({
              occurrenceId: 'occ-v3-1',
              taskId: '1A1',
              scheduledDate: '2026-12-28',
              originalDate: '2026-12-28',
              status: 'pending',
              isPinned: false,
            });
            meta.put({
              key: 'settings',
              value: {
                horizonStartDate: '2026-12-01',
                horizonDays: 365,
                weekStartsOn: 1,
                dailyCapacityPoints: 3,
                weeklyCapacityPoints: 12,
              },
            });
            meta.put({ key: 'initialized', value: true });
            meta.put({ key: 'onboardingCompleted', value: true });
            meta.put({ key: 'schemaVersion', value: 3 });
          };
          req.onsuccess = () => {
            req.result.close();
            resolve();
          };
          req.onerror = () => reject(req.error);
        });
      });

      await page.goto('/');
      const modeNav = page.getByRole('navigation', { name: 'App mode' });
      await expect(modeNav).toBeVisible();
      await modeNav.getByRole('button', { name: 'Plan' }).click();
      await page.getByRole('tab', { name: 'Tasks' }).click();
      await expect(page.getByText('Existing v3 Routine')).toBeVisible();

      // 2. Seed a future schema version (990) to trigger a real browser VersionError
      await page.goto('/seed-v3-e2e');
      await expect(page.locator('body')).toHaveText('seed');
      await page.evaluate(async () => {
        await new Promise<void>((resolve, reject) => {
          const delReq = indexedDB.deleteDatabase('recurring_scheduler_db');
          delReq.onsuccess = () => resolve();
          delReq.onerror = () => reject(delReq.error);
        });
        await new Promise<void>((resolve, reject) => {
          const req = indexedDB.open('recurring_scheduler_db', 990);
          req.onupgradeneeded = () => {
            const db = req.result;
            db.createObjectStore('classes', { keyPath: 'classCode' });
            const tasks = db.createObjectStore('tasks', { keyPath: 'id' });
            tasks.createIndex('classCode', 'classCode');
            tasks.createIndex('cadenceType', 'cadenceType');
            tasks.createIndex('isActive', 'isActive');
            const occs = db.createObjectStore('occurrences', { keyPath: 'occurrenceId' });
            occs.createIndex('taskId', 'taskId');
            occs.createIndex('scheduledDate', 'scheduledDate');
            occs.createIndex('status', 'status');
            occs.createIndex('[taskId+scheduledDate]', ['taskId', 'scheduledDate']);
            occs.createIndex('[status+scheduledDate]', ['status', 'scheduledDate']);
            const arch = db.createObjectStore('archivedOccurrences', {
              keyPath: 'occurrenceId',
            });
            arch.createIndex('taskId', 'taskId');
            arch.createIndex('scheduledDate', 'scheduledDate');
            arch.createIndex('status', 'status');
            arch.createIndex('[taskId+scheduledDate]', ['taskId', 'scheduledDate']);
            const meta = db.createObjectStore('meta', { keyPath: 'key' });
            meta.put({ key: 'schemaVersion', value: 99 });
          };
          req.onsuccess = () => {
            req.result.close();
            resolve();
          };
          req.onerror = () => reject(req.error);
        });
      });

      await page.goto('/');
      await expect(
        page.getByRole('heading', { name: 'App update required' }),
      ).toBeVisible();
      await expect(page.getByText('Loading your schedule...')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Update & Reload' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();

      const axeResults = await new AxeBuilder({ page }).analyze();
      const severeViolations = axeResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severeViolations).toEqual([]);
    });
  });

  test('supports creating custom categories, inline category creation in Add Task, task hierarchy, and safe deletion', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();
    const modeNav = page.getByRole('navigation', { name: 'App mode' });
    await expect(modeNav).toBeVisible();
    await modeNav.getByRole('button', { name: 'Plan' }).click();
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();

    // 1. Open Categories from Plan toolbar (opens straight to Categories tab) and create "Health & Fitness"
    await page.getByRole('button', { name: 'Categories', exact: true }).click();
    await page.getByLabel('Category Name', { exact: true }).fill('Health & Fitness');
    await page.getByRole('radio', { name: 'Olive color' }).click();
    await page.getByRole('button', { name: 'Add Category' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Category name for Health & Fitness' }),
    ).toBeVisible();

    // Close Categories and verify the new category appears in the collapsible filter bar
    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close Categories' }).click();
    }
    await page.getByRole('button', { name: /Filters/ }).click();
    await expect(
      page.getByRole('button', { name: 'Health & Fitness', exact: true }),
    ).toBeVisible();

    // 2. Open Add Task from Plan toolbar -> create "Finance" inline -> add "Pay Rent" -> verify Task Name + Category Badge
    await page.getByRole('button', { name: 'Add task' }).click();
    const addContainer = isMobile
      ? page.getByRole('region', { name: 'Add a task' })
      : page.getByRole('dialog');
    await addContainer.getByLabel('Task Name', { exact: true }).fill('Pay Rent');
    await addContainer.getByRole('button', { name: 'New Category' }).click();
    await addContainer.getByLabel('Category Name', { exact: true }).fill('Finance');
    await addContainer.getByRole('radio', { name: 'Amber color' }).click();
    await addContainer.getByRole('button', { name: 'Create', exact: true }).click();

    // Task Name must still be preserved after creating a category inline
    await expect(addContainer.getByLabel('Task Name', { exact: true })).toHaveValue(
      'Pay Rent',
    );
    await addContainer.getByRole('button', { name: 'Add task', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Added Pay Rent');

    // Verify reload stays in Plan mode via #/plan and Pay Rent + Finance category persist without exposing auto-generated code
    await page.reload();
    await expect(modeNav.getByRole('button', { name: 'Plan' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('tab', { name: 'Tasks' }).click();
    const payRentCard = page.locator('article', { hasText: 'Pay Rent' }).first();
    await expect(payRentCard).toBeVisible();
    await expect(payRentCard.getByText('Finance')).toBeVisible();
    await expect(payRentCard.getByText('FI1')).toHaveCount(0);

    // Re-open Add Task and confirm existing tasks do not overwrite real category labels
    await page.getByRole('button', { name: 'Add task' }).click();
    const reopenedAdd = isMobile
      ? page.getByRole('region', { name: 'Add a task' })
      : page.getByRole('dialog');
    await expect(reopenedAdd.getByLabel('Task category')).toBeVisible();
    const optionTexts = await reopenedAdd
      .getByLabel('Task category')
      .locator('option')
      .allTextContents();
    expect(optionTexts).toContain('Finance');
    expect(optionTexts.some((text) => /^Category FINANCE$/i.test(text))).toBe(false);
    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await reopenedAdd.getByRole('button', { name: 'Close modal' }).click();
    }

    // 3. Re-open Categories from Plan toolbar: delete unused "Health & Fitness"
    // directly and delete "Finance" by reassigning "Pay Rent" to another category
    await page.getByRole('button', { name: 'Categories', exact: true }).click();

    await page.getByRole('button', { name: 'Delete category Health & Fitness' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Category name for Health & Fitness' }),
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Delete category Finance' }).click();
    await expect(page.getByLabel('Reassign tasks to category')).toBeVisible();
    await page.getByRole('button', { name: 'Move & Delete' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Category name for Finance' }),
    ).toHaveCount(0);

    // Zero critical/serious axe-core violations while Categories manager is open
    const axeResults = await new AxeBuilder({ page }).analyze();
    const severeViolations = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severeViolations).toEqual([]);
  });

  test('switches all 6 color palettes, persists across reload, and passes axe-core in light and dark modes', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();

    const openSettings = async () => {
      await page.getByRole('button', { name: /Settings/i }).first().click();
      await expect(page.getByText('Color Theme')).toBeVisible();
    };

    const closeSettings = async () => {
      if (isMobile) {
        await page.getByRole('button', { name: 'Go back' }).click();
      } else {
        await page.getByRole('button', { name: 'Close settings' }).click();
      }
    };

    const palettes: Array<{ id: string; buttonName: RegExp; lightCanvas: string; darkCanvas: string }> = [
      { id: 'graphite', buttonName: /Graphite/, lightCanvas: 'rgb(244, 244, 245)', darkCanvas: 'rgb(17, 17, 19)' },
      { id: 'blueprint', buttonName: /Blueprint/, lightCanvas: 'rgb(242, 245, 249)', darkCanvas: 'rgb(14, 19, 27)' },
      { id: 'terracotta', buttonName: /Terracotta/, lightCanvas: 'rgb(243, 242, 241)', darkCanvas: 'rgb(20, 18, 17)' },
      { id: 'moss', buttonName: /Botanical Moss/, lightCanvas: 'rgb(243, 245, 242)', darkCanvas: 'rgb(17, 20, 16)' },
      { id: 'high-contrast', buttonName: /High Contrast/, lightCanvas: 'rgb(246, 248, 247)', darkCanvas: 'rgb(9, 11, 10)' },
      { id: 'pine', buttonName: /Pine Almanac/, lightCanvas: 'rgb(242, 244, 243)', darkCanvas: 'rgb(16, 19, 18)' },
    ];

    const assertZeroSevereAxe = async (label: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severe, `axe-core violations on ${label}`).toEqual([]);
    };

    await openSettings();
    await page.getByRole('button', { name: /Light Always light/ }).click();

    for (const p of palettes) {
      await page.getByRole('button', { name: p.buttonName }).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
        .toBe(p.id);
      await expect
        .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe(p.lightCanvas);
      await assertZeroSevereAxe(`Light ${p.id}`);
    }

    // Switch to dark mode + Blueprint and verify persistence across reload
    await page.getByRole('button', { name: /Dark Always dark/ }).click();
    await page.getByRole('button', { name: /Blueprint/ }).click();
    await closeSettings();
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
      .toBe('blueprint');
    await expect
      .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
      .toBe('rgb(14, 19, 27)');

    await openSettings();
    for (const p of palettes) {
      await page.getByRole('button', { name: p.buttonName }).click();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.dataset.palette))
        .toBe(p.id);
      await expect
        .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
        .toBe(p.darkCanvas);
      await assertZeroSevereAxe(`Dark ${p.id}`);
    }

    await closeSettings();
  });

  test('supports native swipe flows across Today cards, Month calendar, and Move mini-calendar with zero axe violations', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    if (!isMobile) {
      test.skip();
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();

    const assertZeroSevereAxe = async (label: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      const severe = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(severe, `axe-core violations on ${label}`).toEqual([]);
    };

    const touchSwipe = async (locator: ReturnType<typeof page.locator>, dx: number) => {
      await page
        .waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
        .catch(() => undefined);
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      if (!box) throw new Error('Expected swipeable element to have a bounding box');
      const cdp = await page.context().newCDPSession(page);
      const startX =
        dx > 0
          ? box.x + Math.min(60, box.width * 0.2)
          : box.x + box.width - Math.min(60, box.width * 0.2);
      const y = Math.min(Math.max(box.y + Math.min(box.height / 2, 90), 100), 740);
      const steps = 10;
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: startX, y, id: 1 }],
      });
      for (let i = 1; i <= steps; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: startX + (dx * i) / steps, y, id: 1 }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await cdp.detach();
    };

    // 1. Today view: Mark Done, Move, and Skip are directly inline with no horizontal overflow or trailing swipe tray
    const firstCard = page.locator('article.rs-task-card').first();
    await expect(firstCard).toBeVisible();
    await expect(firstCard.getByRole('button', { name: 'Mark Done' })).toBeVisible();
    await expect(firstCard.getByRole('button', { name: /^Move / })).toBeVisible();
    await expect(firstCard.getByRole('button', { name: 'Skip' })).toBeVisible();
    await expect(page.locator('button[aria-label^="More actions for "]')).toHaveCount(0);
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);

    const firstTrack = page.locator('.rs-swipe-track[data-has-leading="true"]').first();
    await expect(firstTrack).toBeVisible();
    await expect(firstTrack.locator('.rs-swipe-trailing')).toHaveCount(0);
    await expect
      .poll(() =>
        firstTrack.evaluate((el) => Math.abs(el.scrollLeft - el.clientWidth)),
      )
      .toBeLessThanOrEqual(2);

    // Rightward touch swipe on the first pending card completes ONLY that 1 task
    await touchSwipe(firstTrack, 280);
    const undoBtn = page.locator('button[aria-label^="Undo:"]').first();
    await expect(undoBtn).toBeVisible();
    await expect(page.locator('button[aria-label^="Undo:"]')).toHaveCount(1);
    await undoBtn.click();
    await expect(page.locator('button[aria-label^="Undo:"]')).toHaveCount(0);

    // Regression: opening a Today task card and returning must NOT auto-complete any task
    // and must NOT replay the mobilePageIn fallback animation on View Transition-capable browsers
    await page.locator('button.rs-card-trigger').first().click();
    const detailRegion = page.getByRole('region', { name: /Task details for / });
    await expect(detailRegion).toBeVisible();
    await page
      .waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
      .catch(() => undefined);
    expect(await detailRegion.evaluate((el) => el.style.transform)).toBe('');
    expect(
      await detailRegion.evaluate((el) => getComputedStyle(el).animationName),
    ).toBe('none');
    await page.getByRole('button', { name: 'Go back' }).click();
    await expect(page.getByRole('heading', { name: /^Scheduled \(/ })).toBeVisible();
    await expect(page.locator('button[aria-label^="Undo:"]')).toHaveCount(0);

    await assertZeroSevereAxe('Mobile Today swipe flows');

    // 2. Plan -> Month view: 3-pane period pager has horizontal gap between panes, advances/returns on swipe, and preserves vertical scroll
    const modeNav = page.getByRole('navigation', { name: 'App mode' });
    await modeNav.getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('tab', { name: 'Month' }).click();
    await expect(page.getByRole('region', { name: 'Monthly schedule' })).toBeVisible();

    const monthHeading = page.locator('main h2').first();
    const initialMonthLabel = (await monthHeading.textContent())?.trim() ?? '';
    const monthPager = page.locator('[data-period-pager="true"]').first();
    await expect(monthPager).toBeVisible();

    // Verify visible horizontal margin between adjacent pager faces
    const paneGap = await monthPager.evaluate((el) => {
      const current = el.querySelector('[data-pane="current"]') as HTMLElement | null;
      const next = el.querySelector('[data-pane="next"]') as HTMLElement | null;
      if (!current || !next) return 0;
      return next.offsetLeft - (current.offsetLeft + current.offsetWidth);
    });
    expect(paneGap).toBeGreaterThanOrEqual(12);

    // Measure incoming next-month first week card height before swiping
    const previewMonthFirstWeekHeight = await monthPager.evaluate((el) => {
      const card = el.querySelector(
        '[data-pane="next"] .rs-period-pane-preview-inner .rs-surface-card',
      ) as HTMLElement | null;
      return card ? card.getBoundingClientRect().height : 0;
    });
    expect(previewMonthFirstWeekHeight).toBeGreaterThan(200);

    // Scroll down past the Plan header and verify swiping preserves vertical scroll (does not jump back up)
    await page.evaluate(() => window.scrollTo(0, 420));
    const scrollBeforeSwipe = await page.evaluate(() => window.scrollY);
    expect(scrollBeforeSwipe).toBeGreaterThan(200);

    await touchSwipe(monthPager, -260);
    await expect(monthHeading).not.toHaveText(initialMonthLabel);
    const scrollAfterSwipe = await page.evaluate(() => window.scrollY);
    expect(scrollAfterSwipe).toBeGreaterThan(200);

    // Verify post-swipe live Month first week card height matches the preview height (zero jarring resize)
    const liveMonthFirstWeekHeight = await monthPager.evaluate((el) => {
      const card = el.querySelector(
        '[data-pane="current"] .rs-surface-card',
      ) as HTMLElement | null;
      return card ? card.getBoundingClientRect().height : 0;
    });
    expect(Math.abs(liveMonthFirstWeekHeight - previewMonthFirstWeekHeight)).toBeLessThanOrEqual(4);

    await expect
      .poll(() =>
        monthPager.evaluate((el) => {
          const current = el.querySelector('[data-pane="current"]') as HTMLElement | null;
          return Math.abs(el.scrollLeft - (current ? current.offsetLeft : el.clientWidth));
        }),
      )
      .toBeLessThanOrEqual(2);
    await touchSwipe(monthPager, 260);
    await expect(monthHeading).toHaveText(initialMonthLabel);

    await assertZeroSevereAxe('Mobile Month period pager');

    // 3. Move modal & Week pager height parity: jump back to Today's week and verify Week preview matches live Week
    await page
      .locator('[aria-label="Mobile quick navigation"]')
      .getByRole('button', { name: 'Today', exact: true })
      .click();
    await page.getByRole('tab', { name: 'Week' }).click();
    const weekPager = page.locator('[data-period-pager="true"]').first();
    await expect(weekPager).toBeVisible();
    const previewWeekFirstDayHeight = await weekPager.evaluate((el) => {
      const card = el.querySelector(
        '[data-pane="next"] .rs-period-pane-preview-inner .rs-surface-card',
      ) as HTMLElement | null;
      return card ? card.getBoundingClientRect().height : 0;
    });
    expect(previewWeekFirstDayHeight).toBeGreaterThanOrEqual(260);
    const weekHeading = page.locator('main h2').first();
    const initialWeekLabel = (await weekHeading.textContent())?.trim() ?? '';
    await touchSwipe(weekPager, -260);
    await expect(weekHeading).not.toHaveText(initialWeekLabel);
    const liveWeekFirstDayHeight = await weekPager.evaluate((el) => {
      const card = el.querySelector(
        '[data-pane="current"] .rs-surface-card',
      ) as HTMLElement | null;
      return card ? card.getBoundingClientRect().height : 0;
    });
    expect(Math.abs(liveWeekFirstDayHeight - previewWeekFirstDayHeight)).toBeLessThanOrEqual(4);
    await touchSwipe(weekPager, 260);
    await expect(weekHeading).toHaveText(initialWeekLabel);
    const firstMoveBtn = page.locator('button[aria-label^="Move "]').first();
    await firstMoveBtn.click();
    const miniCal = page.getByLabel('Visual move date calendar');
    await expect(miniCal).toBeVisible();
    const miniMonthText = miniCal.locator('div.mb-2 span').first();
    const initialMiniMonth = (await miniMonthText.textContent())?.trim() ?? '';
    const miniPager = miniCal.locator('[data-period-pager="true"]').first();
    await expect(miniPager).toBeVisible();

    await touchSwipe(miniPager, -220);
    await expect(miniMonthText).not.toHaveText(initialMiniMonth);

    // 4. MobilePageShell has no custom inline transform style and returns cleanly via Go back
    const moveRegion = page.getByRole('region', { name: /Move / });
    const inlineTransform = await moveRegion.evaluate((el) => el.style.transform);
    expect(inlineTransform).toBe('');
    await page.getByRole('button', { name: 'Go back' }).click();
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();
  });

  test('passes axe-core checks with zero violations across Onboarding, Task Detail, Move, and Settings overlays', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const assertCleanOverlayAxe = async (label: string) => {
      await page
        .waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
        .catch(() => undefined);
      await page.evaluate(async () => {
        const finite = document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
        await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
      });
      const results = await new AxeBuilder({ page }).analyze();
      const nonMinor = results.violations.filter(
        (v) =>
          v.impact === 'critical' ||
          v.impact === 'serious' ||
          v.impact === 'moderate',
      );
      expect(nonMinor, `${label} axe violations`).toEqual([]);
    };

    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Welcome to Recurring Schedule' }),
    ).toBeVisible();
    await assertCleanOverlayAxe('Onboarding overlay');

    await page.getByRole('button', { name: 'Skip tour' }).click();
    await expect(page.getByRole('heading', { name: /^Scheduled \(/ })).toBeVisible();

    // Open Settings & Backup overlay and verify tabs + destructive confirmation Cancel flow + axe
    await page.getByRole('button', { name: /Settings and backup/i }).click();
    const settingsTabs = page.getByRole('tablist', { name: 'Settings sections' });
    await expect(settingsTabs).toBeVisible();
    await assertCleanOverlayAxe('Settings & Backup — Preferences');

    await settingsTabs.getByRole('tab', { name: 'Schedule & Packs' }).click();
    await expect(page.getByText('Starter Template Packs')).toBeVisible();

    await settingsTabs.getByRole('tab', { name: 'Backup & Sync' }).click();
    await assertCleanOverlayAxe('Settings & Backup — Backup & Sync');

    await page.getByRole('button', { name: 'Reset to Default Seed' }).click();
    await expect(page.getByRole('button', { name: 'Confirm Reset All Data' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Confirm Reset All Data' })).toHaveCount(0);

    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close settings' }).click();
    }

    // Open Plan -> Week -> Task Detail & Move overlays
    await page.getByRole('navigation', { name: 'App mode' }).getByRole('button', { name: 'Plan' }).click();
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();

    await page.locator('button[title^="View history for "]').first().click();
    await expect(page.getByRole('tablist', { name: 'Task occurrence history' })).toBeVisible();
    await assertCleanOverlayAxe('Task Detail overlay');

    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close task details' }).click();
    }

    await page.locator('button[aria-label^="Move "]').first().click();
    await expect(page.getByLabel('Or enter a specific date')).toBeVisible();
    await assertCleanOverlayAxe('Move Occurrence overlay');
  });

  test('SwipeActionRow recovers to rest position after viewport resize and non-user scroll drift', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'Mobile-only swipe recovery check');
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();
    await expect(page.getByRole('heading', { name: /^Scheduled \(/ })).toBeVisible();

    const firstTrack = page.locator('.rs-swipe-row[data-swipe-ready="true"] .rs-swipe-track').first();
    await expect(firstTrack).toBeVisible();

    // Simulate non-user scrollLeft drift (half-open green Done lane) without a touch gesture
    await firstTrack.evaluate((el) => {
      el.scrollLeft = Math.round(el.clientWidth * 0.4);
    });

    await expect
      .poll(async () =>
        firstTrack.evaluate((el) => {
          const content = el.querySelector('.rs-swipe-content') as HTMLElement | null;
          const restLeft = content && content.offsetLeft > 0 ? content.offsetLeft : el.clientWidth;
          return Math.abs(el.scrollLeft - restLeft);
        }),
      )
      .toBeLessThanOrEqual(2);

    // Resize viewport width and confirm the row stays cleanly centered at rest
    await page.setViewportSize({ width: 360, height: 780 });
    await expect
      .poll(async () =>
        firstTrack.evaluate((el) => {
          const content = el.querySelector('.rs-swipe-content') as HTMLElement | null;
          const restLeft = content && content.offsetLeft > 0 ? content.offsetLeft : el.clientWidth;
          return Math.abs(el.scrollLeft - restLeft);
        }),
      )
      .toBeLessThanOrEqual(2);
    await expect(page.locator('button[aria-label^="Undo:"]')).toHaveCount(0);
  });

  test('supports emoji & Unicode safely across category creation, task PK guard, IndexedDB persistence, search, and sync code', async ({
    page,
  }, testInfo) => {
    const isMobile = testInfo.project.name === 'mobile';
    const emojiCategory = '🏠 Home & 🌿 Garden';
    const emojiTaskName = '🧹 Wipe counters 👨‍👩‍👧‍👦 🇮🇳';
    const emojiNotes = 'Check under ☕️ mug — naïve résumé';
    const emojiChecklist = '☀️ Polish sink 👍🏽';

    await page.goto('/');
    await page.getByRole('button', { name: 'Skip tour' }).click();

    // Use direct Add Task button on Today mode
    await page.getByRole('button', { name: /Add Task/i }).click();
    const addContainer = isMobile
      ? page.getByRole('region', { name: 'Add a task' })
      : page.getByRole('dialog');
    await expect(addContainer).toBeVisible();

    // Create an emoji-rich category inline
    await addContainer.getByRole('button', { name: 'New Category' }).click();
    await addContainer.getByLabel('Category Name', { exact: true }).fill(emojiCategory);
    await addContainer.getByRole('button', { name: 'Create', exact: true }).click();
    await expect(addContainer.getByLabel('Task category')).toContainText(emojiCategory);

    // Reject emoji characters in Short Code primary key and show inline alert
    await addContainer.locator('summary', { hasText: 'Advanced: Custom Short Code' }).click();
    const shortCodeInput = addContainer.getByLabel(/Short Code/i);
    await shortCodeInput.fill('🧹1');
    await expect(addContainer.getByRole('alert')).toContainText(/A–Z/);
    await expect(addContainer.getByRole('alert')).toContainText(/Emojis are welcome/i);
    await addContainer.getByRole('button', { name: 'Add task', exact: true }).click();
    await expect(addContainer).toBeVisible();

    // Clear Short Code so auto ASCII key is generated, then populate emoji Task Name, Notes, and Checklist
    await shortCodeInput.fill('');
    await addContainer.getByLabel('Task Name', { exact: true }).fill(emojiTaskName);
    await addContainer.getByPlaceholder('Optional details or instructions...').fill(emojiNotes);
    await addContainer.getByPlaceholder('e.g., Check NAS health').fill(emojiChecklist);
    await addContainer.getByRole('button', { name: 'Add step' }).click();
    await expect(addContainer.getByRole('textbox', { name: 'Checklist step 1' })).toHaveValue(emojiChecklist);

    await addContainer.getByRole('button', { name: 'Add task', exact: true }).click();
    await expect(addContainer).toHaveCount(0);

    // Reload and verify IndexedDB persistence + NFC/emoji search in Plan -> Tasks
    await page.reload();
    await page.getByRole('navigation', { name: 'App mode' }).getByRole('button', { name: 'Plan' }).click();
    await page.getByRole('tab', { name: 'Tasks' }).click();

    const searchInput = page.getByRole('searchbox', { name: 'Search tasks' });
    if (!(await searchInput.isVisible())) {
      await page.getByRole('button', { name: /Filters/ }).click();
    }
    await searchInput.fill('👨‍👩‍👧‍👦');
    await expect(page.getByText(emojiTaskName)).toBeVisible();
    await expect(page.locator('article', { hasText: emojiTaskName }).getByText(emojiCategory)).toBeVisible();

    // Verify compact sync code generation round-trips emoji content without throwing
    await page.getByRole('button', { name: /Settings and backup/i }).click();
    const settingsTabs = page.getByRole('tablist', { name: 'Settings sections' });
    await settingsTabs.getByRole('tab', { name: 'Backup & Sync' }).click();
    await page.getByRole('button', { name: 'Generate Code / QR' }).click();
    await expect(page.getByLabel('Generated sync code')).toHaveValue(/^RS4Q\./);

    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close settings' }).click();
    }

    await page
      .waitForFunction(() => !document.documentElement.matches(':active-view-transition'))
      .catch(() => undefined);
    await page.evaluate(async () => {
      const finite = document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
      await Promise.all(finite.map((a) => a.finished.catch(() => undefined)));
    });
    const results = await new AxeBuilder({ page }).analyze();
    const severe = results.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    );
    expect(severe, 'axe-core violations after emoji workflow').toEqual([]);
  });
});
