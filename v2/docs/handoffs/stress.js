// The stress scene (A0's method), for the browser console.
//
// 1. Open the game (dev server or a deploy) in a visible Chrome window at
//    1280×800. Keep the tab in front: a hidden tab throttles rAF and the fps
//    reads ~1.
// 2. Start Sandbox from the title.
// 3. Paste this file into the DevTools console and press Enter. It builds
//    testkit.furnishSandbox's floor through the command path (about 2,000
//    objects), hires sandbox.stress.test.ts's 90 staff, spawns 500 guests,
//    waits for them to spread out, then measures each view on High and on Low
//    (dynamic resolution off, render scale 1) for 5 s.
// 4. It prints a table: fps (mean over the 5 s), worst frame, draw calls and
//    triangles (max over the 5 s), guests on the floor.
//
// Budgets on High (NEXT-SESSION.md): ≥ 55 fps, ≤ 300 calls, ≤ 1.5M triangles.
// The views match A0's baseline in 10-alive-2.md; (70,44) is the risk view.

(async () => {
  const { sim, stage, god } = window.__v2;
  const VIEWS = [
    ['overview', 48, 32, 76.8],
    ['mid', 40, 30, 30],
    ['close', 40, 30, 10],
    ['slot 8 m (16,30)', 16, 30, 8],
    ['slot 8 m (24,12)', 24, 12, 8],
    ['slot 8 m (70,44)', 70, 44, 8],
    ['street (100,32.5)', 100, 32.5, 30],
  ];
  const STAFF = {
    dealer: 50,
    janitor: 12,
    security: 8,
    mechanic: 8,
    bartender: 2,
    waitress: 6,
    cashier: 2,
    pitBoss: 2,
  };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // The floor plan, for the doors the layout keeps clear.
  const { floor } = await sim.command({ type: 'save' });
  const cols = floor.cols;
  const walls = floor.walls.filter((w) => w.door);
  const key = (c, r) => r * cols + c;
  const keepClear = new Set();
  for (const w of walls) {
    const other = w.edge === 'w' ? { col: w.col - 1, row: w.row } : { col: w.col, row: w.row - 1 };
    for (const c of [w, other])
      for (let dr = -2; dr <= 2; dr++)
        for (let dc = -2; dc <= 2; dc++)
          if (Math.abs(dc) + Math.abs(dr) <= 2) keepClear.add(key(c.col + dc, c.row + dr));
  }
  let placed = 0;
  const put = (defId, col, row) =>
    sim.command({ type: 'place', defId, col, row, rot: 0 }).then(
      () => (placed++, true),
      () => false,
    );
  const tables = [
    'blackjack-table',
    'roulette-table',
    'craps-table',
    'poker-table',
    'sic-bo',
    'three-card-poker',
    'pai-gow',
  ];
  let t = 0;
  for (let row = 22; row <= 38; row += 4)
    for (let col = 30; col <= 54; col += 4) {
      if (!(await put(tables[t++ % tables.length], col, row))) continue;
      for (let dr = -1; dr < 3; dr++)
        for (let dc = -1; dc < 3; dc++) keepClear.add(key(col + dc, row + dr));
    }
  // The rest in one batch: the worker runs commands in the order sent, so a
  // fallback (plant, then neon sign) only lands where the game before it failed.
  const batch = [];
  for (let row = 6; row <= 14; row += 4)
    for (let col = 61; col <= 80; col += 4) batch.push(put('high-limit-table', col, row));
  for (let row = 5; row <= 12; row += 2) batch.push(put('toilet', 5, row));
  for (let col = 45; col <= 52; col += 2) batch.push(put('toilet', col, 58));
  for (let col = 6; col <= 20; col += 3) batch.push(put('food-stall', col, 58));
  batch.push(put('bar', 6, 46), put('bar', 10, 46));
  for (let row = 4; row < 60; row++) {
    if (row % 3 === 1) continue;
    for (let col = 4; col < 84; col++) {
      if (col % 11 === 0 || keepClear.has(key(col, row))) continue;
      if (col >= 58 && row <= 18) continue;
      const game = (col + row) % 7 === 0 ? 'video-poker' : 'slot-machine';
      for (const defId of [game, 'plant', 'neon-sign']) batch.push(put(defId, col, row));
    }
  }
  for (let row = 6; row <= 18; row += 2)
    for (let col = 86; col <= 94; col += 2) batch.push(put('neon-sign', col, row));
  for (let row = 47; row <= 58; row += 2)
    for (let col = 86; col <= 94; col += 2) batch.push(put('plant', col, row));
  await Promise.all(batch);
  await Promise.all(
    Object.entries(STAFF).flatMap(([kind, n]) =>
      Array.from({ length: n }, () => sim.command({ type: 'hire', kind }).catch(() => {})),
    ),
  );
  await sim.command({ type: 'debugSpawn', count: 500 });
  console.info(`stress: ${placed} objects placed; letting 500 guests spread out for 25 s…`);
  await wait(25_000);

  const rows = [];
  for (const q of ['high', 'low']) {
    stage.dynamicResolution = false;
    stage.setQuality(q);
    for (const [name, x, z, d] of VIEWS) {
      const st = await sim.command({ type: 'stats' });
      if (st.guests < 495) await sim.command({ type: 'debugSpawn', count: 500 - st.guests });
      god.setState({ ...god.getState(), focus: { x, z }, distance: d });
      await wait(2500);
      const calls = [];
      const tris = [];
      const gaps = [];
      let last = performance.now();
      const t0 = last;
      await new Promise((res) => {
        const step = (now) => {
          gaps.push(now - last);
          last = now;
          calls.push(stage.stats.calls);
          tris.push(stage.stats.triangles);
          if (now - t0 < 5000) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
      const fps = gaps.length / ((last - t0) / 1000);
      const s2 = await sim.command({ type: 'stats' });
      rows.push({
        tier: q,
        view: name,
        fps: Math.round(fps * 10) / 10,
        worstFrameMs: Math.round(Math.max(...gaps.slice(1))),
        calls: Math.max(...calls),
        tris: `${(Math.max(...tris) / 1e6).toFixed(2)}M`,
        guests: s2.guests,
        tickMs: Math.round(s2.tickMeanMs * 10) / 10,
      });
    }
  }
  console.table(rows);
})();
