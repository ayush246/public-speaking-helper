import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Dialogs } from './dialogs/dialogs';
import { Greenroom, Screen } from './greenroom';

/** The way around the app, on every screen where you aren't performing. */
@Component({
  selector: 'app-bar', imports: [MatButtonModule, MatIconModule, MatTooltipModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button class="brand" (click)="g.show('home')" aria-label="Greenroom, home"><i class="cue go"></i><span>Greenroom</span></button>
    <nav aria-label="Main">@for (p of pages; track p.id) { <button (click)="go(p.id)" [attr.aria-current]="g.screen() === p.id ? 'page' : null">{{ p.name }}</button> }</nav>
    <div><button mat-icon-button matTooltip="Settings" aria-label="Settings" (click)="d.settings()"><mat-icon svgIcon="settings" /></button><button mat-icon-button matTooltip="Help (?)" aria-label="Help" (click)="d.help()"><mat-icon svgIcon="help" /></button></div>`,
  styles: `
    :host { position: fixed; inset: 0 0 auto; z-index: 5; height: 64px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 20px 0 28px; background: color-mix(in srgb, #0c241d 92%, transparent); backdrop-filter: blur(16px); border-bottom: 1px solid rgb(255 255 255 / .07); }
    div { justify-self: end; display: flex; gap: 4px; } button:not([mat-icon-button]) { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
    .brand { justify-self: start; display: flex; align-items: center; gap: 10px; font-weight: 600; font-size: 1.1rem; padding: 8px 8px 8px 0; }
    nav { display: flex; height: 100%; button { position: relative; padding: 0 18px; color: var(--mat-sys-on-surface-variant); font-weight: 500; transition: color .2s; &:hover { color: var(--mat-sys-on-surface); } &::after { content: ''; position: absolute; inset: auto 18px 0; height: 3px; border-radius: 3px 3px 0 0; background: var(--cue-go); transform: scaleX(0); transition: transform .25s; } &[aria-current] { color: var(--mat-sys-on-surface); &::after { transform: none; } } } }
    button:focus-visible { outline: 2px solid var(--cue-go); outline-offset: -4px; border-radius: 8px; }
    @media (max-width: 620px) { :host { padding: 0 6px 0 14px; } .brand span { display: none; } nav button { padding: 0 12px; } }`,
})
export class Bar {
  protected readonly g = inject(Greenroom); protected readonly d = inject(Dialogs);
  protected readonly pages: { id: Screen; name: string }[] = [{ id: 'home', name: 'Perform' }, { id: 'drills', name: 'Drills' }, { id: 'progress', name: 'Progress' }];
  protected go(id: Screen) { if (id === 'drills') this.g.drill(); else this.g.show(id); }
}
