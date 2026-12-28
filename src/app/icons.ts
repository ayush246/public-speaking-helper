import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';

// Drawn here, so no icon font is fetched from the internet.
const line = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS: Record<string, string> = {
  notes: line('<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5M8.5 9h7M8.5 13h4"/>'),
  finish: line('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  back: line('<path d="M14.5 6 8.5 12l6 6"/>'),
  next: line('<path d="m9.5 6 6 6-6 6"/>'),
  again: line('<path d="M19 12a7 7 0 1 1-2-4.9M19 4v4h-4"/>'),
  download: line('<path d="M12 4v11m-4.5-4L12 15.5 16.5 11M5 20h14"/>'),
  play: line('<path d="M8 5.5v13l10.5-6.5z"/>'),
  stop: line('<path d="M7 7h10v10H7z"/>'),
  pause: line('<path d="M8.5 6v12M15.5 6v12"/>'),
  mic: line('<path d="M12 4a2.500 2.500 0 0 1 2.500 2.500v5a2.500 2.500 0 0 1-5 0v-5A2.500 2.500 0 0 1 12 4z"/><path d="M6.500 11.500a5.500 5.500 0 0 0 11 0M12 17v3"/>'),
  watch: line('<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.500"/>'),
  gauge: line('<path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="m12 14 3.5-5"/>'),
  settings: line('<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.5" cy="7" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>'),
  help: line('<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.6a2.4 2.4 0 1 1 3.4 2.3c-.8.4-1.1.9-1.1 1.7M12 16.6v.1"/>'),
  slides: line('<path d="M4 5h16v11H4zM12 16v4m-3.5 0h7"/>'),
  close: line('<path d="m6.5 6.5 11 11m0-11-11 11"/>'),
  remove: line('<path d="M5 7h14M10 7V4.5h4V7m-7.5 0 .8 12.5h9.4L17.500 7M10.500 11v5m3-5v5"/>'),
  copy: line('<path d="M9 9h10v11H9z"/><path d="M15 9V4H5v11h4"/>'),
  print: line('<path d="M7 9V4h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v6H7z"/>'),
  idea: line('<path d="M9 16.500c0-2-2.500-3-2.500-6.500a5.500 5.500 0 0 1 11 0c0 3.500-2.500 4.500-2.500 6.500zM10 20h4"/>'),
};
export const registerIcons = (r: MatIconRegistry, s: DomSanitizer) => { for (const [k, v] of Object.entries(ICONS)) r.addSvgIconLiteral(k, s.bypassSecurityTrustHtml(v)); };
