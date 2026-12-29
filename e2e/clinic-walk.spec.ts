import { expect, test, type Locator, type Page } from '@playwright/test';

/*
 * The walkable clinic's browser contract: the scene boots in the lobby, the
 * keyboard walks the player, a door prompt appears near a door and the door
 * opens, the room panel follows the physical visit, the touch joystick works on
 * either side with a separate look area, and the visitor chair offers sitting
 * down and starting the existing consultation.
 */

type ClinicHook = {
  state: () => Record<string, unknown>;
  snapshot: () => Record<string, unknown>;
  setPose: (pose: { x: number; z: number; yaw: number; pitch: number }) => void;
  visitRoom: (roomId: string) => boolean;
  setHand: (hand: 'left' | 'right') => void;
  setSpeed: (speed: number) => void;
  sit: () => boolean;
  stand: () => boolean;
};

async function waitForClinic(page: Page): Promise<void> {
  await expect(page.getByTestId('clinic-scene')).toBeVisible();
  await page.waitForFunction(
    () => Boolean((window as unknown as { __RAVANPLUS_CLINIC__?: unknown }).__RAVANPLUS_CLINIC__),
    undefined,
    { timeout: 60000 },
  );
}

async function clinicState(page: Page): Promise<Record<string, unknown>> {
  return page.evaluate(() =>
    (window as unknown as { __RAVANPLUS_CLINIC__: ClinicHook }).__RAVANPLUS_CLINIC__.state(),
  );
}

async function clickRobust(locator: Locator): Promise<void> {
  // Under SwiftShader a normal Playwright click can time out after the click
  // already took effect; clicking the element directly avoids retrying a
  // button that has just been swapped out (e.g. Sit -> Stand).
  await locator.evaluate((element) => {
    (element as HTMLElement).click();
  });
}

async function touchDrag(
  page: Page,
  pointerId: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
  holdMs = 320,
): Promise<void> {
  await page.evaluate(
    ({ pointerId, from, to }) => {
      const canvas = document.querySelector('[data-testid="clinic-scene"] canvas');
      const fire = (target: EventTarget | null, type: string, point: { x: number; y: number }) =>
        target?.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            pointerType: 'touch',
            isPrimary: true,
            clientX: point.x,
            clientY: point.y,
            buttons: type === 'pointerup' ? 0 : 1,
            pressure: type === 'pointerup' ? 0 : 0.5,
          }),
        );
      fire(canvas, 'pointerdown', from);
      fire(window, 'pointermove', { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
      fire(window, 'pointermove', to);
    },
    { pointerId, from, to },
  );
  await page.waitForTimeout(holdMs);
  await page.evaluate(
    ({ pointerId, to }) => {
      window.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          pointerId,
          pointerType: 'touch',
          isPrimary: true,
          clientX: to.x,
          clientY: to.y,
          buttons: 0,
        }),
      );
    },
    { pointerId, to },
  );
}

test('the clinic can be walked, a door can be opened and the room follows', async ({ page }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: /Rooms|اتاق/ }).first().click();
  await waitForClinic(page);

  const initial = await clinicState(page);
  expect(initial.zone).toBe('lobby');
  expect(initial.roomId).toBeNull();

  // Keyboard walking.
  await page.evaluate(() => {
    (window as unknown as { __RAVANPLUS_CLINIC__: ClinicHook }).__RAVANPLUS_CLINIC__.setPose(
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
    (window as unknown as { __RAVANPLUS_CLINIC__: ClinicHook }).__RAVANPLUS_CLINIC__.setPose(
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
    (window as unknown as { __RAVANPLUS_CLINIC__: ClinicHook }).__RAVANPLUS_CLINIC__.visitRoom(
      'sex-therapy',
    );
  });
  await expect(page.getByTestId('rooms-active')).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('rooms-walk-hint')).toBeVisible();

  // Controls panel: walking speed stays adjustable.
  await page.getByTestId('clinic-controls-toggle').click();
  await expect(page.locator('#clinic-walk-speed')).toBeVisible();
  await page.locator('#clinic-walk-speed').evaluate((element) => {
    const input = element as unknown as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, '3');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { speed: number } } }).__RAVANPLUS_CLINIC__;
      const state = hook?.state();
      return Boolean(state && Math.abs(state.speed - 3) < 0.001);
    },
    undefined,
    { timeout: 10000 },
  );
  expect((await clinicState(page)).speed).toBe(3);
});

test('the visitor chair offers sitting down and starting the room consultation', async ({ page }) => {
  test.slow();
  await page.goto('/#/rooms');
  await waitForClinic(page);
  await page.evaluate(() => {
    const scene = document.querySelector('[data-testid="clinic-scene"]');
    scene?.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(800);

  // Walk up to the visitor chair in the child room, as a visitor would.
  await page.evaluate(() => {
    const hook = (window as unknown as { __RAVANPLUS_CLINIC__: ClinicHook }).__RAVANPLUS_CLINIC__;
    hook.setPose({ x: -7.1, z: 8.8, yaw: Math.PI / 2, pitch: 0 });
  });
  const prompt = page.getByTestId('visitor-seat-prompt');
  await expect(prompt).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId('visitor-sit')).toContainText(/نشستن|Sit down/);
  await expect(page.getByTestId('visitor-talk')).toContainText(/شروع گفت‌وگو|Start conversation/);

  const before = await clinicState(page);
  await clickRobust(page.getByTestId('visitor-sit'));
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { seatPhase: string } } }).__RAVANPLUS_CLINIC__;
      return hook?.state().seatPhase === 'seated';
    },
    undefined,
    { timeout: 40000 },
  );
  const seated = await clinicState(page);
  expect(seated.seatedRoomId).toBe('child-adolescent');
  const camera = seated.camera as { x: number; y: number; z: number; yaw: number; pitch: number };
  expect(Math.abs(camera.x - -8.25)).toBeLessThan(0.05);
  expect(Math.abs(camera.z - 8.8)).toBeLessThan(0.05);
  expect(Math.abs(camera.y - (0.028 + 1.18))).toBeLessThan(0.03);
  // Facing Noor at her desk (-10.2, 8.8): forward vector points at her.
  expect(-Math.sin(camera.yaw)).toBeLessThan(-0.98);
  expect(Math.abs(Math.cos(camera.yaw))).toBeLessThan(0.2);
  await expect(page.getByTestId('visitor-stand')).toBeVisible();
  await expect(page.getByTestId('visitor-talk')).toBeVisible();

  // Standing up returns to the same standing place in the room.
  await clickRobust(page.getByTestId('visitor-stand'));
  await page.waitForFunction(
    () => {
      const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { seatPhase: string } } }).__RAVANPLUS_CLINIC__;
      return hook?.state().seatPhase === 'standing';
    },
    undefined,
    { timeout: 40000 },
  );
  const after = await clinicState(page);
  expect(Math.abs((after.x as number) - (before.x as number))).toBeLessThan(0.05);
  expect(Math.abs((after.z as number) - (before.z as number))).toBeLessThan(0.05);

  // «شروع گفت‌وگو» opens the existing consultation chat for this room.
  await expect(page.getByTestId('visitor-seat-prompt')).toBeVisible();
  await clickRobust(page.getByTestId('visitor-talk'));
  await page.waitForFunction(() => window.location.hash.includes('/chat/child-adolescent'), undefined, {
    timeout: 30000,
  });
  await expect(page.getByTestId('chat-room-title')).toBeVisible({ timeout: 30000 });
});

test.describe('touch controls portrait', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the left and right joysticks walk while the separate look area turns', async ({ page }) => {
    test.slow();
    await page.goto('/#/rooms');
    await waitForClinic(page);
    const scene = page.getByTestId('clinic-scene');
    await page.evaluate(() => {
      document.querySelector('[data-testid="clinic-scene"]')?.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(2200);
    expect(await scene.evaluate((element) => getComputedStyle(element).touchAction)).toBe('none');
    const box = await scene.boundingBox();
    if (!box) throw new Error('scene box missing');
    const scrollBefore = await page.evaluate(() => window.scrollY);

    const joystick = page.getByTestId('clinic-joystick');
    await expect(joystick).toBeVisible();
    await expect(joystick).toHaveAttribute('data-side', 'left');
    const left = await joystick.boundingBox();
    if (!left) throw new Error('joystick missing');
    expect(left.x).toBeLessThan(box.x + box.width / 2);

    // Left joystick: drag forward from its centre.
    const beforeLeft = await clinicState(page);
    await touchDrag(
      page,
      41,
      { x: left.x + left.width / 2, y: left.y + left.height / 2 },
      { x: left.x + left.width / 2, y: left.y + left.height / 2 - 44 },
    );
    await page.waitForFunction(
      (startZ) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { z: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && hook.state().z < startZ - 0.15);
      },
      Number(beforeLeft.z),
      { timeout: 20000 },
    );
    await page.waitForTimeout(300);

    // Separate look area: drag in the upper part of the scene, outside the joystick.
    const beforeLook = await clinicState(page);
    await touchDrag(
      page,
      42,
      { x: box.x + box.width * 0.72, y: box.y + box.height * 0.35 },
      { x: box.x + box.width * 0.72 + 48, y: box.y + box.height * 0.35 },
    );
    await page.waitForFunction(
      (startYaw) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { yaw: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && Math.abs(hook.state().yaw - startYaw) > 0.05);
      },
      Number(beforeLook.yaw),
      { timeout: 10000 },
    );

    // Switch the joystick to the right side with the persistent selector.
    await clickRobust(page.getByTestId('clinic-hand-right'));
    await expect(joystick).toHaveAttribute('data-side', 'right');
    await page.waitForFunction(
      () => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { hand: string } } }).__RAVANPLUS_CLINIC__;
        return hook?.state().hand === 'right';
      },
      undefined,
      { timeout: 10000 },
    );
    const right = await joystick.boundingBox();
    if (!right) throw new Error('right joystick missing');
    const boxAfterSwitch = await scene.boundingBox();
    if (!boxAfterSwitch) throw new Error('scene box missing after switch');
    expect(right.x).toBeGreaterThan(boxAfterSwitch.x + boxAfterSwitch.width / 2);
    expect(Math.abs(right.width - left.width)).toBeLessThan(2);

    const beforeRightMove = await clinicState(page);
    await touchDrag(
      page,
      43,
      { x: right.x + right.width / 2, y: right.y + right.height / 2 },
      { x: right.x + right.width / 2, y: right.y + right.height / 2 - 44 },
    );
    await page.waitForFunction(
      (startZ) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { z: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && hook.state().z < startZ - 0.15);
      },
      Number(beforeRightMove.z),
      { timeout: 20000 },
    );

    // Look still works on the other side (now the left) after the switch.
    const beforeRightLook = await clinicState(page);
    await touchDrag(
      page,
      44,
      { x: boxAfterSwitch.x + boxAfterSwitch.width * 0.28, y: boxAfterSwitch.y + boxAfterSwitch.height * 0.35 },
      { x: boxAfterSwitch.x + boxAfterSwitch.width * 0.28 - 48, y: boxAfterSwitch.y + boxAfterSwitch.height * 0.35 },
    );
    await page.waitForFunction(
      (startYaw) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { yaw: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && Math.abs(hook.state().yaw - startYaw) > 0.05);
      },
      Number(beforeRightLook.yaw),
      { timeout: 10000 },
    );

    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThanOrEqual(2);
  });
});

test.describe('touch controls landscape', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('the joystick stays inside the scene and both sides work in landscape', async ({ page }) => {
    test.slow();
    await page.goto('/#/rooms');
    await waitForClinic(page);
    await page.evaluate(() => {
      document.querySelector('[data-testid="clinic-scene"]')?.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(2200);
    const box = await page.getByTestId('clinic-scene').boundingBox();
    if (!box) throw new Error('scene box missing');
    const joystick = page.getByTestId('clinic-joystick');
    const left = await joystick.boundingBox();
    if (!left) throw new Error('joystick missing');
    expect(left.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(left.y + left.height).toBeLessThanOrEqual(box.y + box.height + 1);

    // Right side in landscape.
    await clickRobust(page.getByTestId('clinic-hand-right'));
    await expect(joystick).toHaveAttribute('data-side', 'right');
    const boxAfter = await page.getByTestId('clinic-scene').boundingBox();
    if (!boxAfter) throw new Error('scene box missing after switch');
    const right = await joystick.boundingBox();
    if (!right) throw new Error('right joystick missing');
    expect(right.x + right.width).toBeLessThanOrEqual(boxAfter.x + boxAfter.width + 1);
    expect(right.y + right.height).toBeLessThanOrEqual(boxAfter.y + boxAfter.height + 1);
    expect(right.x).toBeGreaterThan(boxAfter.x + boxAfter.width / 2);

    const before = await clinicState(page);
    await touchDrag(
      page,
      51,
      { x: right.x + right.width / 2, y: right.y + right.height / 2 },
      { x: right.x + right.width / 2, y: right.y + right.height / 2 - 40 },
    );
    await page.waitForFunction(
      (startZ) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { z: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && hook.state().z < startZ - 0.12);
      },
      Number(before.z),
      { timeout: 20000 },
    );
    const lookBefore = await clinicState(page);
    await touchDrag(
      page,
      52,
      { x: boxAfter.x + boxAfter.width * 0.25, y: boxAfter.y + boxAfter.height * 0.3 },
      { x: boxAfter.x + boxAfter.width * 0.25 - 44, y: boxAfter.y + boxAfter.height * 0.3 },
    );
    await page.waitForFunction(
      (startYaw) => {
        const hook = (window as unknown as { __RAVANPLUS_CLINIC__?: { state: () => { yaw: number } } }).__RAVANPLUS_CLINIC__;
        return Boolean(hook && Math.abs(hook.state().yaw - startYaw) > 0.05);
      },
      Number(lookBefore.yaw),
      { timeout: 10000 },
    );
  });
});
