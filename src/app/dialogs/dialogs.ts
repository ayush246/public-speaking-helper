import { Injectable, inject } from '@angular/core';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';

import type { Line } from './retake';

/** Opens the app's dialogs. Each is loaded when it is first needed. */
@Injectable({ providedIn: 'root' })
export class Dialogs {
  private readonly dialog = inject(MatDialog);
  get open() { return this.dialog.openDialogs.length > 0; }
  private show(c: any, o: MatDialogConfig = {}) { return this.dialog.open(c, { maxWidth: '94vw', maxHeight: '92vh', autoFocus: 'dialog', ...o }); }
  async settings() { this.show((await import('./settings')).Settings, { width: '620px' }); }
  async help() { this.show((await import('./help')).Help, { width: '640px' }); }
  async plan() { this.show((await import('./plan')).Plan, { width: '760px', disableClose: true }); }
  async talks() { this.show((await import('./talks')).Talks, { width: '600px' }); }
  async welcome() { this.show((await import('./help')).Welcome, { width: '620px' }); }
  async pause() { this.show((await import('./pause')).Pause, { width: '420px', disableClose: true, autoFocus: 'first-tabbable' }); }
  async retake(data: Line) { this.show((await import('./retake')).Retake, { width: '820px', data }); }
  async sure(title: string, text: string, yes: string) { const { Sure } = await import('./pause'); return !!(await new Promise((ok) => this.show(Sure, { width: '440px', data: { title, text, yes } }).afterClosed().subscribe(ok))); }
}
