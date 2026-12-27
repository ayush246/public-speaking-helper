import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { parsePoints } from '../../core/live/points.js';
import { byId } from '../../core/scenarios.js';
import { Greenroom, Talk } from '../greenroom';

/** Talks you prepared earlier. */
@Component({
  selector: 'app-talks', imports: [MatButtonModule, MatDialogModule, MatIconModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>My talks</h2>
    <mat-dialog-content>
      <ul>@for (t of g.talks(); track t.id) { <li><div><strong>{{ t.brief }}</strong><span class="soft">{{ name(t) }}, {{ t.minutes }} min, {{ points(t) }} points</span></div><button mat-stroked-button (click)="use(t)">Use</button><button mat-icon-button [attr.aria-label]="'Delete ' + t.brief" (click)="g.dropTalk(t.id)"><mat-icon svgIcon="remove" /></button></li> }
      @empty { <li>Nothing saved. “Plan your talk” has a button to save one.</li> }</ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-flat-button mat-dialog-close>Close</button></mat-dialog-actions>`,
  styles: `ul { list-style: none; margin: 0; padding: 0; } li { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: center; padding: 12px 0; border-top: 1px solid var(--mat-sys-outline-variant); &:first-child { border: 0; } } strong { display: block; color: var(--mat-sys-on-surface); }`,
})
export class Talks {
  protected readonly g = inject(Greenroom); private readonly ref = inject(MatDialogRef);
  protected name(t: Talk) { return byId(t.venue).name; } protected points(t: Talk) { return parsePoints(t.notes).length; }
  protected use(t: Talk) { this.g.useTalk(t); this.ref.close(); }
}
