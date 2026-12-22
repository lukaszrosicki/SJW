// The editor tab "Dźwięk": the surroundings of the hill (how full the stands are, the inrun surface, precipitation) and
// every sound slot: proposal A or B, silence or the user's own file, its loudness, variants for seasons and weathers, and
// listening to it. A change goes either to the shared file (all hills) or into this hill.
import { DEFAULT_CONTEXT, SLOTS, slotById, type RenderContext, type SlotId, type SoundSlot } from '../audio/catalogue';
import { SoundBank } from '../audio/bank';
import { flightMix, rideMix, type LoopMix } from '../audio/mix';
import { masterBus, playShot, startLoopSound } from '../audio/player';
import {
  ATTENDANCES, DEFAULT_SLOTS, INRUN_SURFACES, MAX_VOLUME, PRECIPS, SOUND_FILES_DIR, isSoundFileName, normalizeAttendance, normalizeHillSound, slotSettings,
  type HillSound, type SlotSettings, type SoundChoice, type SoundPick, type SoundVariant,
} from '../audio/settings';
import { SEASONS, WEATHERS, type SeasonId, type WeatherId } from '../vector/light/styles';
import { clear, field, h, selectOf } from './dom';
import { slug, type Model } from './state';
import type { SoundStore } from './soundStore';

export interface SoundTabOpts {
  model: () => Model;
  store: SoundStore;
  dev: () => boolean;
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
  /** the hill's settings changed here */
  changed: () => void;
  saveHill: () => Promise<void>;
  /** the settings are a style's, not a hill's */
  forStyle?: boolean;
}

/** speed of the ride and flight loops when they are listened to alone, km/h */
const PREVIEW_KMH = 90;

export class SoundTab {
  private visible = false;
  private scope: 'shared' | 'hill' = 'shared';
  private ctx: RenderContext = { ...DEFAULT_CONTEXT };
  private audio: { ctx: AudioContext; master: GainNode } | null = null;
  private readonly bank = new SoundBank(import.meta.env.BASE_URL);
  private playing: { key: string; stop: () => void; volume: (v: number) => void } | null = null;
  private readonly buttons = new Map<string, HTMLButtonElement>();

  constructor(
    private readonly root: HTMLElement,
    private readonly o: SoundTabOpts,
  ) {}

  show(on: boolean): void {
    this.visible = on;
    if (on) this.render();
    else this.stop();
  }

  /** another hill */
  reset(): void {
    this.stop();
    if (this.visible) this.render();
  }

  // ---- data ----

  private hillSound(): HillSound {
    return normalizeHillSound(this.o.model().cfg.sound);
  }

  private putHill(patch: Partial<HillSound>): void {
    const cfg = this.o.model().cfg;
    const next: HillSound = { ...this.hillSound(), ...patch };
    if (!next.inrun) delete next.inrun;
    if (!next.precip) delete next.precip;
    if (!next.slots || !Object.keys(next.slots).length) delete next.slots;
    if (Object.keys(next).length) cfg.sound = next;
    else delete cfg.sound;
    this.o.changed();
    this.render();
  }

  /** what the tab shows for a slot in the chosen scope, and where it comes from */
  private shown(id: SlotId): ReturnType<typeof slotSettings> {
    return slotSettings(id, this.o.store.file.slots, this.scope === 'hill' ? this.hillSound().slots : undefined);
  }

  /** writes a slot into the chosen scope; null = take back what this scope says */
  private write(id: SlotId, settings: SlotSettings | null): void {
    if (this.scope === 'shared') {
      if (settings) this.o.store.file.slots[id] = settings;
      else delete this.o.store.file.slots[id];
      this.o.store.touched();
      this.render();
      return;
    }
    const slots = { ...this.hillSound().slots };
    if (settings) slots[id] = settings;
    else delete slots[id];
    this.putHill({ slots });
  }

  private edit(id: SlotId, change: (s: SlotSettings) => void): void {
    const copy = JSON.parse(JSON.stringify(this.shown(id).settings)) as SlotSettings;
    change(copy);
    this.write(id, copy);
  }

  // ---- listening ----

  private engine(): { ctx: AudioContext; master: GainNode } {
    if (!this.audio) {
      const ctx = new AudioContext();
      this.audio = { ctx, master: masterBus(ctx) };
    }
    void this.audio.ctx.resume();
    return this.audio;
  }

  stop(): void {
    if (!this.playing) return;
    const { key, stop } = this.playing;
    this.playing = null;
    stop();
    this.mark(key, false);
  }

  private mark(key: string, on: boolean): void {
    const b = this.buttons.get(key);
    if (!b) return;
    b.textContent = on ? '■' : '▶';
    b.classList.toggle('primary', on);
  }

  private async listen(key: string, slot: SoundSlot, c: SoundChoice): Promise<void> {
    const was = this.playing?.key === key;
    this.stop();
    if (was) return;
    if (c.pick === 'off') return this.o.status('to gniazdo jest ustawione na ciszę', 'warn');
    const { ctx, master } = this.engine();
    let cancelled = false;
    const me = { key, stop: () => { cancelled = true; }, volume: (_: number): void => {} };
    this.playing = me;
    this.mark(key, true);
    const buffer = await this.bank.load(ctx, slot.id, c, this.ctx);
    if (cancelled) return;
    if (!buffer) {
      this.stop();
      this.o.status(c.pick === 'file' ? `nie można odczytać pliku ${c.file ?? '(nie wybrany)'}` : 'nie udało się policzyć dźwięku', 'bad');
      return;
    }
    if (slot.kind === 'loop') {
      const mix: LoopMix | null = slot.id.startsWith('inrun.') || slot.id.startsWith('outrun.') ? rideMix(PREVIEW_KMH) : slot.id === 'flight' ? flightMix(PREVIEW_KMH) : null;
      const gain = (v: number): number => v * (mix?.gain ?? 1);
      const loop = startLoopSound(ctx, master, buffer, { ...mix, gain: gain(c.volume) });
      me.stop = () => loop.stop();
      me.volume = (v) => loop.set({ gain: gain(v) });
    } else {
      me.stop = playShot(ctx, master, buffer, c.volume, () => {
        if (this.playing === me) this.stop();
      });
    }
  }

  // ---- page ----

  render(): void {
    const keep = this.root.scrollTop;
    clear(this.root);
    this.buttons.clear();
    this.root.append(this.hillBox(), this.scopeBox());
    let group = '';
    let box: HTMLElement | null = null;
    for (const slot of SLOTS) {
      if (slot.group !== group) {
        group = slot.group;
        box = h('div', { class: 'box' }, [h('b', { textContent: group })]);
        this.root.append(box);
      }
      box!.append(this.slotRows(slot));
    }
    this.root.scrollTop = keep;
    if (this.playing) this.mark(this.playing.key, true);
  }

  private hillBox(): HTMLElement {
    const cfg = this.o.model().cfg;
    const own = this.hillSound();
    return h('div', { class: 'box important' }, [
      h('b', { textContent: this.o.forStyle ? 'Dźwięki tego stylu' : `Ta skocznia: ${cfg.name}` }),
      ...(this.o.forStyle ? [] : [h('div', { class: 'note', textContent: `Trybuny: ${ATTENDANCES.find(([v]) => v === normalizeAttendance(cfg.attendance))![1]} (ustawia się w edytorze stylów, karta „Kibice”).` })]),
      field('tor najazdu', selectOf([['', 'automatycznie (lato: letni, zima: lodowy)'], ...INRUN_SURFACES.map(([v, l]) => [v, l] as [string, string])], own.inrun ?? '', (v) => this.putHill({ inrun: (v || undefined) as HillSound['inrun'] }))),
      field('opad', selectOf([['', 'jak w grze (klawisz S; latem nie pada)'], ...PRECIPS.map(([v, l]) => [v, l] as [string, string])], own.precip ?? '', (v) => this.putHill({ precip: (v || undefined) as HillSound['precip'] }))),
      h('div', { class: 'note', textContent: 'To dotyczy tylko dźwięku (fizyki nie). Nawierzchnia zeskoku wynika z pory roku: zimą śnieg, latem igelit. Deszczu gra jeszcze nie rysuje.' }),
      ...(this.o.forStyle ? [] : [h('div', { class: 'row' }, [h('button', { class: 'primary', textContent: 'zapisz skocznię', disabled: !this.o.dev(), onclick: () => void this.o.saveHill() })])]),
    ]);
  }

  private scopeBox(): HTMLElement {
    const choose = (id: 'shared' | 'hill', text: string): HTMLElement =>
      h('button', { class: this.scope === id ? 'primary' : '', textContent: text, onclick: () => { this.scope = id; this.render(); } });
    const store = this.o.store;
    return h('div', { class: 'box' }, [
      h('b', { textContent: 'Które dźwięki zmieniasz' }),
      h('div', { class: 'row' }, [choose('shared', 'wszystkie skocznie'), choose('hill', this.o.forStyle ? 'tylko ten styl' : 'tylko ta skocznia')]),
      h('div', { class: 'note', textContent: this.scope === 'shared'
        ? `Zmiany trafią do ${store.path}. Skocznia, która ma własne ustawienie gniazda, zostaje przy swoim.`
        : this.o.forStyle ? 'Zmiany trafią do stylu („Zapisz styl”). Gniazda bez zmian grają jak wszędzie.' : 'Zmiany trafią do pliku skoczni (przycisk „zapisz skocznię” wyżej). Gniazda bez zmian grają jak wszędzie.' }),
      h('div', { class: 'row' }, [
        h('button', { class: 'primary', textContent: store.dirty ? 'zapisz dźwięki wspólne *' : 'zapisz dźwięki wspólne', disabled: !this.o.dev() || !store.dirty, onclick: () => void this.saveShared() }),
      ]),
      field('odsłuch', h('span', { class: 'note', textContent: 'reakcje: trybuny' }), selectOf([['full', 'pełne'], ['few', 'mało ludzi']], this.ctx.stands, (v) => { this.stop(); this.ctx = { ...this.ctx, stands: v as RenderContext['stands'] }; }),
        h('span', { class: 'note', textContent: 'wybicie z toru' }), selectOf(INRUN_SURFACES.map(([v, l]) => [v, l] as [string, string]), this.ctx.inrun, (v) => { this.stop(); this.ctx = { ...this.ctx, inrun: v as RenderContext['inrun'] }; })),
      h('div', { class: 'note', textContent: `Własne pliki: wav, ogg lub mp3, do 4 MB, w public/${SOUND_FILES_DIR}. Tylko własne, CC0 albo CC-BY z podanym autorem (docs/14); dźwięków z oryginału SJ3 nie używamy. W gniazdach ciągłych plik gra w pętli, więc powinien się gładko zapętlać.` }),
    ]);
  }

  private async saveShared(): Promise<void> {
    try {
      await this.o.store.save();
      this.o.status(`zapisano ${this.o.store.path}`, 'ok');
    } catch (e) {
      this.o.status(`błąd zapisu dźwięków: ${String(e)}`, 'bad');
    }
    this.render();
  }

  private slotRows(slot: SoundSlot): HTMLElement {
    const { settings, source } = this.shown(slot.id);
    const mine = source === (this.scope === 'hill' ? 'hill' : 'shared');
    const hillHasOwn = this.scope === 'shared' && !!this.hillSound().slots?.[slot.id];
    const origin = source === 'hill' ? 'własne tej skoczni' : source === 'shared' ? 'wspólne' : 'domyślne';
    const head = h('div', { class: 'row' }, [
      h('span', { textContent: slot.label, style: { fontWeight: '600' } }),
      h('span', { class: 'note', textContent: `${slot.kind === 'loop' ? 'pętla' : 'pojedynczy'} · ${origin}${hillHasOwn ? ' · ta skocznia ma własne' : ''}` }),
    ]);
    if (mine) head.append(h('button', { textContent: this.scope === 'hill' ? 'jak wszędzie' : 'przywróć domyślne', title: this.scope === 'shared' ? `domyślnie: ${DEFAULT_SLOTS[slot.id].pick}` : '', onclick: () => this.write(slot.id, null) }));
    const rows = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', borderTop: '1px solid var(--line)', paddingTop: '6px', marginTop: '4px' } }, [head]);
    rows.append(this.choiceRow(`${slot.id}`, slot, settings, (patch) => this.edit(slot.id, (s) => Object.assign(s, patch))));
    (settings.variants ?? []).forEach((v, i) => {
      const patch = (p: Partial<SoundVariant>): void =>
        this.edit(slot.id, (s) => {
          const next = { ...s.variants![i]!, ...p };
          if (!next.season) delete next.season;
          if (!next.weather) delete next.weather;
          s.variants![i] = next;
        });
      const when = h('div', { class: 'row', style: { paddingLeft: '28px' } }, [
        h('span', { class: 'note', textContent: 'wariant:' }),
        selectOf([['', 'każda pora roku'], ...SEASONS.map((s) => [s.id, s.label] as [string, string])], v.season ?? '', (x) => patch({ season: (x || undefined) as SeasonId | undefined })),
        selectOf([['', 'każde warunki'], ...WEATHERS.map((w) => [w.id, w.label] as [string, string])], v.weather ?? '', (x) => patch({ weather: (x || undefined) as WeatherId | undefined })),
        h('button', { textContent: 'usuń wariant', onclick: () => this.edit(slot.id, (s) => { s.variants!.splice(i, 1); if (!s.variants!.length) delete s.variants; }) }),
      ]);
      if (!v.season && !v.weather) when.append(h('span', { class: 'warn', textContent: '⚠ wybierz porę roku lub warunki, inaczej wariant nie zadziała' }));
      const row = this.choiceRow(`${slot.id}|${i}`, slot, v, patch);
      row.style.paddingLeft = '28px';
      rows.append(when, row);
    });
    rows.append(h('div', { class: 'row' }, [
      h('button', { class: 'note', textContent: '+ wariant dla pory roku / warunków', onclick: () => this.edit(slot.id, (s) => { (s.variants ??= []).push({ pick: s.pick, volume: s.volume, ...(s.file ? { file: s.file } : {}), season: 'summer' }); }) }),
    ]));
    return rows;
  }

  /** ▶, what plays, how loud; for an own file also which one and whose it is */
  private choiceRow(key: string, slot: SoundSlot, c: SoundChoice, patch: (p: Partial<SoundChoice>) => void): HTMLElement {
    const listen = h('button', { textContent: '▶', title: 'odsłuch', style: { width: '32px' }, onclick: () => void this.listen(key, slotById(slot.id), c) });
    this.buttons.set(key, listen);
    const pick = selectOf([['a', `A · ${slot.about.a}`], ['b', `B · ${slot.about.b}`], ['off', 'cisza'], ['file', 'własny plik']], c.pick, (v) => {
      this.stop();
      patch({ pick: v as SoundPick });
    });
    pick.style.maxWidth = '300px';
    const shown = h('span', { class: 'note', textContent: `${Math.round(c.volume * 100)}%`, style: { width: '38px' } });
    const volume = h('input', { type: 'range', min: '0', max: String(MAX_VOLUME * 100), step: '5', value: String(Math.round(c.volume * 100)), style: { flex: '0 0 120px' } });
    volume.addEventListener('input', () => {
      shown.textContent = `${volume.value}%`;
      if (this.playing?.key === key) this.playing.volume(Number(volume.value) / 100);
    });
    volume.addEventListener('change', () => patch({ volume: Number(volume.value) / 100 }));
    const row = h('div', { class: 'row' }, [listen, pick, volume, shown]);
    if (c.pick !== 'file') return row;
    const known = c.file && !this.o.store.files.includes(c.file) ? [c.file, ...this.o.store.files] : this.o.store.files;
    const files = selectOf([['', '— wybierz plik —'], ...known.map((f) => [f, f] as [string, string])], c.file ?? '', (v) => { this.stop(); patch({ file: v || undefined }); });
    const upload = h('input', { type: 'file', accept: '.wav,.ogg,.mp3,audio/wav,audio/ogg,audio/mpeg', disabled: !this.o.dev() });
    upload.addEventListener('change', () => void this.upload(upload, patch));
    const credit = h('input', { value: c.credit ?? '', placeholder: 'autor i licencja, np. „własne” albo „Jan K., CC-BY 4.0”', style: { flex: '1' } });
    credit.addEventListener('change', () => patch({ credit: credit.value.trim() || undefined }));
    const own = h('div', { class: 'row', style: { paddingLeft: '38px' } }, [files, upload, credit]);
    if (c.file && !c.credit) own.append(h('span', { class: 'warn', textContent: '⚠ wpisz autora i licencję' }));
    return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [row, own]);
  }

  private async upload(input: HTMLInputElement, patch: (p: Partial<SoundChoice>) => void): Promise<void> {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    const m = /^(.*)\.(wav|ogg|mp3)$/i.exec(f.name);
    const name = m ? `${slug(m[1]!) || 'dzwiek'}.${m[2]!.toLowerCase()}` : '';
    if (!isSoundFileName(name)) return this.o.status('plik musi być w formacie wav, ogg albo mp3', 'bad');
    if (f.size > 4 * 1024 * 1024) return this.o.status('plik ma więcej niż 4 MB', 'bad');
    try {
      const saved = await this.o.store.upload(name, f);
      this.bank.forget(saved);
      this.stop();
      this.o.status(`wgrano public/${SOUND_FILES_DIR}/${saved}`, 'ok');
      patch({ file: saved });
    } catch (e) {
      this.o.status(`nie wgrano pliku: ${String(e)}`, 'bad');
    }
  }
}
