import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatInputModule } from '@angular/material/input';
import { MatRippleModule } from '@angular/material/core';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { Config, Greenroom } from '../greenroom';

@Component({
  selector: 'app-home', templateUrl: './home.html', styleUrl: './home.scss', changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatAutocompleteModule, MatButtonModule, MatButtonToggleModule, MatExpansionModule, MatInputModule, MatRippleModule, MatSlideToggleModule],
})
export class Home {
  protected readonly g = inject(Greenroom);
  protected readonly cfg = this.g.cfg;
  protected readonly mood = computed(() => this.g.moods.find((m) => m.id === this.cfg().mood)!);
  protected readonly best = computed(() => { const b: Record<string, number> = {}; for (const s of this.g.sessions()) if (s.score != null) b[s.venue] = Math.max(b[s.venue] ?? 0, s.score); return b; });
  protected readonly missing = computed(() => { const l = this.g.local(); return l && !(l.hear && l.speak && l.mind) ? l : null; });
  protected text(key: 'name' | 'brief' | 'notes', e: Event) { this.g.set({ [key]: (e.target as HTMLInputElement).value } as Partial<Config>); }
  protected files(e: Event) { void this.g.readSlides([...((e.target as HTMLInputElement).files ?? [])]); }
  protected go(e: Event) { e.preventDefault(); this.g.show('check'); }
}
