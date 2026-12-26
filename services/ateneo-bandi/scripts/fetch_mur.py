"""National MUR index. Explicit categories, count reconciliation, Rome deadlines.
Atomic publication only after all eight national result lists reconcile. Detail
failures remain visible in coverage; they never become an empty successful digest.
"""
import argparse, hashlib, json, re, time, unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from zoneinfo import ZoneInfo
from threading import Event
from requests import RequestException
from playwright.sync_api import Error as BrowserError
from mur_source import BASE, MurSession, IncompletePage
from role_check import check_role
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parents[1]
CATEGORIES={
 'professors':('profcalls','Jobs','jv','Professore'),
 'researchers':('jobs','Jobs','jv','RTT / Ricercatore TD'),
 'contracts':('contrattidiricerca','Fellowship','jf','Contratto di ricerca'),
 'postdoc':('incarichipostdoc','Fellowship','jf','Incarico post-doc'),
 'research':('incarichidiricerca','Fellowship','jf','Incarico di ricerca'),
 'grants':('bandi','Fellowship','jf','Assegno di ricerca'),
 'phd':('doctorate','Fellowship','jf','Dottorato'),
 'technologists':('tecno','Jobs','jv','Tecnologo')}
CODE=re.compile(r'(?<![\w/-])(?:\d{2}/[A-Z]{4}-\d{2}|[A-Z]{4}-\d{2}/[A-Z]|[A-Z]+(?:-[A-Z]+)?/\d{2}|\d{2}/[A-Z]\d)(?![\w/-])')
def clean(s):return ' '.join(str(s or '').split())
def norm(s):return ''.join(c for c in unicodedata.normalize('NFD',clean(s)).casefold() if unicodedata.category(c)!='Mn')
def canonical(url):return 'https://'+urlsplit(url).netloc+urlsplit(url).path

def parse_deadline(text):
 m=re.search(r'(\d{2})/(\d{2})/(\d{4})(?:\s*-?\s*alle ore\s*(\d{1,2}):(\d{2}))?',text)
 if not m:raise ValueError('Missing deadline: '+text[:100])
 d,mo,y,h,mi=m.groups();dt=datetime(int(y),int(mo),int(d),int(h or 23),int(mi or 59),0 if h else 59,tzinfo=ZoneInfo('Europe/Rome'))
 return dt.date().isoformat(),dt.isoformat()

def role_for(kind,role_text):
 t=norm(role_text)
 if kind=='professors':
  if 'prima fascia' in t:return 'Professore ordinario'
  if 'seconda fascia' in t:return 'Professore associato'
  return 'Professore · fascia da verificare'
 if kind=='researchers':
  if '(a)' in t:return 'RTD-A'
  if '(b)' in t:return 'RTD-B'
  if 'pnrr' in t:return 'Ricercatore PNRR'
  if 'rtt' in t:return 'RTT'
 return CATEGORIES[kind][3]

def parse_list(html,kind,allow_filtered_empty=False):
 soup=BeautifulSoup(html,'html.parser');text=soup.get_text(' ',strip=True)
 count=re.search(r'\btrovat[io]\s+([\d.]+)\s+band[io]\b',text,re.I)
 if count:expected=int(count[1].replace('.',''))
 elif re.search(r'Totale bandi aperti:\s*0\b',text):expected=0
 elif allow_filtered_empty and 'Non sono presenti bandi per i criteri di ricerca selezionati' in text and soup.select_one('form select[name=idqualifica]'):expected=0
 else:raise ValueError(f'{kind}: missing result count, page title {clean(soup.title.text)[:100] if soup.title else None!r}')
 records=[]
 # The MUR paginator copies the visible page (up to 10 rows) into
 # #Searchresult. Only #hiddenresult holds the complete, unduplicated list.
 listing=soup.select_one('#hiddenresult') or soup
 for p in listing.select('.result > p'):
  a=p.select_one('a[href*="/public/"]');em=p.find('em');strong=p.find('strong')
  if not a or not em or not strong:raise ValueError(kind+': malformed result')
  url=canonical(urljoin(BASE,a['href']));raw_role=a.find('i');role=role_for(kind,raw_role.text if raw_role else '')
  if raw_role:raw_role.extract()
  deadline,instant=parse_deadline(em.get_text(' ',strip=True))
  sectors=[clean(x.text).removeprefix('Settore ') for x in p.find_all('strong')[1:]]
  records.append({'id':kind+'-'+url.rsplit('/',1)[-1],'url':url,'category':kind,'title':clean(a.text),'role':role,'institutionLabel':clean(strong.text),'institution':clean(strong.text),'deadline':deadline,'deadlineAt':instant,'sourceStatus':'closed' if 'scaduto' in em.get('class',[]) else 'open','sector':' · '.join(sectors),'codes':sorted(set(CODE.findall(' '.join(sectors)))),'published':None,'city':'','region':'','source':'MUR · Bandi'})
 if len(records)!=expected or len({r['id'] for r in records})!=expected:raise ValueError(f'{kind}: expected {expected}, parsed {len(records)}; refusing partial publication')
 entities={o['value']:clean(o.text) for o in soup.select('select[name="bb_type_code"] option') if o['value']!='%'}
 return records,entities,expected

def detail(call,html):
 soup=BeautifulSoup(html,'html.parser');fields={}
 for row in soup.select('table tr'):
  cells=row.find_all(['th','td'],recursive=False)
  if len(cells)>=2:fields.setdefault(norm(cells[0].get_text(' ',strip=True)),[]).append(clean(cells[1].get_text(' ',strip=True)))
 def first(key):return next((x for x in fields.get(norm(key),[]) if x and x!='-'),'')
 title=first('Titolo del progetto di ricerca in italiano') or first('Titolo del progetto in italiano')
 if not title:title=next((v[0] for k,v in fields.items() if k.startswith('titolo') and 'italiano' in k),'')
 if not title:raise ValueError('Missing detail title '+call['url'])
 call['title']=title
 call['city']=first('Città')
 call['gsd']=first('G.S.D.')
 ssd=first('S.S.D') or first('S.S.D.')
 call['sector']=ssd or call['sector'] or call['gsd']
 sector_fields=' '.join(sum([v for k,v in fields.items() if k.startswith(('s.s.d','g.s.d','settore concorsuale'))],[]))
 call['codes']=sorted(set(call['codes']+CODE.findall(sector_fields)))
 pub=first('Data del bando')
 if pub:call['published']=parse_deadline(pub)[0]
 due=first('Data di scadenza del bando')
 if not due:raise ValueError('Missing detail deadline')
 call['deadline'],call['deadlineAt']=parse_deadline(due)
 call['description']=first('Descrizione sintetica in italiano')[:3500]
 call['detailVerified']=True
 call['checkedAt']=datetime.now(timezone.utc).isoformat()
 return call

def enrich(call,catalog,labels):
 inst=labels.get(norm(call.get('institutionLabel',''))) or labels.get(norm(call.get('institution','')))
 if inst:call['institutionId']=inst['id'];call['institution']=inst['name']
 raw=clean(call.get('city',''));call['sourceCity']=raw
 aliases={'milan':'Milano','rome':'Roma','florence':'Firenze','naples':'Napoli','reggio calabria':'Reggio di Calabria','firenzaee':'Firenze','pieve emanuele - milano':'Pieve Emanuele','pollenzo fraz. di bra':'Bra','sesto fiorentino (fi) – italia':'Sesto Fiorentino','via menicucci 660121 ancona ancona':'Ancona'}
 raw=aliases.get(norm(raw),raw)
 cities=catalog['_cities'];found=cities.get(norm(raw)) or cities.get(norm(re.sub(r'\s*\([^)]*\)\s*$','',raw)))
 places=[found] if found else []
 if not places and re.search(r'\s*-\s*',raw):
  parts=re.split(r'\s*-\s*',raw)
  if all(norm(p) in cities for p in parts):places=[cities[norm(p)] for p in parts]
 if places:
  call['locations']=[{k:c[k] for k in ['name','code','region','province']} for c in places]
  call['city']=', '.join(c['name'] for c in places);call['region']=', '.join(dict.fromkeys(c['region'] for c in places))
  if len(places)==1:call['cityCode']=places[0]['code']
 elif not raw and inst and inst.get('city'):
  call['city']=inst['city'];call['region']=inst.get('region','');call['locationNote']='Sede dell’ateneo; verifica la sede di lavoro nel bando.'
 elif 'province of matera' in norm(raw):call['region']='Basilicata';call['locationNote']='La fonte indica la provincia di Matera, senza specificare il comune.'
 elif not call.get('region'):call['region']=''
 codes=set(call.get('codes',[]));ssd=[]
 for s in catalog['sectors']:
  if s['code'] in codes or set(s['oldCodes']) & codes:ssd.append(s)
 # When only a GSD is supplied do not invent a specific SSD in a multi-SSD group.
 call['sectorCodes']=[s['code'] for s in ssd]
 if ssd:call['sector']=' · '.join(s['code']+' — '+s['name'] for s in ssd)
 call['groupCodes']=sorted(set([s['gsd'] for s in ssd]+[c for c in codes if re.fullmatch(r'\d{2}/[A-Z]{4}-\d{2}',c)]))
 if not call['groupCodes']:
  call['groupCodes']=sorted({item['gsd'] for item in catalog['sectors'] if set(item['oldSC']) & codes})
 call['aliases']=sorted(set(sum([s['oldCodes']+s['oldSC']+[s['name']] for s in ssd],[])))
 call['sectorCode']=' · '.join(call['sectorCodes'])
 return call

def active(call,now=None):
 return call.get('sourceStatus')=='open' and bool(call.get('deadlineAt')) and datetime.fromisoformat(call['deadlineAt'])>=(now or datetime.now(timezone.utc)) and call.get('presentInLatestSource',True)

def compatible(c,previous):
 # Only reuse a detail for the same unaltered MUR listing. Never borrow a
 # description or a classification from a different role or a revised call.
 return bool(previous and previous.get('checkedAt') and previous.get('presentInLatestSource')
  and all(c[k]==previous.get(k) for k in ('url','institutionLabel','deadlineAt'))
  and c['role']==previous.get('roleSource',previous.get('role'))
  and norm(c['title'])==norm(previous.get('title'))
  and set(c['codes']).issubset(previous.get('codes',[])))

def due_for_detail(c,previous,now):
 if not compatible(c,previous) or not previous.get('detailVerified'):return True
 zone=ZoneInfo('Europe/Rome')
 today=now.astimezone(zone).date()
 last=datetime.fromisoformat(previous['checkedAt']).astimezone(zone).date()
 if last==today:return False
 # Lists are always new. Check unchanged professors and flagged roles daily.
 if c['category']=='professors' or previous.get('roleCheck') in ('review','corrected'):return True
 # Distribute the other unchanged detail checks across three calendar days.
 return (today-last).days>=3 or int(c['id'].rsplit('-',1)[-1])%3==today.toordinal()%3

def reuse_detail(c,previous,failed=False):
 if compatible(c,previous):
  for key in ('published','description','gsd','checkedAt'):
   if key in previous:c[key]=previous[key]
  c['city']=previous.get('sourceCity','')
  c['codes']=sorted(set(c['codes'])|set(previous.get('codes',[])))
  c['detailFromCache']=True
 c['detailVerified']=not failed and bool(c.get('detailFromCache'))
 return c

def main(source_dir=None,workers=4):
 with MurSession() as session:
  return build_index(session,source_dir,workers)

def build_index(session,source_dir=None,workers=4):
 if workers < 1:raise ValueError('At least one worker is required')
 started=time.monotonic()
 get=session.get
 catalog=json.loads((ROOT/'data/catalogs.json').read_text());entities={i['id']:i for i in catalog['institutions']};calls=[];coverage=[]
 source_dir=Path(source_dir) if source_dir else None
 # All list checks finish successfully before any public JSON is replaced.
 for kind,(path,form,status,role) in CATEGORIES.items():
  url=f'{BASE}/{path}.php/public/cerca{form}?azione=cerca&{status}_comp_status_id=2-3'
  rows,names,total=parse_list(get(url,source_dir/(kind+'.html') if source_dir else None),kind)
  for key,name in names.items():
   if key not in entities:entities[key]={'id':key,'name':name,'city':'','region':'','kind':'ente','aliases':[]}
   elif name not in entities[key]['aliases']:entities[key]['aliases'].append(name)
  calls.extend(rows);coverage.append({'category':kind,'expected':total,'parsed':len(rows),'url':url,'checkedAt':datetime.now(timezone.utc).isoformat(),'status':'ok'})
  print(kind,total,flush=True)
 research_roles={}
 for code,role in {'21':'RTD-A','22':'RTD-B','81':'Ricercatore PNRR','82':'RTT'}.items():
  url=f'{BASE}/jobs.php/public/cercaJobs?azione=cerca&jv_comp_status_id=2-3&idqualifica={code}'
  rows,_,total=parse_list(get(url,source_dir/('role-'+code+'.html') if source_dir else None),'researchers',allow_filtered_empty=True)
  for c in rows:
   if c['id'] in research_roles:raise ValueError('Overlapping researcher categories')
   research_roles[c['id']]=role
 if set(research_roles)!={c['id'] for c in calls if c['category']=='researchers'}:raise ValueError('Researcher subtypes do not reconcile')
 for c in calls:
  if c['id'] in research_roles:c['role']=research_roles[c['id']]
 known_names={norm(n) for i in entities.values() for n in [i['name']]+i['aliases']}
 for call in calls:
  name=call['institutionLabel']
  if norm(name) not in known_names:
   key='mur-'+hashlib.sha1(name.encode()).hexdigest()[:12];entities[key]={'id':key,'name':name,'city':'','region':'','kind':'ente','aliases':[]};known_names.add(norm(name))
 catalog['institutions']=list(entities.values()); labels={norm(n):i for i in entities.values() for n in [i['name']]+i['aliases'] if n}
 citymap={norm(n):c for c in catalog['cities'] for n in [c['name']]+c['aliases'] if n};catalog['_cities']=citymap
 old=json.loads((ROOT/'data/calls.json').read_text()) if (ROOT/'data/calls.json').exists() else {'calls':[]}
 previous={c['id']:c for c in old['calls']}
 failures=[];completed=[]
 now=datetime.now(timezone.utc)
 def cache_path(c):
  return source_dir/'details'/(c['id']+'.html') if source_dir else None
 def consume(c,html):
  try:
   if not html:raise ValueError('detail unavailable')
   return detail(c.copy(),html)
  except ValueError as e:
   reuse_detail(c,previous.get(c['id']),failed=True)
   print('DETAIL FAILED',c['id'],str(e)[:120],flush=True)
   return c
 def collect(c):
  if not c['detailVerified']:failures.append(c['id'])
  c=enrich(c,catalog,labels);c['presentInLatestSource']=True;completed.append(c)
  if len(completed)%50==0:print('Details',len(completed),'/',len(calls),flush=True)
 pending=[]
 for c in calls:
  prior=previous.get(c['id'])
  if source_dir or due_for_detail(c,prior,now):pending.append(c)
  else:collect(reuse_detail(c,prior))
 # A deferred recheck will therefore have priority over newer cached details.
 pending.sort(key=lambda c:(compatible(c,previous.get(c['id'])), c['category']!='professors',previous.get(c['id'],{}).get('checkedAt') or ''))
 print('Details to fetch',len(pending),'unchanged reused',len(completed),flush=True)
 if session.page is not None:
  # Give MUR time to finish serving the 12 national and subtype lists.
  # Keep a time reserve below the Actions job timeout for publishing data.
  next_request=started+70
  def read_one(c):
   nonlocal next_request
   path=cache_path(c)
   if path and path.exists():return path.read_bytes()
   wait=next_request-time.monotonic()
   if wait>0:time.sleep(wait)
   next_request=time.monotonic()+4.5
   html=next(session.browser_details([c['url']]))
   if html and path:
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_bytes(html)
   return html
  retry=[]
  consecutive=0
  for c in pending:
   if time.monotonic()-started>28*60:break
   html=read_one(c)
   if html:
    collect(consume(c,html))
    consecutive=0
   else:
    retry.append(c)
    consecutive+=1
    if consecutive==2:
     print('Pausing after two consecutive timeouts',flush=True)
     next_request=time.monotonic()+60
    if consecutive>=4:break
  if retry and consecutive<4:
   print('Retrying',len(retry),'individual detail pages',flush=True)
   for c in retry:
    if time.monotonic()-started>28*60:break
    collect(consume(c,read_one(c)))
  done={c['id'] for c in completed}
  for c in pending:
   if c['id'] not in done:collect(reuse_detail(c,previous.get(c['id']),failed=True))
 else:
  stop=Event()
  def worker(batch):
   results=[]
   with MurSession() as client:
    for c in batch:
     if stop.is_set():break
     try:html=client.get(c['url'],cache_path(c))
     except (RequestException,BrowserError,IncompletePage) as e:
      status=getattr(getattr(e,'response',None),'status_code',None)
      if status in (401,403,429):
       stop.set()
       raise
      html=None
     results.append(consume(c,html))
   return results
  with ThreadPoolExecutor(max_workers=workers) as ex:
   for f in as_completed([ex.submit(worker,pending[i::workers]) for i in range(workers)]):
    for c in f.result():collect(c)
 if len(completed)!=len(calls) or (calls and len(failures)==len(calls)):
  raise ValueError('Incomplete MUR detail retrieval. Keeping previous index.')
 failures.sort()
 reused=sum(bool(c.get('detailFromCache') and c['detailVerified']) for c in completed)
 urls={c['url'] for c in completed};now=datetime.now(timezone.utc)
 for c in old['calls']:
  if canonical(c['url']) in urls:continue
  # Retain history, but never treat absence from today's active list as confirmation.
  c['presentInLatestSource']=False
  path=urlsplit(c['url']).path.split('.php')[0].lstrip('/')
  kind=next((k for k,v in CATEGORIES.items() if v[0]==path),None)
  if not kind:continue
  c['category']=kind;c['id']=kind+'-'+c['url'].rsplit('/',1)[-1]
  if kind not in ['professors','researchers']:c['role']=CATEGORIES[kind][3]
  if not c.get('deadlineAt'):c['deadlineAt']=c['deadline']+'T23:59:59'+('+'+('02:00' if datetime.fromisoformat(c['deadline']).replace(tzinfo=ZoneInfo('Europe/Rome')).utcoffset().seconds==7200 else '01:00'))
  c['sourceStatus']='closed' if datetime.fromisoformat(c['deadlineAt'])<now else 'unconfirmed'
  c['codes']=sorted(set(c.get('codes',[])+CODE.findall(' '.join([c.get('sector',''),c.get('sectorCode',''),c.get('gsd','')]))))
  completed.append(enrich(c,catalog,labels));urls.add(canonical(c['url']))
 for c in completed:check_role(c)
 for status in ('corrected','review'):
  print('Role',status,sorted(c['id'] for c in completed if c.get('presentInLatestSource') and c['roleCheck']==status),flush=True)
 updated=now.isoformat()
 data={'schemaVersion':2,'updatedAt':updated,'coverage':coverage,'detailFailures':failures,'coverageNote':f'Tutte le 8 categorie nazionali MUR controllate. {len(calls)} schede nelle liste aperte. Dettagli aggiornati {len(calls)-reused-len(failures)}, riutilizzati per schede invariate {reused}, non verificati {len(failures)}. L’archivio conserva i bandi già acquisiti, non tutto lo storico MUR. Sono esclusi i bandi pubblicati solo sui siti degli enti.','calls':sorted(completed,key=lambda c:(c['deadline'],c['id']))}
 prof=[c for c in completed if c['category']=='professors' and c.get('presentInLatestSource')]
 targets=[c for c in prof if c['role']=='Professore ordinario' and active(c,now) and (set(c.get('sectorCodes',[])) & {'BIOS-08/A','BIOS-14/A'} or set(c.get('groupCodes',[])) & {'05/BIOS-08','05/BIOS-14'})]
 uncertain=[c['id'] for c in prof if not c.get('detailVerified') or not c.get('codes') or c['roleCheck']=='review']
 digest={'updatedAt':updated,'scope':'Italia; chiamate dei professori MUR; prima fascia; biologia molecolare oppure genetica','source':next(c for c in coverage if c['category']=='professors'),'status':'incomplete' if uncertain else 'verified','unclassified':uncertain,'calls':targets,'coverageNote':'Ricerca nazionale MUR senza restrizioni di ateneo. Verificare documenti, rettifiche e riserve nei bandi originali; non certifica la completezza dei siti di ateneo.'}
 del catalog['_cities']
 for name,obj in [('calls.json',data),('catalogs.json',catalog),('professor-watch.json',digest)]:
  target=ROOT/'data'/name;tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n');tmp.replace(target)
 print('Published',len(completed),'records; watch:',digest['status'],len(targets),'matches;',len(uncertain),'uncertain',flush=True)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--source-dir');p.add_argument('--workers',type=int,default=4);a=p.parse_args();main(a.source_dir,a.workers)
