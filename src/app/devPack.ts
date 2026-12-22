// The developer panel (O1.1) and the hill pack settings behind it (H1): what it shows, what it does, and the address bar
// that mirrors it. The pack view and the profile offset are also used by the game itself.
import { DEV_TOOLS } from '../devMode';
import type { Assets } from '../game/assets';
import type { PackConfig } from '../game/pack';
import type { PackRenderer } from '../game/render/pack/renderer';
import { TrainingSession, type TrainingHill } from '../game/session';
import { idealLanding, tuneHill, type IdealStats } from '../sim';
import { createDevPanel, type PackPanelData } from '../ui/devPanel';
import { serializeDevState, type DevState } from '../ui/devState';
import { withLayerPatch } from '../vector/packLayers';

export interface DevPackContext {
  dev: DevState;
  assets: Assets;
  renderer: PackRenderer;
  session: TrainingSession;
  hills: TrainingHill[];
  /** a competition / a replay is running: they own the hill, the gate and the wind */
  competing(): boolean;
  replaying(): boolean;
  syncControls(): void;
  /** sizes the canvas again */
  fit(): void;
  /** the panel's replay button */
  replay(): void;
}

export type DevPack = ReturnType<typeof createDevPack>;

export function createDevPack(ctx: DevPackContext) {
  const { dev, assets, renderer, session, hills } = ctx;
  let panel: ReturnType<typeof createDevPanel> | null = null;

  /** H1: the config of the hill with the panel / URL overrides on top */
  const effectiveCfg = (c: PackConfig): PackConfig => {
    const p = dev.pack;
    return {
      ...withLayerPatch(c, p.layers),
      profileOffset: { dx: p.px ?? c.profileOffset?.dx ?? 0, dy: p.py ?? c.profileOffset?.dy ?? 0 },
    };
  };
  const packView = (): { fov?: number; n?: number; win?: number; aspect?: 'fixed' } => ({
    ...(dev.pack.aspect ? { aspect: dev.pack.aspect } : {}),
    ...(dev.pack.win !== null ? { win: dev.pack.win } : {}),
    ...(dev.pack.fov !== null ? { fov: dev.pack.fov } : {}),
    ...(dev.pack.n !== null ? { n: dev.pack.n } : {}),
  });
  /** the panel / URL profile offset applies to the hill in use: rebuilds it when it differs from the one it was built with */
  const ensureOffset = (): void => {
    const h = assets.pack.get(session.hill.def.id);
    if (!h) return;
    if (assets.offsetPack(session.hill.def.id, effectiveCfg(h.config).profileOffset ?? { dx: 0, dy: 0 }) && (session.stage === 'bar' || session.stage === 'done')) session.restartJump(false);
  };

  const writeUrl = (): void => {
    if (!DEV_TOOLS) return;
    const q = serializeDevState(dev, window.location.search); // (developer mode only)
    window.history.replaceState(null, '', `${window.location.pathname}${q}${window.location.hash}`);
  };
  /** what the game changed by itself (hill list, gate keys, resolution keys, S) flows back into the panel state */
  const pullFromGame = (): void => {
    dev.hill = session.hillIndex === 0 ? null : session.hill.def.id;
    if (!ctx.competing()) dev.gate = session.gate === 15 ? null : session.gate;
    dev.snow = renderer.precip;
  };
  // ---- H1: hill pack settings ----
  let packTimer = 0;
  const applyPack = (): void => {
    if (ctx.competing()) return;
    window.clearTimeout(packTimer);
    packTimer = window.setTimeout(() => {
      const base = assets.pack.get(session.hill.def.id)?.config;
      if (!base) return;
      renderer.replaceView(packView());
      TrainingSession.smoothTrack = dev.pack.smooth;
      const eff = effectiveCfg(base);
      // the physics profile moved: the hill is built again (a new profile; the render loop reloads the renderer)
      ensureOffset();
      void renderer.configure({ cfg: eff, overlay: { profile: dev.pack.lines, zone: dev.pack.zone } }).then(() => {
        ctx.fit();
        panel?.refresh();
      });
    }, 200);
  };
  const idealCache = new Map<string, IdealStats>();
  const tunedNow = new Map<string, NonNullable<PackConfig['tuned']>>();
  let packMsg = '';
  const packData = (): PackPanelData | null => {
    const hill = assets.pack.get(session.hill.def.id);
    const info = renderer.info();
    if (!hill || !info) return null;
    let ideal = idealCache.get(hill.sig);
    if (!ideal) {
      ideal = idealLanding(hill.imp.def, 20);
      idealCache.set(hill.sig, ideal);
    }
    return { cfg: effectiveCfg(hill.config), info, report: hill.imp.report, warnings: hill.imp.warnings, ideal, tuned: tunedNow.get(hill.imp.def.id) ?? hill.config.tuned ?? null, msg: packMsg };
  };
  const packConfigToSave = (): PackConfig | null => {
    const hill = assets.pack.get(session.hill.def.id);
    if (!hill) return null;
    const v = renderer.currentView;
    const cfg: PackConfig = { ...effectiveCfg(hill.config), view: { fov: v.fov, n: v.n, win: v.win ?? null, ...(v.aspect === 'fixed' ? { aspect: 'fixed' as const } : {}) } };
    const t = tunedNow.get(hill.imp.def.id);
    if (t) cfg.tuned = t;
    return cfg;
  };
  const packActions = {
    async save(): Promise<void> {
      const cfg = packConfigToSave();
      if (!cfg) return;
      const text = `${JSON.stringify(cfg, null, 2)}
`;
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}__pack/save?id=${encodeURIComponent(cfg.id)}`, { method: 'POST', body: text });
        if (!r.ok) throw new Error(String(r.status));
        packMsg = `zapisano public/hills/pack/${cfg.id}.json`;
      } catch {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
        a.download = `${cfg.id}.json`;
        a.click();
        packMsg = `pobrano ${cfg.id}.json: podmień go w public/hills/pack/`;
      }
      panel?.refresh();
    },
    async tune(): Promise<void> {
      const hill = assets.pack.get(session.hill.def.id);
      if (!hill) return;
      packMsg = 'dostrajanie (kilka sekund)...';
      panel?.refresh();
      await new Promise((r) => window.setTimeout(r, 30));
      const t = tuneHill(hill.imp.def, { seeds: 20 });
      tunedNow.set(hill.imp.def.id, { plsave: t.plsave, vxfinal: t.vxfinal, mean: Math.round(t.stats.mean * 10) / 10 });
      packMsg = `dostrojone: plsave ${t.plsave}, vxfinal ${t.vxfinal} (średnia ${t.stats.mean.toFixed(1)} m). Nie użyte w grze; trafi do JSON po zapisie.`;
      panel?.refresh();
    },
    async reload(files: boolean): Promise<void> {
      if (ctx.competing()) return; // the competition keeps the hill it started on
      const id = session.hill.def.id;
      let changed = false;
      try {
        changed = await assets.reloadPack(id);
      } catch (e) {
        packMsg = `błąd importu profilu: ${String(e instanceof Error ? e.message : e)}`;
        console.warn('[pack]', packMsg);
        panel?.refresh();
        return;
      }
      if (files) await renderer.configure({ reloadFiles: true });
      if (changed || files) {
        if (session.stage === 'bar' || session.stage === 'done') session.restartJump(false);
        packMsg = changed ? 'profil SVG / konfiguracja wczytane ponownie' : 'obrazy wczytane ponownie';
      }
      panel?.refresh();
    },
  };

  /** builds the panel and starts following the game; once, when the game is up */
  const mountPanel = (): void => {
    // back from Affinity: a changed profile SVG or config is picked up (pictures: the reload button)
    window.addEventListener('focus', () => void packActions.reload(false));
    // the release build has no developer panel (devMode.ts): the bundler drops it with the constant
    panel = !DEV_TOOLS ? null : createDevPanel({
      hills: hills.map((h, i) => ({ id: h.def.id, label: `${i + 1}. ${h.def.name} (K${h.def.kr})` })),
      state: dev,
      pack: { data: packData, actions: { ...packActions, replay: ctx.replay } },
      info: () => ({ hillId: session.hill.def.id, gate: session.gate, seed: session.currentSeed, wind: -session.jump.wind.value / 10, testWind: session.testWind, replay: ctx.replaying() }),
      onChange: (keys) => {
        for (const k of keys) {
          if ((ctx.replaying() || ctx.competing()) && (k === 'hill' || k === 'gate' || k === 'wind' || k === 'gusts')) continue; // the replay / competition owns them
          if (k === 'hill') {
            const i = hills.findIndex((h) => h.def.id === (dev.hill ?? hills[0]?.def.id));
            if (i >= 0) session.selectHill(i);
          } else if (k === 'gate') session.setGate(dev.gate ?? 15);
          else if (k === 'wind' || k === 'gusts') session.setTestWind({ ms: dev.wind, gusts: dev.gusts });
          else if (k === 'snow') void renderer.configure({ precip: dev.snow });
          else if (k === 'light') void renderer.configure({ light: dev.light });
          else if (k === 'pack') applyPack();
        }
        ctx.syncControls();
        pullFromGame();
        writeUrl();
      },
      actions: {
        newSeed: () => {
          if (ctx.replaying() || ctx.competing()) return;
          dev.seed = null;
          session.restartJump(true);
          writeUrl();
          panel?.refresh();
        },
        restart: () => {
          if (ctx.replaying()) return;
          session.restartJump(false);
          panel?.refresh();
        },
        copyLink: () => {
          dev.seed = session.currentSeed; // the link repeats this jump's wind
          writeUrl();
          const href = window.location.href;
          void navigator.clipboard?.writeText(href).catch(() => window.prompt('Link:', href));
        },
      },
    });
    let seen = '';
    window.setInterval(() => {
      const sig = `${session.currentSeed}|${session.hillIndex}|${session.gate}|${session.testWind}|${renderer.precip}|${JSON.stringify(renderer.info())}`;
      if (sig !== seen) {
        seen = sig;
        pullFromGame();
        panel?.refresh();
      }
    }, 400);
  };

  return {
    effectiveCfg,
    packView,
    ensureOffset,
    writeUrl,
    pullFromGame,
    mountPanel,
    togglePanel: (): void => panel?.toggle(),
    /** Shift+- / Shift+= changed the screen scale N */
    resolutionStepped(): void {
      dev.pack.n = renderer.currentView.n;
      panel?.refresh();
      writeUrl();
    },
  };
}
