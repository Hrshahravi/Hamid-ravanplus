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
  await expect(page.getByTestId('clinic-layout-one')).toBeVisible();
  // The controls sheet is inside the moving scene; use a real pointer click when
  // the environment allows it and fall back to the element's own click action.
  await page
    .getByTestId('clinic-layout-one')
    .click({ timeout: 6000 })
    .catch(async () => {
      await page.getByTestId('clinic-layout-one').evaluate((element) => {
        (element as unknown as HTMLElement).click();
      });
    });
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

test.describe('touch controls', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('dragging the movement zone walks and dragging the look zone turns without scrolling', async ({
    page,
  }) => {
    test.slow();
    await page.goto('/#/rooms');
    await expect(page.getByTestId('clinic-scene')).toBeVisible();
    await page.waitForFunction(
      () => Boolean((window as unknown as { __RAVANPLUS_CLINIC__?: unknown }).__RAVANPLUS_CLINIC__),
      undefined,
      { timeout: 60000 },
    );
    const scene = page.getByTestId('clinic-scene');
    await page.evaluate(() => {
      document.querySelector('[data-testid="clinic-scene"]')?.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(2200);
    expect(await scene.evaluate((element) => getComputedStyle(element).touchAction)).toBe('none');
    const box = await scene.boundingBox();
    if (!box) throw new Error('scene box missing');
    const scrollBefore = await page.evaluate(() => window.scrollY);
    const before = (await page.evaluate(() =>
      (window as unknown as { __RAVANPLUS_CLINIC__: { state: () => { z: number; yaw: number } } }).__RAVANPLUS_CLINIC__.state(),
    )) as { z: number; yaw: number };

    // Finger down in the left (walking) half and drag forward.
    const moveX = box.x + box.width * 0.26;
    const moveY = box.y + box.height * 0.72;
    await page.evaluate(
      ({ x, y, y2 }) => {
        const canvas = document.querySelector('[data-testid="clinic-scene"] canvas');
        const make = (type: string, cy: number, target: EventTarget | null) =>
          target?.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId: 41,
              pointerType: 'touch',
              isPrimary: true,
              clientX: x,
              clientY: cy,
              buttons: type === 'pointerup' ? 0 : 1,
              pressure: type === 'pointerup' ? 0 : 0.5,
            }),
          );
        make('pointerdown', y, canvas);
        make('pointermove', y2, window);
      },
      { x: moveX, y: moveY, y2: moveY - 58 },
    );
    await page.waitForFunction(
      (startZ) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { z: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && hook.state().z < startZ - 0.2);
      },
      before.z,
      { timeout: 20000 },
    );
    await page.evaluate(({ x, y }) => {
      window.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          pointerId: 41,
          pointerType: 'touch',
          isPrimary: true,
          clientX: x,
          clientY: y,
          buttons: 0,
        }),
      );
    }, { x: moveX, y: moveY - 58 });
    await page.waitForTimeout(500);

    // Finger down on the right (look) half and drag sideways.
    const lookX = box.x + box.width * 0.8;
    const lookY = box.y + box.height * 0.42;
    const beforeLook = (await page.evaluate(() =>
      (window as unknown as { __RAVANPLUS_CLINIC__: { state: () => { yaw: number } } }).__RAVANPLUS_CLINIC__.state(),
    )) as { yaw: number };
    await page.evaluate(
      ({ x, y, x2 }) => {
        const canvas = document.querySelector('[data-testid="clinic-scene"] canvas');
        const make = (type: string, cx: number, target: EventTarget | null) =>
          target?.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId: 42,
              pointerType: 'touch',
              isPrimary: true,
              clientX: cx,
              clientY: y,
              buttons: type === 'pointerup' ? 0 : 1,
              pressure: type === 'pointerup' ? 0 : 0.5,
            }),
          );
        make('pointerdown', x, canvas);
        make('pointermove', x2, window);
        make('pointerup', x2, window);
      },
      { x: lookX, y: lookY, x2: lookX + 46 },
    );
    await page.waitForTimeout(500);
    const afterLook = (await page.evaluate(() =>
      (window as unknown as { __RAVANPLUS_CLINIC__: { state: () => { yaw: number } } }).__RAVANPLUS_CLINIC__.state(),
    )) as { yaw: number };
    expect(Math.abs(afterLook.yaw - beforeLook.yaw)).toBeGreaterThan(0.05);
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThanOrEqual(2);
  });
});
