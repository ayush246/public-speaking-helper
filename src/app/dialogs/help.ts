import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { Greenroom } from '../greenroom';

export const KEYS: [string[], string][] = [
  [['P', 'Esc'], 'Pause, start again or leave'], [['Mouse'], 'Look around. Hold someone’s eye and they come back to you. A green glow shows the side you have forgotten'], [['A', 'D'], 'Walk left and right, where there is room to walk'],
  [['←', '→'], 'Change slide. A presentation clicker works too'], [['N'], 'Show or hide your notes'], [['G'], 'Show or hide the gauges'], [['C'], 'Show or hide what people say, as text'], [['H'], 'Hide everything, for the real feeling'], [['?'], 'This list'],
];
@Component({
  selector: 'app-help', imports: [MatButtonModule, MatDialogModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Help</h2>
    <mat-dialog-content>
      <h3>While you speak</h3>
      <dl>@for (k of keys; track k[1]) { <div><dt>@for (x of k[0]; track x) { <kbd>{{ x }}</kbd> }</dt><dd>{{ k[1] }}</dd></div> }</dl>
      <h3>How to get better, not just more used to it</h3>
      <ul>
        <li><strong>One skill at a time.</strong> Pick something under “Work on”. The gauge, the cues and the report then follow that skill.</li>
        <li><strong>Short and often.</strong> Three one-minute talks teach more than one long one. Go again straight after the report, while it is fresh.</li>
        <li><strong>Drill the weak spot</strong> for a minute, then take it back into the room.</li>
        <li><strong>Make it harder slowly.</strong> Friendly crowd first, then neutral, then tough with things going wrong.</li>
        <li><strong>Watch it back once.</strong> The room reacts to your recording as it did to you. Jump from reaction to reaction, and look at the faces.</li>
        <li><strong>Say the weak line again.</strong> The report picks one. Try three versions, and keep the one that lands.</li>
      </ul>
      <h3>Finishing</h3>
      <p>Say “thank you” and stop, or press the button. To answer a question, just talk. To cut someone off, talk over them.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-flat-button mat-dialog-close>Close</button></mat-dialog-actions>`,
  styles: `h3 { font-size: 1.05rem; margin: 22px 0 10px; color: var(--mat-sys-on-surface); } h3:first-child { margin-top: 0; } dl { margin: 0; div { display: grid; grid-template-columns: 110px 1fr; gap: 14px; padding: 6px 0; align-items: center; } dt { display: flex; gap: 6px; } dd { margin: 0; } } ul { padding-left: 20px; margin: 0; } li { margin-bottom: 8px; } strong { color: var(--mat-sys-on-surface); }`,
})
export class Help { protected readonly keys = KEYS; }

@Component({
  selector: 'app-welcome', imports: [MatButtonModule, MatDialogModule], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Welcome to the greenroom</h2>
    <mat-dialog-content>
      <p>This is a safe place to be bad at public speaking until you aren’t. You stand in front of people who listen to what you say, react, and ask questions.</p>
      <ol>
        <li><strong>Say what’s coming up</strong><span>“A toast on Saturday, five minutes.” The room, the time and the crowd are set for you.</span></li>
        <li><strong>Speak aloud</strong><span>Allow the microphone and talk as you would for real. Headphones make it better.</span></li>
        <li><strong>Watch it back, fix one line</strong><span>See the room react to your recording. Then say your weakest line again, and compare.</span></li>
      </ol>
      <p class="soft">Your voice, words and recordings stay on this computer.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end"><button mat-button (click)="close()">Look around first</button><button mat-flat-button (click)="easy()">Try one easy minute</button></mat-dialog-actions>`,
  styles: `ol { list-style: none; counter-reset: n; padding: 0; margin: 22px 0; display: grid; gap: 16px; } li { counter-increment: n; display: grid; grid-template-columns: 40px 1fr; column-gap: 14px; &::before { content: counter(n); grid-row: 1 / 3; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--mat-sys-primary-container); color: var(--mat-sys-on-primary-container); font-weight: 600; } } strong { color: var(--mat-sys-on-surface); font-size: 1.05rem; } p { max-width: 58ch; }`,
})
export class Welcome {
  private readonly g = inject(Greenroom); private readonly ref = inject(MatDialogRef);
  protected close() { this.g.set({ welcomed: true }); this.ref.close(); }
  protected easy() { this.close(); this.g.set({ venue: 'office', brief: 'Something you did last weekend', mood: 'friendly', minutes: 1, surprises: false }); void this.g.loadRoom(); void this.g.enter(); }
}
