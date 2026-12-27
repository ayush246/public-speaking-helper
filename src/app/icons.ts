
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';

// Drawn here, so no icon font is fetched from the internet.
const line = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS: Record<string, string> = {
  notes: line('<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 13h4"/>'),
  leave: line('<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>'),
  finish: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  back: line('<path d="M14.5 6 8.5 12l6 6"/>'),
  again: line('<path d="M19 12a7 7 0 1 1-2-4.9M19 4v4h-4"/>'),
  download: line('<path d="M12 4v11m-4.5-4L12 15.5 16.5 11M5 20h14"/>'),
  play: line('<path d="M8 5.5v13l10.5-6.5z"/>'),
  stop: line('<path d="M7 7h10v10H7z"/>'),
  gauge: line('<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="m12 14 3.5-5"/>'),
};
export const registerIcons = (r: MatIconRegistry, s: DomSanitizer) => { for (const [k, v] of Object.entries(ICONS)) r.addSvgIconLiteral(k, s.bypassSecurityTrustHtml(v)); };
