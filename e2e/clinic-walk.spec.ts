import { expect, test, type Page } from '@playwright/test';

/*
 * The walkable clinic's browser contract: the scene boots in the lobby, the
 * keyboard walks the player, a door prompt appears near a door and the door
 * opens, and the room panel follows the physical visit.
 */
test('the clinic can be walked, a door can be opened and the room follows', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();
  await expect(page.getByTestId('clinic-scene')).toBeVisible();
  await page.waitForFunction(
    () => Boolean((window as unknown as { __RAVANPLUS_CLINIC__?: unknown }).__RAVANPLUS_CLINIC__),
    undefined,
    { timeout: 60000 },
  );
  const state = (pageArg: Page) =>
    pageArg.evaluate(() =>
      (window as unknown as { __RAVANPLUS_CLINIC__: { state: () => Record<string, unknown> } }).__RAVANPLUS_CLINIC__.state(),
    );

  const initial = await state(page);
  expect(initial.zone).toBe('lobby');
  expect(initial.roomId).toBeNull();

  // Keyboard walking.
  await page.evaluate(() => {
    (window as unknown as { __RAVANPLUS_CLINIC__: { setPose: (p: { x: number; z: number; yaw: number; pitch: number }) => void } }).__RAVANPLUS_CLINIC__.setPose(
      { x: 0, z: 9, yaw: 0, pitch: 0 },
    );
  });
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { z: number } } }).__RAVANPLUS_CLINIC__;
      return Boolean(hook && hook.state().z < 8.6);
    },
    undefined,
    { timeout: 20000 },
  );
  await page.keyboard.up('w');

  // Approach a room door, see the contextual prompt, open it with E.
  await page.evaluate(() => {
    (window as unknown as { __RAVANPLUS_CLINIC__: { setPose: (p: { x: number; z: number; yaw: number; pitch: number }) => void } }).__RAVANPLUS_CLINIC__.setPose(
      { x: -2.45, z: 10.95, yaw: Math.PI / 2, pitch: 0 },
    );
  });
  await expect(page.getByTestId('clinic-door-prompt')).toBeVisible({ timeout: 20000 });
  await page.keyboard.press('e');
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as {
        __RAVANPLUS_CLINIC__?: { state: () => { doors: Record<string, { target: number }> } };
      }).__RAVANPLUS_CLINIC__;
      return hook?.state().doors['child-adolescent']?.target === 1;
    },
    undefined,
    { timeout: 10000 },
  );
  await expect(page.getByTestId('clinic-door-prompt')).toContainText(/Close door|بستن در/, { timeout: 10000 });

  // Visiting the room through the clinic hook updates the room panel.
  await page.evaluate(() => {
    (window as unknown as { __RAVANPLUS_CLINIC__: { visitRoom: (id: string) => boolean } }).__RAVANPLUS_CLINIC__.visitRoom(
      'sex-therapy',
    );
  });
  await expect(page.getByTestId('rooms-active')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('rooms-walk-hint')).toBeVisible();

  // Controls panel: layout and speed are adjustable.
  await page.getByTestId('clinic-controls-toggle').click();
  await expect(page.locator('#clinic-walk-speed')).toBeVisible();
  await page.locator('#clinic-walk-speed').evaluate((element) => {
    const input = element as unknown as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '3');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.getByRole('button', { name: /One-thumb|یک‌انگشتی/ }).click();
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { speed: number; layout: string } } }).__RAVANPLUS_CLINIC__;
      const state = hook?.state();
      return Boolean(state && state.layout === 'one' && Math.abs(state.speed - 3) < 0.001);
    },
    undefined,
    { timeout: 10000 },
  );
  const changed = await state(page);
  expect(changed.layout).toBe('one');
  expect(changed.speed).toBe(3);
});
