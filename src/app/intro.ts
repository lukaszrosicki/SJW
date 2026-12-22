// A hill opens: the whole of it from afar with a line of welcome, then the camera drives to the jumper on the bar. Any key or
// a click ends it. Until the picture of the hill is ready a plain cover hides the old one.
import { $ } from './dom';

/** how long the whole hill is shown and how long the drive takes, ms */
const HOLD = 3400;
const DRIVE = 1700;

export class Intro {
  private at: number | null = null;
  private on = false;

  constructor() {
    $('intro').addEventListener('pointerdown', () => this.end());
  }

  get active(): boolean {
    return this.on;
  }

  start({ line, remark }: { line: string; remark: string }, sub: string): void {
    this.on = true;
    this.at = null;
    const box = $('intro');
    box.querySelector('p')!.textContent = line;
    box.querySelector('em')!.textContent = remark;
    box.querySelector('em')!.hidden = !remark;
    box.querySelector('small')!.textContent = sub;
    box.className = 'wait';
    box.hidden = false;
  }

  end(): void {
    this.on = false;
    $('intro').hidden = true;
  }

  /** once a frame: how far the camera is (FrameExtras.zoom); undefined = nothing special */
  frame(ready: boolean, now = performance.now()): number | undefined {
    if (!this.on) return undefined;
    if (this.at === null) {
      if (!ready) return 0;
      this.at = now;
    }
    const t = now - this.at;
    $('intro').className = t < HOLD ? 'on' : 'off';
    if (t >= HOLD + DRIVE) this.end();
    return Math.max(0, Math.min(1, (t - HOLD) / DRIVE));
  }
}
