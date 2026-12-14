/* Sapira Radio Compact UI 1.0 — retains the original radio nodes and listeners. */
(function () {
  'use strict';
  const modal = document.getElementById('radio-modal');
  const content = modal?.querySelector('.radio-content');
  const header = content?.querySelector('.radio-header');
  const scroll = content?.querySelector('.radio-scroll-body');
  const search = document.getElementById('radio-search');
  const country = document.getElementById('station-country');
  const scope = content?.querySelector('.station-scope');
  const memories = content?.querySelector('.station-memories');
  const tabs = document.getElementById('radio-country-tabs');
  const filter = content?.querySelector('.radio-filter-bar');
  const source = document.getElementById('radio-source-switch');
  const genres = document.getElementById('radio-genre-chips');
  // Fail open if a different player layout or incomplete radio-hub is loaded.
  if (!modal || !content || !header || !scroll || !search || !country || !scope || !memories || !tabs || !filter || !source || !genres || modal.hasAttribute('data-compact-ui')) return;
  const controls = [scope, memories, tabs, filter, source];
  if (controls.some(node => node.parentElement !== content)) return;
  const mobile = matchMedia('(max-width: 680px)');
  const dictionary = {
    ro: {search:'Caută', settings:'Setări radio', hint:'Nume sau gen', active:'Filtre active', clear:'Șterge căutarea'},
    en: {search:'Search', settings:'Radio settings', hint:'Name or genre', active:'Filters active', clear:'Clear search'},
    it: {search:'Cerca', settings:'Impostazioni radio', hint:'Nome o genere', active:'Filtri attivi', clear:'Cancella ricerca'}
  };
  const labels = () => dictionary[window.__sapiraCore?.getLanguage?.() || document.documentElement.lang.split('-')[0]] || dictionary.en;
  const make = (tag, cls) => {const e=document.createElement(tag); if(cls)e.className=cls; return e;};
  const icons = {search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--surface-1)"/><circle cx="15" cy="17" r="2.5" fill="var(--surface-1)"/>'};
  function tool(mode) {
    const b=make('button','sapira-radio-tool'); b.type='button'; b.setAttribute('aria-controls','sapira-radio-controls'); b.setAttribute('aria-expanded','false');
    b.innerHTML=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">${icons[mode]}</svg><span class="sapira-radio-tool-text"><span class="sapira-radio-tool-title"></span><span class="sapira-radio-tool-detail"></span></span><svg class="sapira-radio-chevron" aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m3 6 5 5 5-5"/></svg>`;
    return b;
  }
  const toolbar=make('div','sapira-radio-tools');
  const searchButton=tool('search'), settingsButton=tool('settings');
  toolbar.append(searchButton,settingsButton);
  const panel=make('div','sapira-radio-controls'); panel.id='sapira-radio-controls';
  // Move existing nodes, do not clone: preserves input state, options, event listeners.
  content.insertBefore(toolbar,scope); content.insertBefore(panel,scope); panel.append(...controls);
  const clear=make('button','sapira-radio-clear'); clear.type='button'; clear.textContent='×'; clear.hidden=true;
  search.parentElement.append(clear);
  function updateSummary() {
    const t=labels(); const query=search.value.trim();
    const genre=genres.querySelector('[aria-pressed="true"], .is-active');
    const activeGenre=!genres.hidden && !!genre?.dataset.genre;
    const activeSource=!source.hidden && !!modal.dataset.sourceView && modal.dataset.sourceView!=='all';
    searchButton.querySelector('.sapira-radio-tool-title').textContent=t.search;
    searchButton.querySelector('.sapira-radio-tool-detail').textContent=query||t.hint;
    searchButton.dataset.filtered=String(!!query);
    settingsButton.querySelector('.sapira-radio-tool-title').textContent=t.settings;
    const countryName=country.selectedOptions[0]?.textContent || country.value;
    settingsButton.querySelector('.sapira-radio-tool-detail').textContent=[countryName,(activeGenre||activeSource)?t.active:''].filter(Boolean).join(' · ');
    settingsButton.dataset.filtered=String(activeGenre||activeSource);
    clear.setAttribute('aria-label',t.clear); clear.hidden=!search.value;
  }
  function setMode(mode, focus=false) {
    const old=modal.dataset.compactMode;
    const focused=document.activeElement;
    modal.dataset.compactMode=mode;
    searchButton.setAttribute('aria-expanded',String(mode==='search'));
    settingsButton.setAttribute('aria-expanded',String(mode==='settings'));
    if (mode==='closed' && panel.contains(focused) && !modal.hidden && mobile.matches) (old==='settings'?settingsButton:searchButton).focus({preventScroll:true});
    if (mode==='search' && focus && mobile.matches) search.focus({preventScroll:true});
    updateSummary();
  }
  function toggle(mode) {setMode(modal.dataset.compactMode===mode?'closed':mode,true);}
  searchButton.addEventListener('click',()=>toggle('search'));
  settingsButton.addEventListener('click',()=>toggle('settings'));
  clear.addEventListener('click',()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus({preventScroll:true});});
  search.addEventListener('input',updateSummary);
  // Enter applies the existing debounced search; collapse the keyboard and panel.
  search.addEventListener('keydown',e=>{if(e.key==='Enter' && mobile.matches && !e.isComposing){e.preventDefault();setMode('closed');}});
  country.addEventListener('change',()=>queueMicrotask(updateSummary));
  document.addEventListener('sapira:lang',()=>queueMicrotask(updateSummary));
  new MutationObserver(updateSummary).observe(country,{childList:true,subtree:true});
  new MutationObserver(updateSummary).observe(genres,{attributes:true,subtree:true,attributeFilter:['aria-pressed','class','hidden']});
  new MutationObserver(updateSummary).observe(source,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(records=>{if(records.some(r=>r.attributeName==='hidden') && modal.hidden)setMode('closed');else updateSummary();}).observe(modal,{attributes:true,attributeFilter:['hidden','data-source-view']});
  const onResize=()=>{if(mobile.matches){if(panel.contains(document.activeElement) && !modal.hidden)searchButton.focus({preventScroll:true});setMode('closed');}else updateSummary();};
  if(mobile.addEventListener)mobile.addEventListener('change',onResize);else mobile.addListener(onResize);
  setMode('closed'); modal.setAttribute('data-compact-ui','1');
})();
