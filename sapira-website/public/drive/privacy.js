function resolveSapiraLanguage(...preferences) {
  const candidates = [...preferences, ...(navigator.languages || []), navigator.language];
  for (const tag of candidates) {
    if (typeof tag !== 'string') continue;
    const primary = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (['en', 'ro', 'it'].includes(primary)) return primary;
  }
  return 'en';
}
const articles = [...document.querySelectorAll('.drive-privacy article')];
function showPrivacy() {
  let language, theme;
  try {
    language = JSON.parse(localStorage.getItem('sapira.drive.lang'));
    const driveTheme = JSON.parse(localStorage.getItem('sapira.drive.theme'));
    theme = /^(day|night)-/.test(driveTheme) ? driveTheme : localStorage.getItem('sapira.web.theme');
  } catch {}
  const requested = new URLSearchParams(location.search).get('theme');
  const themes = ['sapphire','violet','emerald','amber','monochrome','ambient','day-coast','day-sand','night-navy','night-copper'];
  document.documentElement.dataset.theme = themes.includes(requested) ? requested : themes.includes(theme) ? theme : 'sapphire';
  const preferred = [resolveSapiraLanguage(location.hash.slice(1), language)];
  const selected = preferred.map(code => articles.find(article => article.id === code)).find(Boolean);
  for (const article of articles) article.hidden = article !== selected;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + selected.id) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  document.documentElement.lang = selected.id;
  document.title = selected.querySelector('h1').textContent + ' · Sapira Drive';
}
window.addEventListener('hashchange', showPrivacy);
showPrivacy();
