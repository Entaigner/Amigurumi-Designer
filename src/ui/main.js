// Entry point of the app.
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/pdf-designer.css';
import { createApp } from './app.js';
import { migrateViewState, safeStart } from './safe-start.js';
import { LANG } from './strings.js';
import { registerServiceWorker } from './sw-register.js';

// First, so that a newer version can always arrive, even if this one fails to start.
registerServiceWorker();
document.documentElement.lang = LANG;
migrateViewState(localStorage);
safeStart(createApp, {
  store: localStorage,
  session: sessionStorage,
  reload: () => window.location.reload(),
  report: (err) => {
    const note = document.createElement('p');
    note.className = 'start-failed';
    note.textContent = `The app could not start: ${err instanceof Error ? err.message : err}`;
    document.body.prepend(note);
  },
});
