import { expect, test, type Page } from '@playwright/test';

/**
 * End-to-end smoke tests: boot, live metrics, controls, camera presets,
 * heatmap overlay and passenger picking. Uses the window.__station /
 * __controls / __scene / __gl hooks exposed by the app.
 */

type Win = Window & {
  __station: {
    useApp: { getState: () => Record<string, any> };
    simControls: { pause: (p: boolean) => void; select: (id: number | null) => void };
    frames: { curr: { count: number; ids: Int32Array | number[]; agents: Float32Array; lifts: Float32Array } | null };
  };
  __controls: { camera: any; getPosition: (out?: any) => { x: number; y: number; z: number } };
  __scene: any;
  __gl: { info: { render: { frame: number } } };
};

async function boot(page: Page) {
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  // Loading screen lifts once the sim is running and shaders are compiled.
  await page.waitForFunction(() => {
    const s = (window as unknown as Win).__station?.useApp.getState();
    return s?.status === 'running' && s?.sceneReady === true && !!s?.metrics;
  }, undefined, { timeout: 150_000 });
  await expect(page.locator('.loading')).toHaveCount(0);
}

const state = <T,>(page: Page, key: string) => page.evaluate((k) => (window as unknown as Win).__station.useApp.getState()[k] as T, key);
const simTime = (page: Page) => page.evaluate(() => (window as unknown as Win).__station.useApp.getState().metrics?.t as number);

test.describe('station digital twin', () => {
  test('boots, renders and streams live metrics', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await boot(page);

    await expect(page.getByText('高鐵台中站').first()).toBeVisible();
    const t0 = await simTime(page);
    await expect.poll(() => simTime(page), { timeout: 60_000 }).toBeGreaterThan(t0 + 5);

    const frame0 = await page.evaluate(() => (window as unknown as Win).__gl.info.render.frame);
    await expect.poll(() => page.evaluate(() => (window as unknown as Win).__gl.info.render.frame)).toBeGreaterThan(frame0);

    const m = await page.evaluate(() => {
      const s = (window as unknown as Win).__station.useApp.getState().metrics;
      return { active: s.active, upcoming: s.upcoming.length, tapIn: s.totals.tapIn };
    });
    expect(m.active).toBeGreaterThan(50);
    expect(m.upcoming).toBeGreaterThan(0);
    expect(m.tapIn).toBeGreaterThan(0);

    await expect(page.getByRole('img', { name: /進站刷票/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('speed and pause controls drive the simulation', async ({ page }) => {
    await boot(page);
    await page.getByRole('group', { name: '模擬倍速' }).getByRole('button', { name: '16×' }).click();
    await expect.poll(() => state<number>(page, 'speed')).toBe(16);

    await page.getByRole('button', { name: /暫停/ }).click();
    await expect(page.getByRole('button', { name: /繼續/ })).toBeVisible();
    // Let any in-flight frame land, then time must stand still.
    await page.waitForTimeout(1500);
    const a = await simTime(page);
    await page.waitForTimeout(2500);
    expect(await simTime(page)).toBeCloseTo(a, 3);

    await page.getByRole('button', { name: /繼續/ }).click();
    await expect.poll(() => simTime(page), { timeout: 60_000 }).toBeGreaterThan(a + 1);
  });

  test('camera presets move the camera and set the level cut', async ({ page }) => {
    await boot(page);
    const pos = () =>
      page.evaluate(() => {
        const p = (window as unknown as Win).__controls.getPosition();
        return [p.x, p.y, p.z];
      });
    const start = await pos();
    await page.getByRole('button', { name: '驗票閘門' }).click();
    await expect
      .poll(async () => {
        const p = await pos();
        return Math.hypot(p[0] - start[0], p[1] - start[1], p[2] - start[2]);
      }, { timeout: 30_000 })
      .toBeGreaterThan(50);
    await expect.poll(() => state<string>(page, 'levelFocus')).toBe('concourse');

    await page.getByRole('group', { name: '樓層剖切' }).getByRole('button', { name: '3F' }).click();
    await expect.poll(() => state<string>(page, 'levelFocus')).toBe('platform');
  });

  test('arrow keys pan the camera over the ground', async ({ page }) => {
    await boot(page);
    const view = () =>
      page.evaluate(() => {
        const c = (window as unknown as Win).__controls as unknown as {
          getTarget: (o?: unknown) => { x: number; y: number; z: number };
          getPosition: (o?: unknown) => { x: number; y: number; z: number };
          distance: number;
        };
        const t = c.getTarget();
        const p = c.getPosition();
        return { tx: t.x, ty: t.y, tz: t.z, py: p.y, d: c.distance };
      });
    const a = await view();
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(1500);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(1500);
    await page.keyboard.up('ArrowUp');
    const b = await view();
    expect(Math.hypot(b.tx - a.tx, b.tz - a.tz)).toBeGreaterThan(5);
    // Height, angle and zoom are kept.
    expect(Math.abs(b.ty - a.ty)).toBeLessThan(0.01);
    expect(Math.abs(b.py - a.py)).toBeLessThan(0.01);
    expect(Math.abs(b.d - a.d)).toBeLessThan(0.01);
    // Released keys stop the motion.
    const c = await view();
    await page.waitForTimeout(500);
    const d = await view();
    expect(Math.hypot(d.tx - c.tx, d.tz - c.tz)).toBeLessThan(0.01);
  });

  test('station model switches between the Blender model and the procedural one', async ({ page }) => {
    await boot(page);
    const hasModel = () => page.evaluate(() => !!(window as unknown as Win).__scene.getObjectByName('L0_site'));
    await expect.poll(() => state<string>(page, 'stationModel')).toBe('blender');
    await expect.poll(hasModel).toBe(true);

    const group = page.getByRole('group', { name: '車站模型' });
    await group.getByRole('button', { name: '程序化原版' }).click();
    await expect.poll(() => state<string>(page, 'stationModel')).toBe('procedural');
    await expect.poll(hasModel).toBe(false);

    await group.getByRole('button', { name: 'Blender 精模' }).click();
    await expect.poll(hasModel).toBe(true);
    // The roof skin follows the roof mode.
    await page.getByRole('group', { name: '屋頂顯示' }).getByRole('button', { name: '完整' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Win).__scene.getObjectByName('L3_roofSkin')?.visible))
      .toBe(true);
  });

  test('elevator cabs are driven by the simulation', async ({ page }) => {
    await boot(page);
    const lifts = await page.evaluate(() => Array.from((window as unknown as Win).__station.frames.curr!.lifts));
    expect(lifts.length).toBe(8);
    for (let i = 0; i < lifts.length; i += 2) {
      expect(lifts[i]).toBeGreaterThanOrEqual(7 - 0.01);
      expect(lifts[i]).toBeLessThanOrEqual(15 + 0.01);
      expect(lifts[i + 1]).toBeGreaterThanOrEqual(0);
      expect(lifts[i + 1]).toBeLessThanOrEqual(1);
    }
  });

  test('scenario panel scales demand and triggers a mass inflow', async ({ page }) => {
    await boot(page);
    const panel = page.getByRole('region', { name: '旅客量控制' });
    await panel.getByRole('group', { name: '每小時班次' }).getByRole('button', { name: '10' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Win).__station.useApp.getState().metrics?.tuning?.trainsPerHour)).toBe(10);

    await panel.getByLabel('湧入人數').selectOption('1000');
    await panel.getByRole('button', { name: '觸發' }).first().click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Win).__station.useApp.getState().metrics?.pending?.surgeIn ?? 0)).toBeGreaterThan(0);
    await expect(panel.getByRole('status')).toContainText('湧入中');

    await panel.getByRole('button', { name: '恢復預設' }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as Win).__station.useApp.getState().metrics?.tuning?.trainsPerHour ?? null)).toBe(null);
  });

  test('density heatmap overlay toggles with legend', async ({ page }) => {
    await boot(page);
    await page.getByLabel('密度熱區').check();
    await expect(page.getByLabel('密度圖例')).toBeVisible();
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            let n = 0;
            (window as unknown as Win).__scene.traverse((o: any) => {
              if (o.isMesh && o.material?.map?.isDataTexture) n++;
            });
            return n;
          }),
        { timeout: 60_000 },
      )
      .toBeGreaterThanOrEqual(3);
    await page.getByLabel('密度熱區').uncheck();
    await expect(page.getByLabel('密度圖例')).toHaveCount(0);
  });

  test('clicking a passenger opens the passenger card and follow camera', async ({ page }) => {
    await boot(page);
    await page.getByRole('button', { name: '2F 大廳' }).click();
    await page.waitForTimeout(4000); // camera transition
    await page.evaluate(() => (window as unknown as Win).__station.simControls.pause(true));
    await page.waitForTimeout(2500); // interpolation settles on the last frame

    // Project concourse-level passengers to screen space; keep those clear of the panels.
    const targets = await page.evaluate(() => {
      const w = window as unknown as Win;
      const f = w.__station.frames.curr!;
      const cam = w.__controls.camera;
      cam.updateMatrixWorld();
      const v = cam.matrixWorldInverse.elements as number[];
      const p = cam.projectionMatrix.elements as number[];
      const canvas = document.querySelector('canvas')!.getBoundingClientRect();
      const mul = (m: number[], x: number, y: number, z: number, wv: number) => [
        m[0] * x + m[4] * y + m[8] * z + m[12] * wv,
        m[1] * x + m[5] * y + m[9] * z + m[13] * wv,
        m[2] * x + m[6] * y + m[10] * z + m[14] * wv,
        m[3] * x + m[7] * y + m[11] * z + m[15] * wv,
      ];
      const out: { x: number; y: number; d: number }[] = [];
      for (let i = 0; i < f.count; i++) {
        const o = i * 8;
        const y = f.agents[o + 1];
        if (y < 6.5 || y > 11) continue;
        const [vx, vy, vz, vw] = mul(v, f.agents[o], y + 1.0, f.agents[o + 2], 1);
        const [cx, cy, , cw] = mul(p, vx, vy, vz, vw);
        if (cw <= 0) continue;
        const sx = canvas.left + ((cx / cw + 1) / 2) * canvas.width;
        const sy = canvas.top + ((1 - cy / cw) / 2) * canvas.height;
        if (sx < 360 || sx > 1220 || sy < 140 || sy > 640) continue;
        out.push({ x: sx, y: sy, d: -vz });
      }
      return out.sort((a, b) => a.d - b.d).slice(0, 8);
    });
    expect(targets.length).toBeGreaterThan(0);

    const card = page.getByRole('dialog', { name: '旅客資訊' });
    for (const t of targets) {
      await page.mouse.click(t.x, t.y);
      try {
        await expect(card).toBeVisible({ timeout: 8000 });
        break;
      } catch {
        /* occluded by a sign or column: try the next passenger */
      }
    }
    await expect(card).toBeVisible();
    await expect(card).toContainText(/旅客 #\d+/);

    await card.getByRole('button', { name: '鏡頭跟隨' }).click();
    await expect.poll(() => state<string>(page, 'cameraPreset')).toBe('follow');
  });
});
