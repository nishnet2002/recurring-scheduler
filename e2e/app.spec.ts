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
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();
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
    await expect(page.getByRole('tablist', { name: 'Schedule view' })).toBeVisible();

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

    // Open a task detail drawer/page and jump directly to Edit
    const firstTaskCodeBtn = page
      .locator('button[title^="View history for "]')
      .first();
    await firstTaskCodeBtn.click();
    await page.getByRole('button', { name: /^(Edit|Manage Task)$/ }).click();
    await expect(page.getByRole('button', { name: 'Save Task' })).toBeVisible();

    if (isMobile) {
      expect(page.url()).toContain('#/catalog?edit=');
      await page.getByRole('button', { name: 'Go back' }).click();
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close Task Manager' }).click();
    }

    // Move modal / page displays Quick reschedule shortcuts and live validation
    const firstMoveBtn = page.locator('button[aria-label^="Move "]').first();
    await firstMoveBtn.click();
    await expect(page.getByText('Quick reschedule')).toBeVisible();
    await page.getByRole('button', { name: /Tomorrow|\+1 Week|Next light day/ }).first().click();
    await expect(
      page.getByText(/Good spacing|Dates may be close together|Schedule conflict/),
    ).toBeVisible();

    if (isMobile) {
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close move modal' }).click();
    }

    // About Us opens cleanly on desktop dialog and mobile #/about route
    await page.locator('footer').getByRole('button', { name: 'About Us' }).click();
    await expect(page.getByText('Bugs & Feature Requests')).toBeVisible();
    if (isMobile) {
      expect(page.url()).toContain('#/about');
      await page.getByRole('button', { name: 'Go back' }).click();
    } else {
      await page.getByRole('button', { name: 'Close About Us' }).click();
    }
  });
});
