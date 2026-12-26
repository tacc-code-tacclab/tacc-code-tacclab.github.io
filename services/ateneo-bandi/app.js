(function () {
  'use strict';
  const state = { calls: [], visible: 12, filtered: [], catalog: null, engine: null };
  const el = id => document.getElementById(id);
  const form = el('filters');
  const fields = ['query','sector','role','region','city','institution','status','roleCheck','sort'];
  const S = window.BandiSearch;
  const storage = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k,v) { try { localStorage.setItem(k,v); return true; } catch { return false; } }, remove(k) { try { localStorage.removeItem(k); } catch {} } };
  const escape = v => String(v || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeUrl = value => { try { const u = new URL(value); return u.protocol === 'https:' ? escape(u.href) : '#'; } catch { return '#'; } };
  const formatDay = date => date ? new Intl.DateTimeFormat('it-IT',{dateStyle:'medium',timeZone:'Europe/Rome'}).format(new Date(`${date}T12:00:00Z`)) : 'Non indicata';
  const formatInstant = date => new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(date));
  const currentFilters = () => Object.fromEntries(fields.map(f => [f, el(f).value.trim()]));
  function options(id, entries) {
    el(id).replaceChildren(...entries.map(e => { const o = document.createElement('option'); o.value = typeof e === 'string' ? e : e.value; o.textContent = typeof e === 'string' ? e : e.label; return o; }));
  }
  function cities() {
    if (!state.catalog) return;
    const q = S.normalize(el('city').value.split(' — ')[0]);
    const region = el('region').value;
    options('city-options', state.catalog.cities.filter(c => (!region || c.region === region) && (!q || [c.name,...c.aliases].some(n => S.normalize(n).includes(q)))).slice(0,100).map(c => ({value:`${c.name} — ${c.province}`,label:c.region})));
  }
  function setFilters(values) { form.reset(); fields.forEach(f => { if (typeof values[f] === 'string') el(f).value = values[f]; }); cities(); }
  function makeQuery(f) {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k,v]) => { if (v && !(k==='status' && v==='active') && !(k==='sort' && v==='deadline')) p.set(k,v); });
    return `${location.pathname}${p.size ? '?'+p : ''}`;
  }
  function sectorMarkup(c) {
    if (c.sectorCodes?.length || !c.groupCodes?.length) return `<p class="sector">${escape(c.sector || c.gsd || 'Settore da verificare nel bando')}</p>`;
    const query = el('sector').value.trim() || el('query').value.trim();
    const groups = c.groupCodes.map(code => ({code, name:state.catalog.groups.find(g=>g.code===code)?.name || ''}));
    if (query) groups.sort((a,b)=>Number(state.engine.sectorMatch({groupCodes:[b.code],sector:b.name},query))-Number(state.engine.sectorMatch({groupCodes:[a.code],sector:a.name},query)));
    const labels = groups.map(g=>`${g.code} — ${g.name}`);
    return `<p class="sector">${escape(labels.slice(0,3).join(' · '))}</p>${labels.length>3 ? `<details class="sector-details"><summary>Bando multidisciplinare · mostra tutti i ${labels.length} GSD</summary><p>${escape(labels.join(' · '))}</p></details>` : ''}`;
  }
  function roleNote(c) {
    const source = c.roleSource ? `Il MUR riporta «${escape(c.roleSource)}». ` : '';
    if (c.roleCheck === 'corrected') {
      return `<p class="role-note"><strong>Ruolo corretto sul sito.</strong> ${source}Titolo e descrizione indicano «${escape(c.role)}». Controlla il bando dell’ente.</p>`;
    }
    if (c.roleCheck === 'review') {
      const options = c.roleOptions?.length > 1 ? `La scheda compare sotto più ruoli (${escape(c.roleOptions.join(', '))}). ` : '';
      return `<p class="role-note review">${source}${options}Verifica il ruolo nel bando dell’ente.</p>`;
    }
    return '';
  }
  function card(c) {
    const active = S.isActive(c), expired = S.isExpired(c), n = S.daysLeft(c);
    const label = active ? (n <= 1 ? 'Scadenza vicina' : `${n} giorni`) : expired ? 'Scaduto / chiuso' : 'Stato da verificare';
    const a = document.createElement('article'); a.className = 'call-card';
    const place = [c.city,c.region].filter(Boolean).join(', ') || 'Sede da verificare nel bando';
    a.innerHTML = `<div class="call-top"><div class="badges"><span class="badge status ${active?'':'expired'}">${label}</span><span class="badge">${c.roleCheck === 'review' ? 'Ruolo da verificare' : escape(c.role)}</span></div><span class="deadline">Scadenza · ${c.deadlineAt ? formatInstant(c.deadlineAt) : formatDay(c.deadline)} (Italia)</span></div>
      <h3>${escape(c.title)}</h3><div class="call-meta"><span>⌂ ${escape(c.institution)}</span><span>⌖ ${escape(place)}</span><span>Pubblicato ${formatDay(c.published)}</span></div>
      ${roleNote(c)}
      ${sectorMarkup(c)}
      ${c.aliases?.length ? `<p class="code-aliases">Codici equivalenti: ${escape(c.aliases.filter(x => /\d/.test(x)).join(' · '))}</p>`:''}
      ${c.locationNote ? `<p class="small-text">${escape(c.locationNote)}</p>`:''}
      ${c.detailVerified === false ? '<p class="small-text">Il MUR ha fornito la voce in elenco. Non è stato possibile aggiornare il dettaglio.</p>':''}
      ${c.detailFromCache && c.checkedAt ? `<p class="small-text">Ultima lettura del dettaglio MUR · ${formatInstant(c.checkedAt)} (Italia)</p>`:''}
      <div class="call-bottom"><span class="source">Fonte: MUR · Bandi</span><a class="official" href="${safeUrl(c.url)}" target="_blank" rel="noopener">Verifica il bando ufficiale ↗</a></div>`;
    return a;
  }
  function filterChips(f) {
    const labels={query:'Parole chiave',sector:'Disciplina',role:'Ruolo',region:'Regione',city:'Città',institution:'Ateneo',status:'Stato',roleCheck:'Controllo del ruolo'};
    const wrap=el('active-filters'); wrap.replaceChildren();
    Object.entries(labels).forEach(([key,label])=>{
      if (!f[key] || key==='status' && f.status==='all') return;
      const value=el(key).tagName==='SELECT' ? el(key).selectedOptions[0].textContent : f[key];
      const b=document.createElement('button');b.type='button';b.className='filter-chip';b.textContent=`${label}: ${value} ×`;
      b.setAttribute('aria-label',`Rimuovi filtro ${label.toLowerCase()}: ${value}`);
      b.addEventListener('click',()=>{el(key).value=key==='status'?'all':'';if(key==='region')el('city').value='';cities();render();});
      wrap.append(b);
    });
  }
  function emptyState(f) {
    const fragment=el('empty-template').content.cloneNode(true),box=fragment.querySelector('.empty');
    const choices=[];
    if(f.roleCheck)choices.push({values:{...f,roleCheck:''},label:'Rimuovi il filtro sul controllo del ruolo',explain:'Altri bandi soddisfano i restanti criteri di ricerca.'});
    if(f.role)choices.push({values:{...f,role:''},label:'Mostra gli altri ruoli',explain:`Il filtro «${f.role}» esclude bandi presenti per altri ruoli.`});
    if(f.region||f.city||f.institution)choices.push({values:{...f,region:'',city:'',institution:''},label:'Cerca in tutta Italia',explain:'Con gli stessi argomenti e lo stesso ruolo ci sono risultati fuori dal territorio o dall’ente selezionato.'});
    if(f.query&&f.sector)choices.push({values:{...f,query:''},label:'Cerca solo la disciplina',explain:'Parole chiave e Disciplina sono due filtri cumulativi: il bando deve soddisfarli entrambi.'});
    const useful=choices.map(c=>({...c,count:state.calls.filter(x=>state.engine.matches(x,c.values)).length})).filter(c=>c.count);
    if(useful.length)box.querySelector('p').textContent=useful[0].explain;
    useful.forEach(c=>{const b=document.createElement('button');b.type='button';b.className='ghost';b.textContent=`${c.label} (${c.count})`;b.addEventListener('click',()=>{setFilters(c.values);render();});box.append(b);});
    const p=document.createElement('p');p.className='small-text';p.textContent='Nessuna corrispondenza nell’indice MUR con questi filtri. Questo non certifica l’assenza di bandi negli albi dei singoli atenei.';box.append(p);
    return fragment;
  }
  function render(reset = true) {
    if (!state.engine) return;
    if (reset) state.visible = 12;
    const f = currentFilters();
    state.filtered = S.sortCalls(state.calls.filter(c => state.engine.matches(c,f)),f.sort);
    const cards = el('cards'); cards.replaceChildren(...state.filtered.slice(0,state.visible).map(card)); cards.setAttribute('aria-busy','false');
    if (!state.filtered.length) cards.append(emptyState(f));
    filterChips(f);
    el('result-count').textContent = state.filtered.length;
    el('result-agreement').textContent = state.filtered.length === 1 ? 'trovata' : 'trovate';
    const active = state.filtered.filter(c => S.isActive(c)).length, expired = state.filtered.filter(c => S.isExpired(c)).length;
    const unknown = state.filtered.length-active-expired;
    const review = state.filtered.filter(c => c.roleCheck === 'review').length;
    const summary = [`${active} ${active === 1 ? 'aperto' : 'aperti'}`, `${expired} ${expired === 1 ? 'scaduto/chiuso' : 'scaduti/chiusi'}`];
    if (unknown) summary.push(`${unknown} con stato da verificare`);
    if (review) summary.push(`${review} con ruolo da verificare`);
    el('result-summary').textContent = summary.join(' · ');
    el('load-more').hidden = state.visible >= state.filtered.length;
    history.replaceState(null,'',makeQuery(f)+location.hash);
  }
  function savedState() {
    const exists = !!storage.get('ateneo-bandi-search');
    el('restore-search').hidden = !exists; el('delete-search').hidden = !exists;
  }
  async function init() {
    try {
      const [data,catalog] = await Promise.all(['data/calls.json','data/catalogs.json'].map(async url => { let r; try { r = await fetch('https://raw.githubusercontent.com/tacc-code-tacclab/tacc-code-tacclab.github.io/main/services/ateneo-bandi/'+url+'?v=2&t='+Math.floor(Date.now()/300000),{cache:'no-store'}); if (!r.ok) throw new Error('Snapshot non disponibile'); } catch { r = await fetch(url,{cache:'no-store'}); } if (!r.ok) throw new Error('Dati non disponibili'); return r.json(); }));
      state.calls = data.calls; state.catalog = catalog; state.engine = S.create(catalog);
      catalog.regions.forEach(r => { const o=document.createElement('option'); o.value=r; o.textContent=r; el('region').append(o); });
      options('institution-options', [...catalog.institutions].sort((a,b) => a.name.localeCompare(b.name,'it')).map(i => ({value:i.name,label:[i.city,i.region,...i.aliases].filter(Boolean).join(' · ')})));
      const sectors = [...catalog.sectors.map(s => ({value:`${s.code} — ${s.name}`,label:`ex ${s.oldCodes.join(', ')} · ${s.gsd}`})), ...catalog.groups.map(g => ({value:`${g.code} — ${g.name}`,label:'Gruppo scientifico-disciplinare'})), ...catalog.oldSC.map(g => ({value:`${g.code} — ${g.name}`,label:'Settore concorsuale precedente'})), ...catalog.oldSectors.map(s => ({value:s.code,label:s.name}))];
      options('sector-options',sectors);
      el('catalog-summary').textContent = `${catalog.institutions.filter(i=>i.kind==='ateneo').length} istituzioni universitarie · ${catalog.institutions.filter(i=>i.kind!=='ateneo').length} altri enti · 20 regioni · ${catalog.cities.length.toLocaleString('it-IT')} comuni · ${catalog.groups.length} GSD · ${catalog.sectors.length} SSD attuali + codici storici`;
      el('freshness').textContent = `Ultimo controllo · ${formatInstant(data.updatedAt)}`;
      const stale = Date.now()-new Date(data.updatedAt).getTime()>36*3600000;
      el('data-notice').textContent = (stale ? 'ATTENZIONE: l’indice non viene aggiornato da oltre 36 ore. ' : '') + data.coverageNote;
      el('data-notice').hidden = false;
      const names = {professors:'Professori',researchers:'Ricercatori',contracts:'Contratti di ricerca',postdoc:'Post-doc',research:'Incarichi di ricerca',grants:'Assegni',phd:'Dottorati',technologists:'Tecnologi'};
      el('coverage-details').innerHTML = `<p>Ogni categoria viene interrogata su tutti gli enti, senza filtro territoriale. Le date sono interpretate nel fuso Europe/Rome.</p><ul>${(data.coverage||[]).map(c=>`<li><a target="_blank" rel="noopener" href="${safeUrl(c.url)}">${escape(names[c.category]||c.category)}</a>: ${c.parsed}/${c.expected} schede · ${formatInstant(c.checkedAt)}</li>`).join('')}</ul><p>Un elenco completo di atenei non garantisce che ogni bando sia comunicato al MUR. L’archivio del servizio cresce con le acquisizioni; per lo storico integrale consulta la fonte.</p>`;
      setFilters(Object.fromEntries(new URLSearchParams(location.search))); render(); savedState();
    } catch(error) {
      el('cards').setAttribute('aria-busy','false'); el('cards').innerHTML='<div class="empty"><h3>Dati momentaneamente non disponibili.</h3><p>Consulta il portale ufficiale MUR nella sezione Fonti.</p></div>';
      el('data-notice').textContent=error.message;el('data-notice').hidden=false;
    }
  }
  form.addEventListener('submit',e=>{e.preventDefault();render();el('results').scrollIntoView({behavior:'smooth'});});
  form.addEventListener('change',e=>{if(e.target.id==='region'){el('city').value='';cities();}render();});
  let timer; ['query','sector','city','institution'].forEach(id=>el(id).addEventListener('input',()=>{if(id==='city')cities();clearTimeout(timer);timer=setTimeout(()=>render(),180);}));
  el('reset-filters').addEventListener('click',()=>{form.reset();cities();render();});
  el('load-more').addEventListener('click',()=>{state.visible+=12;render(false);});
  document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>{setFilters(JSON.parse(b.dataset.preset));render();el('results').scrollIntoView({behavior:'smooth'});}));
  el('save-search').addEventListener('click',()=>{el('save-status').textContent=storage.set('ateneo-bandi-search',JSON.stringify(currentFilters()))?'Ricerca salvata su questo dispositivo.':'Il browser non permette di salvare: copia il link.';savedState();});
  el('restore-search').addEventListener('click',()=>{try{setFilters(JSON.parse(storage.get('ateneo-bandi-search'))||{});render();el('save-status').textContent='Ricerca ripristinata.';}catch{storage.remove('ateneo-bandi-search');savedState();}});
  el('delete-search').addEventListener('click',()=>{storage.remove('ateneo-bandi-search');savedState();el('save-status').textContent='Ricerca salvata eliminata.';});
  el('share-search').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.origin+makeQuery(currentFilters()));el('save-status').textContent='Link copiato.';}catch{el('save-status').textContent='Copia l’indirizzo dalla barra del browser: contiene già i filtri.';}});
  document.querySelector('.theme').addEventListener('click',()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=next;storage.set('theme',next);});
  init();
})();
