import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Greenroom, clock } from '../greenroom';

/** The room is frozen. Nothing is lost until you choose to leave. */
@Component({
  selector: 'app-pause', imports: [MatButtonModule, MatDialogModule], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'resume()' },
  template: `
    <h2 mat-dialog-title>Paused</h2>
    <mat-dialog-content><p class="soft">{{ line }} The clock, the recording and the audience are all waiting.</p></mat-dialog-content>
    <mat-dialog-actions class="stack">
      <button mat-flat-button (click)="resume()">Carry on</button>
      <button mat-stroked-button (click)="done(); g.restart()">Start again from the introduction</button>
      <button mat-stroked-button (click)="finish()">{{ g.view().action }} now</button>
      <button mat-button (click)="done(); g.leave()">Leave without a report</button>
    </mat-dialog-actions>`,
  styles: `.stack { display: grid; grid-template-columns: 1fr; justify-content: stretch; gap: 10px; padding: 8px 24px 24px; button { width: 100%; height: 46px; margin: 0 !important; } }`,
})
export class Pause {
  protected readonly g = inject(Greenroom); private readonly ref = inject(MatDialogRef);
  protected readonly line = this.g.view().phase === 'talk' ? `${clock(Math.max(0, this.g.cfg().minutes * 60 - this.g.view().left))} in.` : 'In the middle of the questions.';
  protected done() { this.ref.close(); }
  protected resume() { this.done(); this.g.resume(); }
  protected finish() { this.done(); this.g.resume(); this.g.session?.advance(); }
}

@Component({
  selector: 'app-sure', imports: [MatButtonModule, MatDialogModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h2 mat-dialog-title>{{ d.title }}</h2><mat-dialog-content><p class="soft">{{ d.text }}</p></mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-button [mat-dialog-close]="false">Cancel</button><button mat-flat-button class="danger" [mat-dialog-close]="true">{{ d.yes }}</button></mat-dialog-actions>`,
})
export class Sure { protected readonly d = inject<{ title: string; text: string; yes: string }>(MAT_DIALOG_DATA); }
