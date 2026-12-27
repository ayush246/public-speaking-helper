import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatRippleModule } from '@angular/material/core';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { parsePoints } from '../../core/live/points.js';
import { Dialogs } from '../dialogs/dialogs';
import { Greenroom } from '../greenroom';

@Component({
  selector: 'app-home', templateUrl: './home.html', styleUrl: './home.scss', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatAutocompleteModule, MatButtonModule, MatButtonToggleModule, MatIconModule, MatInputModule, MatRippleModule, MatSelectModule, MatSlideToggleModule],
})
export class Home {
  protected readonly g = inject(Greenroom); protected readonly d = inject(Dialogs);
  protected readonly cfg = this.g.cfg;
  protected readonly mood = computed(() => this.g.moods.find((m) => m.id === this.cfg().mood)!);
  protected readonly focus = computed(() => this.g.focuses.find((f) => f.id === this.cfg().focus));
  protected readonly count = computed(() => parsePoints(this.cfg().notes).length);
  protected readonly best = computed(() => { const b: Record<string, number> = {}; for (const s of this.g.sessions()) if (s.score != null) b[s.venue] = Math.max(b[s.venue] ?? 0, s.score); return b; });
  protected readonly missing = computed(() => { const l = this.g.local(); return l && !(l.hear && l.speak && l.mind) ? l : null; });
  protected readonly reading = signal(false); protected readonly problem = signal('');
  protected topic(e: Event) { this.g.set({ brief: (e.target as HTMLInputElement).value }); }
  protected async files(e: Event) {
    const input = e.target as HTMLInputElement, list = [...(input.files ?? [])]; if (!list.length) return; this.reading.set(true); this.problem.set('');
    const n = await this.g.readSlides(list); this.reading.set(false); input.value = ''; if (!n) this.problem.set('Those files couldn’t be read as slides. Export your deck as a PDF or as pictures.');
  }
  protected go(e: Event) { e.preventDefault(); this.g.show('check'); }
}
