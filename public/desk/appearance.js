// Blocking Desk-only bootstrap. Keep the shared Player settings read-only here.
(() => {
  const root = document.documentElement;
  const key = 'sapira.desk.interface.v1';
  const valid = value => value === 'pure' || value === 'classic';
  function read() {
    const current = localStorage.getItem(key);
    if (current !== null) return valid(current) ? current : 'pure';
    const raw = localStorage.getItem('sapira.settings.v1');
    try {
      const mode = raw && JSON.parse(raw)?.interfaceMode;
      return valid(mode) ? mode : 'pure';
    } catch { return 'pure'; }
  }
  function save(mode) {
    if (!valid(mode)) return false;
    try {
      if (localStorage.getItem(key) !== mode) localStorage.setItem(key, mode);
      return localStorage.getItem(key) === mode;
    } catch { return false; }
  }
  function initialize() {
    try {
      const mode = read();
      return { mode, saved: save(mode) };
    } catch { return { mode: 'pure', saved: false }; }
  }
  const initial = initialize();
  root.dataset.interface = initial.mode;
  root.dataset.theme = 'jade';
  window.sapiraDeskAppearance = Object.freeze({ initial, initialize, save });
})();
