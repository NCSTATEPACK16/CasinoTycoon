import { Shell } from './ui/shell/Shell';
import { GameAudio, audio } from './audio';
import { AmbienceFeed } from './audio/AmbienceFeed';
import { SimClient } from './client/SimClient';
import { PlayerControls } from './input/PlayerControls';
import type { PlayRequestedDetail } from './input/avatar/Interaction';
import type { PickHit } from './input/Picker';
import type { SoundName } from './audio/sounds';
import { Stage } from './render/Stage';
import { Anim } from './shared/contracts';
import { Dock } from './ui/dock/Dock';
import { Hud } from './ui/Hud';
import { Menus } from './ui/Menus';
import { Settings } from './ui/Settings';
import { Desk } from './ui/windows/Desk';
import { NO_FOCUS, focusOnClose, focusOnOpen, type InspectFocus } from './ui/windows/inspectFocus';
import { PhoneNotice } from './ui/PhoneNotice';
import { feltPoint } from './ui/play/feltPoint';
import { TablePlay } from './ui/TablePlay';
import { HeatOverlay } from './render/HeatOverlay';
import { ThoughtFeed } from './render/ThoughtIcons';
import type { GuestRow } from './worker/feedback';
import { DayReportCard } from './ui/panels/DayReportCard';
import { GuestFollower } from './ui/panels/follow';
import { HeatControl } from './ui/panels/HeatControl';
import { HelpOverlay } from './ui/panels/HelpOverlay';
import { Tutorial } from './ui/Tutorial';
import { Tips } from './ui/tutorial/Tips';
import type { DayReport } from './worker/finance';
import { guestPosition, locate } from './ui/panels/locate';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
// B15b: the regions every surface mounts into. Built before the controls,
// which hand their tool UI the same root.
const shell = new Shell(ui);

const sim = new SimClient();
const stage = new Stage(canvas);
const controls = new PlayerControls({ canvas, ui, stage, sim });
const { god, build } = controls;
const hud = new Hud(ui, sim, build);
const table = new TablePlay(sim);
const menus = new Menus(sim);
const help = new HelpOverlay();
const report = new DayReportCard();
shell.mount('windows', table.root);
// B15e: the Manage and inspect windows, in the window layer.
const panel = new Desk(sim, shell.region('windows'));
shell.mount('modal', help.root, report.root, menus.root);
// B15f: narrow or touch-only screens get a "best on a computer" notice.
shell.mount('modal', new PhoneNotice().root);
const showReport = () =>
  void sim
    .command<DayReport>({ type: 'dayReport' })
    .then((r) => report.show(r))
    .catch((err: Error) => hud.say(err.message));
report.onFinances = () => panel.open('finances');
// B12: Opening Night's guide and the first-time tips.
const tutorial = new Tutorial();
const tips = new Tips();
tutorial.watch(sim);
tutorial.onExit = () => void menus.title();
hud.mountBelowBar(tutorial.root);
// B15c: Opening Night's steps own the goal chip while it runs.
hud.goalSource = () =>
  tutorial.isActive ? { name: 'Opening Night', count: tutorial.progress } : null;
hud.onGoals = () => (tutorial.isActive ? tutorial.toggleFolded() : hud.toggleGoals());
shell.mount('hint', tips.root);
// B5: the mood/traffic heat map over the floor, and following a guest.
const heat = new HeatOverlay();
stage.scene.add(heat.object);
const heatControl = new HeatControl(sim, heat);
shell.mount('left', heatControl.root);
// A12: thought bubbles for the hovered/selected guest and in the Mood view.
const thoughtFeed = new ThoughtFeed(() => sim.command<GuestRow[]>({ type: 'guestList' }), stage.thoughts);
stage.thoughtFocus = { focus: new Set(), moodView: false };
const syncThoughts = () => {
  stage.thoughtFocus = { focus: thoughtFeed.focus, moodView: thoughtFeed.moodView };
  void thoughtFeed.poll();
};
thoughtFeed.start();
heatControl.onChange = (kind) => {
  thoughtFeed.moodView = kind === 'mood';
  syncThoughts();
};
controls.picker.addEventListener('hover', (ev) => {
  const id = (ev as CustomEvent<PickHit>).detail.agentId;
  if (id === thoughtFeed.hovered) return;
  thoughtFeed.hovered = id;
  syncThoughts();
});
const follower = new GuestFollower(sim, controls, canvas);
follower.onMessage = (t) => hud.say(t);
panel.onFollowGuest = (agentId, name) => {
  if (!follower.start(agentId, name)) hud.say('Stand up from the table first (F)');
};
panel.onReport = showReport;
controls.onMessage = (t) => hud.say(t);
const settings = new Settings(audio, stage);
settings.mount(ui, panel.wm);
audio.unlockOn(window);
const gameAudio = new GameAudio(audio, sim);
gameAudio.watchPanels([table.root, menus.root]);
panel.wm.onCreate = (root) => gameAudio.watchPanels([root]);
gameAudio.watchClicks(ui);
stage.fx.sound = (name, at, delay, rate) => audio.play(name as SoundName, { at, delay, rate });
const ambience = new AmbienceFeed(audio);
hud.ticker.onLocate = (at) => {
  if (!locate(at, { sim, controls, stage, panel })) hud.say('Stand up from the table first (F)');
};
// A12: a big-win celebration also goes on the news line, click to go there.
stage.onRenderEvent = (e) => {
  if (e.type === 'bigWin') hud.bigWin(e);
};

// ---------- sim → screen ----------

/** Autosave only once a game is under way — never the idle world behind the title. */
let playing = false;
menus.onStarted = () => (playing = true);
// B8: the career decides what the palette locks.
hud.palette.setProgress(menus.progress);
menus.onProgress = (p) => hud.palette.setProgress(p);
menus.onStarting = () => {
  tutorial.reset();
  hud.ticker.clear();
  report.resetDay();
};
let lastHour = -1;
sim.onSnapshot((s) => {
  if (s.objects) stage.setObjects(s.objects);
  if (s.floor) stage.setFloor(s.floor);
  if (s.objects) ambience.setObjects(s.objects);
  if (s.floor) ambience.setFloor(s.floor);
  ambience.setHud(s.hud.guests, s.hud.speed);
  stage.fx.speed = s.hud.speed;
  stage.handleEvents(s.events);
  hud.update(s.hud);
  tutorial.update(s.hud, s.objects, menus.isOpen);
  tips.enabled = playing && !tutorial.isActive && !menus.isOpen;
  if (tips.enabled) {
    tips.once('controls');
    if (s.hud.guests > 0) tips.once('guests');
    if (s.hud.day > 1) tips.once('finances');
  }
  if (report.dayRolled(s.hud.day) && playing && report.autoShow && !menus.isOpen) showReport();
  hud.events(s.events);
  for (const e of s.events) {
    if (e.type === 'gameOver') {
      void sim.command({ type: 'setSpeed', speed: 0 });
      void menus.gameOver(e.won, e.reason, () => {
        void sim.command({ type: 'continueScenario' });
        void sim.command({ type: 'setSpeed', speed: 1 });
      });
    }
  }
  // Autosave on the in-game hour while a game is running.
  if (s.hud.hour !== lastHour) {
    if (playing && lastHour !== -1 && !menus.isOpen) void menus.autosave().catch(() => {});
    lastHour = s.hud.hour;
  }
});

// Tell the worker which games are near the camera, so their rounds play out.
let interestKey = '';
const interestTimer = setInterval(() => {
  const ids = stage.interestIds();
  const key = ids.join(',');
  if (key === interestKey) return;
  interestKey = key;
  void sim.command({ type: 'setInterest', objectIds: ids }).catch(() => (interestKey = ''));
}, 500);

// ---------- management UI ----------

// B15d: the dock's Manage group opens the management panels.
const dock = Dock.for(ui);
for (const [tab, label, key] of [
  ['finances', 'Finances', 'P'],
  ['staff', 'Staff', 'H'],
  ['rating', 'Rating', ''],
  ['guests', 'Guests', 'G'],
  ['patrons', 'Club', 'C'],
  ['prices', 'Prices', ''],
  ['events', 'Events', ''],
] as const)
  dock.addManage(tab, `${label}${key ? ` <small>${key}</small>` : ''}`, label, () =>
    tab === 'rating' ? hud.onRating() : panel.toggle(tab),
  );
panel.onWindows = (open) => dock.markManage(open);
hud.menu.save.onclick = () => void menus.saveMenu((t) => hud.say(t));
hud.menu.load.onclick = () => {
  hud.pause();
  menus.pauseMenu(
    () => hud.resume(),
    (t) => hud.say(t),
  );
};
hud.menu.help.onclick = () => help.toggle();
hud.onRating = () => {
  panel.toggle('rating');
  tutorial.noteRating();
};
hud.onFinances = () => panel.toggle('finances');
hud.onGuests = () => panel.toggle('guests');
panel.onMessage = (t) => hud.say(t);
panel.onLocateGuest = (agentId) => {
  const at = guestPosition(sim.curr, agentId);
  if (at && !locate({ ...at, agentId }, { sim, controls, stage, panel }))
    hud.say('Stand up from the table first (F)');
};
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === '?') return help.toggle();
  if (e.code === 'Escape' && help.isOpen) return help.close();
  if (menus.isOpen) {
    if ((e.code === 'Space' || e.code === 'Escape') && menus.dismissPause()) e.preventDefault();
    return;
  }
  if (e.code === 'Space') hud.spaceKey(e);
  if (e.code === 'KeyP') panel.toggle('finances');
  if (e.code === 'KeyH') panel.toggle('staff');
  if (e.code === 'KeyC') panel.toggle('patrons');
  if (e.code === 'KeyG') panel.toggle('guests');
  if (e.code === 'KeyM') heatControl.toggle('mood');
  if (e.code === 'KeyT') heatControl.toggle('traffic');
  if (e.code === 'KeyL') heatControl.toggle('appeal');
  if (e.code === 'KeyZ') stage.showZoneOverlay((zonesOn = !zonesOn));
});
let zonesOn = false;

panel.onSell = (id) =>
  void sim
    .command<number>({ type: 'sell', objectId: id })
    .then((refund) => {
      hud.say(`Sold for $${Math.round(refund).toLocaleString()}`);
      panel.forget(id);
    })
    .catch((err: Error) => hud.say(err.message));
// The selection outline and the thought bubble follow the inspect windows,
// however they were opened (picker, Guests list, news line) or closed.
let focus: InspectFocus = NO_FOCUS;
const setFocus = (f: InspectFocus) => {
  focus = f;
  stage.setSelected(f.objectId);
  thoughtFeed.selected = f.agentId;
  syncThoughts();
};
panel.onInspect = (t) => setFocus(focusOnOpen(t));
panel.onClose = (t) => setFocus(focusOnClose(focus, t));

// God-view click with no build tool active → inspect what's under the cursor.
controls.picker.addEventListener('select', (ev) => {
  const hit = (ev as CustomEvent<PickHit>).detail;
  if (controls.tools.active || controls.director.mode !== 'god') return;
  if (hit.agentId !== null) panel.inspect({ agentId: hit.agentId });
  else if (hit.objectId) panel.inspect({ objectId: hit.objectId });
});

// Eye-level: E inspects, F sits down to play.
window.addEventListener('inspect', (ev) => {
  const d = (ev as CustomEvent<{ objectId: string; ok: boolean }>).detail;
  if (d.ok) panel.inspect({ objectId: d.objectId });
});
window.addEventListener('playRequested', (ev) => {
  const d = (ev as CustomEvent<PlayRequestedDetail>).detail;
  if (!d.game) return hud.say('This one has no player seat yet');
  panel.close();
  void table.open(d.objectId, d.game);
});
table.view = {
  setOwn: (id) => (stage.fx.own = id),
  play: (id, fx) => stage.fx.playOwn(id, fx, controls.avatar.pos),
  hand: (id, seen, wagered, settled) =>
    stage.fx.ownHand(id, seen, wagered, controls.avatar.pos, settled),
  stakes: (id, list) => stage.fx.setStakes(id, list, controls.avatar.pos),
  feltPoint: (id, x, y) => feltPoint(controls.camera, canvas, stage.objects.get(id)?.matrix, x, y),
};
canvas.addEventListener('click', (e) => {
  if (controls.director.mode === 'seat') table.clickAt(e.clientX, e.clientY);
});
table.onLeave = () => {
  if (controls.director.mode === 'seat') controls.director.stand();
};
window.addEventListener('cameraModeChange', () => {
  if (controls.director.mode !== 'seat' && table.isOpen) table.leave();
});

// ---------- frame loop ----------

function resize(): void {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  stage.resize(w, h);
  controls.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
stage.renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  controls.update(dt);
  // The capsule stays as the collision/visibility proxy; the crowd draws the person.
  const av = controls.avatar;
  for (const c of av.mesh.children) c.visible = false;
  const mode = controls.director.mode;
  // Seated, the body stays in its seat in front of the lens, playing.
  stage.avatar =
    (av.mesh.visible || mode === 'seat') && mode !== 'first'
      ? {
          x: av.pos.x,
          z: av.pos.z,
          heading: av.heading,
          moving: Math.hypot(av.vel.x, av.vel.z) > 0.2,
          anim: mode === 'seat' ? Anim.Play : undefined,
        }
      : null;
  if (sim.curr) stage.updateAgents(sim.prev, sim.curr, sim.alpha(now));
  stage.setHovered(controls.interaction.target?.id ?? null); // A11: highlight the avatar's interact target
  stage.render(controls.camera);
  audio.update(controls.camera);
  ambience.update(controls.camera, now / 1000);
});

// Clean teardown on page unload or Vite HMR replacement.
let disposed = false;
function dispose(): void {
  if (disposed) return;
  disposed = true;
  clearInterval(interestTimer);
  thoughtFeed.stop();
  window.removeEventListener('resize', resize);
  heat.dispose();
  stage.dispose();
  sim.dispose();
  audio.dispose();
}
window.addEventListener('beforeunload', dispose, { once: true });
import.meta.hot?.dispose(dispose);

// Title screen once the worker is up; the sim idles at speed 0 behind it.
void sim.command({ type: 'setSpeed', speed: 0 }).then(() => menus.title());

// Debug/test hook for browser playtests.
Object.assign(window, {
  __v2: {
    sim,
    stage,
    god,
    build,
    controls,
    panel,
    table,
    menus,
    hud,
    audio,
    settings,
    ambience,
    dispose,
  },
});
