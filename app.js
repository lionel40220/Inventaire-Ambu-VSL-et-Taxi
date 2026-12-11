const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const STORE='inventaire-ambulance-data-v1';
let seed=null,state=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||('id-'+Date.now()+'-'+Math.random().toString(16).slice(2));
const dateFR=v=>v?new Date(v+'T00:00:00').toLocaleDateString('fr-FR'):'Non renseignée';
const nowISO=()=>new Date().toISOString();
const FAMILY=[
 {name:'Gants à usage unique',variants:['S','M','L','XL'],kind:'gloves',required:3,unit:'boîtes'},
 {name:"Sonde d'aspiration L50",variants:['Vert','Orange','Rouge','Bleu','Blanc','Noir'],kind:'sonde',required:3,unit:'unités'},
 {name:'Canule de Guedel',variants:['Size 1','Size 2','Size 3','Size 4','Size 5'],kind:'guedel',required:3,unit:'unités'}
];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,"'").replace(/\s+/g,' ').trim().toLocaleLowerCase('fr');
function familyInfo(item){
 if(item.variantOf){const f=FAMILY.find(x=>x.kind===item.variantOf);if(f)return {family:f,variant:item.variant||null,control:!item.variant}}
 const n=norm(item.name);
 let m=n.match(/^gants\s+(s|m|l|xl)$/);if(m)return {family:FAMILY[0],variant:m[1].toUpperCase(),control:false};
 if(n==='gants'||n==='gants a usage unique')return {family:FAMILY[0],variant:null,control:true};
 m=n.match(/^sonde d'aspiration(?:\s+l50)?(?:\s*[:\-])?\s*(vert(?:e)?|orange|rouge|bleu(?:e)?|blanc(?:he)?|noir(?:e)?)$/);
 if(m){const c={vert:'Vert',verte:'Vert',orange:'Orange',rouge:'Rouge',bleu:'Bleu',bleue:'Bleu',blanc:'Blanc',blanche:'Blanc',noir:'Noir',noire:'Noir'};return {family:FAMILY[1],variant:c[m[1]],control:false}}
 if(/^sonde d'aspiration(?:\s+l50)?\s*:?$/.test(n))return {family:FAMILY[1],variant:null,control:true};
 m=n.match(/^canule\s+de\s+guedel\s*:?\s*(size\s*[1-5])?$/);
 if(m){if(m[1])return {family:FAMILY[2],variant:'Size '+m[1].replace(/\D/g,''),control:false};return {family:FAMILY[2],variant:null,control:true}}
 return null;
}
const familyVariants=(f,items)=>[...new Set([...f.variants,...items.map(i=>variantName(i,f)).filter(Boolean)])];
function familyParent(item){const x=familyInfo(item);return x?.control?x.family:null}
function variantName(item,f){const x=familyInfo(item);return x&&x.family.kind===f.kind&&!x.control?x.variant:null}
function isFamilyControl(item){return !!familyParent(item)}
function activeFamilyRows(items){
 const out=[],byVehicle=new Map();
 for(const i of items){const x=familyInfo(i);if(!x)continue;const key=x.family.kind+'|'+i.vehicle.split(' - ')[0];if(!byVehicle.has(key))byVehicle.set(key,{family:x.family,variants:[],controls:[]});(x.control?byVehicle.get(key).controls:byVehicle.get(key).variants).push(i)}
 for(const g of byVehicle.values())out.push(...(g.variants.length?g.variants:g.controls));
 return out;
}
function effectiveInventoryItems(items=state.items){const familyRows=activeFamilyRows(items);const familyIds=new Set(items.filter(i=>familyInfo(i)).map(i=>i.id));return [...items.filter(i=>!familyIds.has(i.id)),...familyRows]}
function displayItemName(i){const x=familyInfo(i);return x?`${x.family.name}${x.variant?' · '+x.variant:' · Variante non renseignée'}`:i.name}
function loadSeed(){return fetch('./inventory-seed.json').then(r=>r.json())}
function save(){state.seedVersion=seed.version;localStorage.setItem(STORE,JSON.stringify(state));render()}
function dateStatus(item){
 if(item.expiry){const d=new Date(item.expiry+'T23:59:59'),now=new Date(),limit=new Date();limit.setMonth(limit.getMonth()+6);if(d<new Date(new Date().toDateString()))return 'Périmé';if(d<=limit)return 'Date courte'}
 if(item.sourceFlag==='X')return 'À remplacer (sans péremption)';
 if(item.sourceFlag==='!')return 'À contrôler (sans péremption)';
 if(item.sourceFlag==='✓')return 'Conforme (sans péremption)';
 if(item.expiry)return 'Conforme';return 'Date absente'
}
const STATUS_ORDER=['Non opérationnel','Périmé','Manquant / quantité insuffisante','Date courte','À remplacer (sans péremption)','À contrôler (sans péremption)','Date absente','Conforme','Conforme (sans péremption)'];
function entitySummary(items,family,controls=[]){
 if(!family){
  const order=STATUS_ORDER,_o=['Non opérationnel','Périmé','Manquant / quantité insuffisante','Date courte','À remplacer (sans péremption)','À contrôler (sans péremption)','Date absente','Conforme','Conforme (sans péremption)'];
  const sts=items.map(itemStatus).sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  return {qty:items.reduce((n,i)=>n+Number(i.actual||0),0),required:items.reduce((n,i)=>n+Number(i.required||0),0),expiry:items.map(i=>i.expiry).filter(Boolean).sort()[0]||null,status:sts[0]};
 }
 const qty=items.reduce((n,i)=>n+Number(i.actual||0),0),required=family?family.required:items.reduce((n,i)=>n+Number(i.required||0),0);
 const dated=[...items.filter(i=>Number(i.actual)>0),...controls].map(i=>i.expiry).filter(Boolean).sort();
 const expiry=dated[0]||null,ds=dateStatus({expiry,sourceFlag:null});
 let status;
 if(items.some(i=>i.nonOperational))status='Non opérationnel';
 else if(ds==='Périmé')status=ds;
 else if(qty<required)status='Manquant / quantité insuffisante';
 else status=ds;
 return {qty,required,expiry,status};
}
function itemStatus(i){if(i.nonOperational)return 'Non opérationnel';const ds=dateStatus(i);if(ds==='Périmé')return ds;if(i.actual<i.required)return 'Manquant / quantité insuffisante';return ds}
function badgeClass(s){if(s==='Conforme'||s==='Conforme (sans péremption)')return 'good';if(s==='Date courte'||s==='À contrôler (sans péremption)')return 'warn';if(s==='Non opérationnel'||s==='Périmé'||s==='Manquant / quantité insuffisante'||s==='À remplacer (sans péremption)'||s==='Date absente')return 'bad';return 'info'}
function ambulanceNames(){return [...new Set(state.items.map(i=>i.vehicle.split(' - ')[0]))].sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}))}
function zonesFor(vehicle){return [...new Set(state.items.filter(i=>i.vehicle.split(' - ')[0]===vehicle).map(i=>i.vehicle))].sort()}
function fillSelect(sel,values,first){sel.innerHTML=(first?`<option value="">${esc(first)}</option>`:'')+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')}
function initFilters(){
 const vf=$('#vehicleFilter'),zf=$('#zoneFilter'),oldV=vf.value,oldZ=zf.value;
 fillSelect(vf,['Tous',...ambulanceNames()]);vf.value=ambulanceNames().includes(oldV)?oldV:'Tous';updateZoneFilter(oldZ);
 fillSelect($('#itemVehicle'),state.zones);fillSelect($('#transferDestVehicle'),ambulanceNames());updateTransferZones();
}
function updateZoneFilter(old=''){let zones=state.zones.filter(z=>$('#vehicleFilter').value==='Tous'||z.startsWith($('#vehicleFilter').value+' - '));fillSelect($('#zoneFilter'),['Toutes',...zones]);$('#zoneFilter').value=zones.includes(old)?old:'Toutes'}
function updateTransferZones(){const v=$('#transferDestVehicle').value||ambulanceNames()[0];fillSelect($('#transferDestZone'),zonesFor(v));if(tSrc)refreshTransferLines()}
function metrics(){
 const all=effectiveInventoryItems(),groups=makeEntities(state.items).filter(e=>e.family),present=all.reduce((n,i)=>n+Number(i.actual||0),0),short=all.filter(i=>!familyInfo(i)&&dateStatus(i)==='Date courte').length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Date courte').length,missing=all.filter(i=>!familyInfo(i)&&i.actual<i.required).length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).qty<e.family.required).length,defects=all.filter(i=>i.nonOperational).length,expired=all.filter(i=>!familyInfo(i)&&dateStatus(i)==='Périmé').length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Périmé').length;
 $('#summary').innerHTML=`<div class="metric"><strong>${all.length.toLocaleString('fr-FR')}</strong><span>Références matériel</span></div><div class="metric"><strong>${present.toLocaleString('fr-FR')}</strong><span>Unités présentes</span></div><div class="metric"><strong>${missing.toLocaleString('fr-FR')}</strong><span>Manquants / insuffisants</span></div><div class="metric"><strong>${(short+defects+expired).toLocaleString('fr-FR')}</strong><span>Alertes à traiter</span></div>`;
}
function familyChildren(parent,items){
 const f=familyParent(parent);if(!f)return [];
 return items.filter(x=>x.id!==parent.id&&x.vehicle===parent.vehicle&&variantName(x,f));
}
const _coll=new Intl.Collator('fr');
const nameKey=n=>norm(n).replace(/[^a-z0-9]+/g,' ').trim();
function makeEntities(items){
 const info=new Map(items.map(i=>[i.id,familyInfo(i)]));
 const sorted=[...items].sort((a,b)=>_coll.compare(a.vehicle,b.vehicle)||_coll.compare(a.category,b.category)||_coll.compare(a.name,b.name));
 const groups=new Map(),order=[];
 for(const item of sorted){
  const inf=info.get(item.id);
  const key=inf?'F|'+item.vehicle+'|'+inf.family.kind:'N|'+item.vehicle+'|'+item.category+'|'+nameKey(item.name);
  let g=groups.get(key);if(!g){g={inf,first:item,rows:[]};groups.set(key,g);order.push(g)}
  g.rows.push(item);
 }
 const entities=[];
 for(const g of order){
  if(g.inf){
   const variants=g.rows.filter(x=>!info.get(x.id).control),controls=g.rows.filter(x=>info.get(x.id).control),stockRows=variants.length?variants:controls;
   if(stockRows.length)entities.push({family:g.inf.family,items:stockRows,controlItems:controls,vehicle:g.first.vehicle,category:g.first.category});
  }else entities.push({items:g.rows,vehicle:g.first.vehicle,category:g.first.category});
 }
 return entities;
}
function btns(i){return `<div class="item-actions"><button class="small-btn" data-edit="${esc(i.id)}">Modifier</button><button class="small-btn" data-transfer="${esc(i.id)}">Transférer</button></div>`}
function itemMeta(i,opts={}){return `Réel <b>${Number(i.actual)||0}</b>${i.required?' / ARS '+i.required:''}${i.expiry?' · '+dateFR(i.expiry):(i.expiryRaw?' · '+esc(i.expiryRaw):'')}${i.nonOperational?' · Non opérationnel':''}${i.location&&!opts.noLoc?' · '+esc(i.location):''}`}
function itemLine(i,label,opts={}){
 return `<div class="variant-row">${btns(i)}<div class="variant-info">${label===false?'':`<strong>${esc(label||i.name)}</strong>`}<span>${itemMeta(i,opts)}</span>${i.defect?`<span class="defect-text">Défaut : ${esc(i.defect)}</span>`:''}</div></div>`;
}
function familyRows(e){return familyVariants(e.family,e.items).map(v=>{const rows=e.items.filter(i=>variantName(i,e.family)===v);return rows.length?rows.map(i=>itemLine(i,v)).join(''):`<div class="variant-row"><div class="variant-info"><strong>${esc(v)}</strong><span>Réel 0 · aucun stock</span></div></div>`}).join('')+e.items.filter(i=>!variantName(i,e.family)).map(i=>itemLine(i,'Variante non renseignée')).join('')}
function entityCard(e){
 const s=entitySummary(e.items,e.family,e.controlItems||[]),title=e.family?.name||e.items[0].name,pill=`<span class="pill ${badgeClass(s.status)}">${esc(s.status)}</span>`;
 if(!e.family&&e.items.length===1){const i=e.items[0];
  return `<article class="item-card single">${btns(i)}<div class="entity-main"><div class="item-name">${esc(title)} ${pill}</div><div class="item-meta">${itemMeta(i)}</div>${i.defect?`<div class="item-meta defect-text">Défaut : ${esc(i.defect)}</div>`:''}</div></article>`}
 const details=e.family?familyRows(e):e.items.map((i,k)=>itemLine(i,i.location||('Ligne '+(k+1)),{noLoc:true})).join('');
 const meta=`Réel <b>${s.qty}</b>${s.required?' / ARS '+s.required:''}${s.expiry?' · '+dateFR(s.expiry):''}`;
 return `<article class="item-card"><details class="variant-details"><summary><span class="item-name">${esc(title)} ${pill}</span><span class="item-meta">${meta} · ${e.family?e.items.length+' variantes':e.items.length+' lignes'}</span></summary>${details}</details></article>`;
}

function aggCard(a){
 const E=a.entities,S=E.map(e=>entitySummary(e.items,e.family,e.controlItems||[]));
 const qty=S.reduce((n,x)=>n+x.qty,0),req=S.reduce((n,x)=>n+(x.required||0),0),exp=S.map(x=>x.expiry).filter(Boolean).sort()[0]||null;
 const status=S.map(x=>x.status).sort((x,y)=>STATUS_ORDER.indexOf(x)-STATUS_ORDER.indexOf(y))[0];
 const base=e=>e.vehicle.split(' - ')[0];
 const chips=E.map((e,k)=>`<span class="amb-chip${S[k].qty?'':' zero'}">${esc(base(e))} <b>${S[k].qty}</b></span>`).join('');
 const rows=E.map(e=>e.family?`<div class="amb-title">${esc(base(e))}</div>${familyRows(e)}`:(e.items.length>1?`<div class="amb-title">${esc(base(e))}</div>`+e.items.map((i,k)=>itemLine(i,i.location||('Ligne '+(k+1)),{noLoc:true})).join(''):itemLine(e.items[0],base(e)))).join('');
 return `<article class="item-card"><details class="variant-details"><summary><span class="item-name">${esc(a.title)} <span class="pill ${badgeClass(status)}">${esc(status)}</span></span><span class="item-meta">Réel <b>${qty}</b>${req?' / ARS '+req:''}${exp?' · '+dateFR(exp):''}</span><span class="amb-chips">${chips}</span></summary>${rows}</details></article>`;
}
const ZONE_NAMES={C:'Cellule (C)',SS:'Sacs de secours (SS)','SS/C':'Sacs de secours / Cellule',T:'Tiroirs (T)'};
const ZONE_ORDER=['C','SS','SS/C','T'];
const CAT_ORDER={C:['Kit','Ventilation et aspiration','Oxygène','Protection et Hygiène','Immobilisation et sécurisation','Mobilisation','Appareil','Évacuation et Élimination'],SS:['Ventilation et aspiration','Canule de guedel','Oxygène','Protection et Hygiène','Hémorragies et plaies','Immobilisation','Accouchement','Appareil']};
const openCats=new Map(),catData=new Map();
const zoneCode=v=>v.includes(' - ')?v.split(' - ').slice(1).join(' - ').trim():'';
function catRank(zc,c){const k=(CAT_ORDER[zc==='SS/C'?'SS':zc]||[]).indexOf(c);if(k>=0)return k;if(/^Tiroir \d/.test(c))return 50+parseInt(c.slice(7));return c==='Autres'?99:90}
function renderInventory(){
 const veh=$('#vehicleFilter').value||'Tous',zone=$('#zoneFilter').value||'Toutes',q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
 const filtered=state.items.filter(i=>(veh==='Tous'||i.vehicle.startsWith(veh+' - '))&&(zone==='Toutes'||i.vehicle===zone)&&(!q||(i.name+' '+i.category+' '+i.location+' '+i.vehicle).toLocaleLowerCase('fr').includes(q)));
 const cmp=(a,b)=>a.localeCompare(b,'fr',{numeric:true});
 const entities=makeEntities(filtered).sort((a,b)=>{const za=zoneCode(a.vehicle),zb=zoneCode(b.vehicle);return cmp(a.vehicle.split(' - ')[0],b.vehicle.split(' - ')[0])||ZONE_ORDER.indexOf(za)-ZONE_ORDER.indexOf(zb)||catRank(za,a.category)-catRank(zb,b.category)||cmp(a.category,b.category)||cmp(a.family?.name||a.items[0].name,b.family?.name||b.items[0].name)});
 if(veh==='Tous'&&zone==='Toutes'){
  const byZ=new Map();
  for(const e of entities){const zc=zoneCode(e.vehicle),cm=byZ.get(zc)||byZ.set(zc,new Map()).get(zc),lm=cm.get(e.category)||cm.set(e.category,new Map()).get(e.category),k=e.family?'F'+e.family.kind:nameKey(e.items[0].name);
   (lm.get(k)||lm.set(k,{title:e.family?.name||e.items[0].name,entities:[]}).get(k)).entities.push(e)}
  catData.clear();let h2='';
  for(const zc of [...byZ.keys()].sort((a,b)=>ZONE_ORDER.indexOf(a)-ZONE_ORDER.indexOf(b))){
   const cm=byZ.get(zc);let total=0;cm.forEach(l=>total+=l.size);
   h2+=`<div class="group-title zone-title"><span>${esc(ZONE_NAMES[zc]||zc)}</span><span>${total} matériel(s)</span></div>`;
   for(const c of [...cm.keys()].sort((a,b)=>catRank(zc,a)-catRank(zc,b)||cmp(a,b))){
    const list=[...cm.get(c).values()].sort((a,b)=>cmp(a.title,b.title)),key='ALL||'+zc+'||'+c,open=openCats.has(key)?openCats.get(key):(q!=='');catData.set(key,list);
    h2+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}><summary><span>${esc(c)}</span><span>${list.length}</span></summary>${open?list.map(aggCard).join(''):''}</details>`;
   }
  }
  $('#inventoryList').innerHTML=h2||'<div class="empty">Aucun matériel ne correspond à ces filtres.</div>';
  $('#inventoryList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>{openCats.set(d.dataset.key,d.open);if(d.open&&!d.querySelector('.item-card')){d.insertAdjacentHTML('beforeend',(catData.get(d.dataset.key)||[]).map(aggCard).join(''));bindItemActions(d)}}));
  bindItemActions($('#inventoryList'));return;
 }
 const zones=new Map();
 for(const e of entities){if(!zones.has(e.vehicle))zones.set(e.vehicle,new Map());const cats=zones.get(e.vehicle);if(!cats.has(e.category))cats.set(e.category,[]);cats.get(e.category).push(e)}
 catData.clear();let html='';
 for(const [zv,cats] of zones){
  const [base]=zv.split(' - '),zc=zoneCode(zv),total=[...cats.values()].reduce((n,l)=>n+l.length,0);
  html+=`<div class="group-title zone-title"><span>${esc(base)} · ${esc(ZONE_NAMES[zc]||zc)}</span><span>${total} matériel(s)</span></div>`;
  for(const [c,list] of cats){
   const key=zv+'||'+c,open=openCats.has(key)?openCats.get(key):(q!=='');catData.set(key,list);
   html+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}><summary><span>${esc(c)}</span><span>${list.length}</span></summary>${open?list.map(entityCard).join(''):''}</details>`;
  }
 }
 $('#inventoryList').innerHTML=html||'<div class="empty">Aucun matériel ne correspond à ces filtres.</div>';
 $('#inventoryList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>{openCats.set(d.dataset.key,d.open);if(d.open&&!d.querySelector('.item-card')){d.insertAdjacentHTML('beforeend',(catData.get(d.dataset.key)||[]).map(entityCard).join(''));bindItemActions(d)}}));
 bindItemActions($('#inventoryList'));
}
function alertCard(i,tag){return `<article class="alert-card"><div class="item-top"><div><div class="item-name">${esc(displayItemName(i))}</div><div class="item-meta">${esc(i.vehicle)} · ${esc(i.location||'Emplacement non renseigné')}<br>Présent : ${i.actual} / ${i.required} requis ${i.expiry?'· Péremption : '+dateFR(i.expiry):''}</div>${i.defect?`<div class="item-meta">Défaut : ${esc(i.defect)}</div>`:''}</div><button class="small-btn" data-edit="${esc(i.id)}">Ouvrir</button></div><span class="pill ${badgeClass(tag)}">${esc(tag)}</span></article>`}
function renderAlerts(){
 const source=effectiveInventoryItems(),normal=source.filter(i=>!familyInfo(i)),groups=makeEntities(state.items).filter(e=>e.family);
 const familyAlert=(e)=>{const s=entitySummary(e.items,e.family,e.controlItems||[]);return {...e.items[0],name:e.family.name,actual:s.qty,required:e.family.required,vehicle:e.vehicle,expiry:s.expiry,nonOperational:e.items.some(i=>i.nonOperational),defect:e.items.find(i=>i.defect)?.defect||''}};
 const fExpired=groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Périmé').map(e=>[familyAlert(e),'Périmé']);
 const fShort=groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Date courte').map(e=>[familyAlert(e),'Date courte']);
 const fMissing=groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).qty<e.family.required).map(e=>[familyAlert(e),'Manquant / quantité insuffisante']);
 const fNonop=groups.flatMap(e=>e.items.filter(i=>i.nonOperational).map(i=>[i,'Non opérationnel']));
 const sets=[
  ['À signaler · matériel non opérationnel',[...normal.filter(i=>i.nonOperational).map(i=>[i,'Non opérationnel']),...fNonop]],
  ['Périmés',[...normal.filter(i=>dateStatus(i)==='Périmé').map(i=>[i,'Périmé']),...fExpired]],
  ['Dates courtes · 6 mois',[...normal.filter(i=>dateStatus(i)==='Date courte').map(i=>[i,'Date courte']),...fShort]],
  ['Manquants / quantités insuffisantes',[...normal.filter(i=>i.actual<i.required).map(i=>[i,'Manquant / quantité insuffisante']),...fMissing]],
  ['À contrôler ou remplacer',normal.filter(i=>['À contrôler (sans péremption)','À remplacer (sans péremption)','Date absente'].includes(dateStatus(i))).map(i=>[i,dateStatus(i)])]
 ];
 $('#alertGroups').innerHTML=sets.map(([title,items])=>`<div class="group-title"><span>${title}</span><span>${items.length}</span></div>${items.length?items.map(([i,t])=>alertCard(i,t)).join(''):'<div class="empty">Aucun élément.</div>'}`).join('');
 bindItemActions($('#alertGroups'));
}
const seedMag=()=>(seed.magasin||[]).map(x=>({...x}));
const magPlaces=()=>{if(!Array.isArray(state.magPlaces))state.magPlaces=[...(seed.magasinPlaces||[])];state.magasin.forEach(m=>{if(m.place&&!state.magPlaces.includes(m.place))state.magPlaces.push(m.place)});return state.magPlaces};
function parseMagDates(txt){
 const ds=[];for(let t of String(txt||'').split('+')){t=t.trim();let m=t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\??$/);
  if(m){let y=+m[3];if(y<100)y+=2000;const d=new Date(y,+m[2]-1,+m[1]);if(!isNaN(d))ds.push(d);continue}
  m=t.match(/^(\d{1,2})\/(\d{2,4})$/);if(m&&+m[1]>=1&&+m[1]<=12){let y=+m[2];if(y<100)y+=2000;ds.push(new Date(y,+m[1]-1,1))}}
 if(!ds.length)return null;const d=new Date(Math.min(...ds));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
}
function magStatus(m){if(m.qty===0)return 'Rupture';if(!m.expiry)return null;const s=dateStatus({expiry:m.expiry,sourceFlag:null});return s==='Périmé'||s==='Date courte'?s:null}
function magCard(m){
 const st=magStatus(m),pill=st?`<span class="pill ${st==='Rupture'?'bad':badgeClass(st)}">${esc(st)}</span>`:'';
 const meta=[m.qty==null?null:`Qté <b>${m.qty}</b>`,m.unit!=null?'/u '+m.unit:null,m.expiryRaw?esc(m.expiryRaw):null,m.note?esc(m.note):null].filter(Boolean).join(' · ');
 return `<article class="item-card single"><div class="entity-main"><div class="item-name">${esc(m.name)} ${pill}</div><div class="item-meta">${meta||'—'}</div></div><div class="item-actions"><button class="small-btn" data-magedit="${esc(m.id)}">Modifier</button><button class="small-btn" data-magtransfer="${esc(m.id)}">Transférer</button></div></article>`;
}
function renderMagasin(){
 const q=$('#magasinSearch').value.trim().toLocaleLowerCase('fr');
 const list=state.magasin.filter(m=>!q||(m.name+' '+m.place+' '+(m.note||'')).toLocaleLowerCase('fr').includes(q));
 const by=new Map();for(const p of magPlaces())by.set(p,[]);list.forEach(m=>{if(!by.has(m.place))by.set(m.place,[]);by.get(m.place).push(m)});
 let html='';for(const [p,l] of by){if(!l.length&&q)continue;const key='MAG||'+p,open=openCats.has(key)?openCats.get(key):(q!=='');
  html+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}><summary><span>${esc(p)}</span><span>${l.length}</span></summary>${l.map(magCard).join('')}</details>`}
 $('#magasinList').innerHTML=html||'<div class="empty">Aucun matériel ne correspond à cette recherche.</div>';
 $('#magasinList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>openCats.set(d.dataset.key,d.open)));
 $('#magasinList').querySelectorAll('[data-magedit]').forEach(b=>b.onclick=()=>openMag(b.dataset.magedit));
 $('#magasinList').querySelectorAll('[data-magtransfer]').forEach(b=>b.onclick=()=>openMagTransfer(b.dataset.magtransfer));
}
function openMag(id=null){
 const m=id?state.magasin.find(x=>x.id===id):null;
 $('#magTitle').textContent=m?'Modifier le matériel du magasin':'Ajouter au magasin';$('#magId').value=m?.id||'';
 $('#magPlace').innerHTML=magPlaces().map(p=>`<option>${esc(p)}</option>`).join('');
 $('#magName').value=m?.name||'';$('#magPlace').value=m?.place||magPlaces()[0];$('#magUnit').value=m?.unit??'';$('#magQty').value=m?.qty??'';$('#magDate').value=m?.expiryRaw||'';$('#magNote').value=m?.note||'';
 $('#magDelete').style.display=m?'inline-block':'none';$('#magasinDialog').showModal();
}
$('#addMagBtn').onclick=()=>openMag();$('#magCancel').onclick=$('#magClose').onclick=()=>$('#magasinDialog').close();
$('#magSave').onclick=()=>{
 const name=$('#magName').value.trim();if(!name){toast('Indiquez une désignation.');return}
 const id=$('#magId').value,old=state.magasin.find(x=>x.id===id),num=v=>v===''?null:Math.max(0,Number(v)||0),raw=$('#magDate').value.trim();
 const m={...(old||{}),id:id||uid(),name,place:$('#magPlace').value,unit:num($('#magUnit').value),qty:num($('#magQty').value),expiryRaw:raw,expiry:parseMagDates(raw),note:$('#magNote').value.trim()};
 if(old)state.magasin[state.magasin.indexOf(old)]=m;else state.magasin.push(m);
 $('#magasinDialog').close();save();toast(old?'Matériel modifié':'Matériel ajouté');
};
$('#magDelete').onclick=()=>{const id=$('#magId').value;if(id&&confirm('Supprimer cette ligne du magasin ?')){state.magasin=state.magasin.filter(x=>x.id!==id);$('#magasinDialog').close();save();toast('Ligne supprimée')}};
function renderHistory(){
 const h=[...state.history].sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
 $('#historyList').innerHTML=h.length?h.map(x=>`<article class="history-card"><div class="item-top"><div><div class="item-name">${esc(x.name)} <span class="pill info">× ${x.quantity}</span></div><div class="item-meta">${new Date(x.timestamp).toLocaleString('fr-FR')}</div></div><button class="danger-outline small-btn" data-delete-history="${esc(x.id)}">Supprimer</button></div><div class="history-route"><span>${esc(x.fromVehicle)}<small>${x.fromLocation?' · '+esc(x.fromLocation):''}</small></span><b>→</b><span>${esc(x.toVehicle)}<small>${x.toLocation?' · '+esc(x.toLocation):''}</small></span></div><div class="item-meta">${esc(x.category||'Sans catégorie')}${x.variant?' · Variante : '+esc(x.variant):''}${x.expiry?' · Péremption '+(x.dateChanged===true?'modifiée : ':'conservée : ')+dateFR(x.expiry):''}${x.merged?' · Ajouté à une ligne existante':''}</div></article>`).join(''):'<div class="empty">Aucun transfert enregistré pour le moment.</div>';
 $$('[data-delete-history]').forEach(b=>b.onclick=()=>{if(confirm('Supprimer cette ligne de l’historique ? Le transfert déjà effectué ne sera pas annulé.')){state.history=state.history.filter(x=>x.id!==b.dataset.deleteHistory);save();toast('Entrée d’historique supprimée')}});
}
function render(){const a=document.querySelector('.panel.active')?.id||'inventory';({inventory:renderInventory,alerts:renderAlerts,magasin:renderMagasin,history:renderHistory}[a]||renderInventory)()}
function bindItemActions(root){root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEdit(b.dataset.edit));root.querySelectorAll('[data-transfer]').forEach(b=>b.onclick=()=>openTransfer(b.dataset.transfer))}
function activateTab(tab){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===tab));render()}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
const todayLocal=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const canonName=n=>/^gants d['’]inter.*chir/i.test(String(n||'').trim())?"Gants d'intervention chirurgicale":n;
function fixNames(){state.items.forEach(i=>{i.name=canonName(i.name)});(state.magasin||[]).forEach(i=>{i.name=canonName(i.name)})}
function dropZone(z){state.items=state.items.filter(i=>i.vehicle!==z);state.zones=state.zones.filter(x=>x!==z)}
function ensureCats(){
 if(!Array.isArray(state.magasin))state.magasin=seedMag();
 magPlaces();
 const out=[];const add=c=>{c=String(c||'').trim();if(c&&!out.some(x=>norm(x)===norm(c)))out.push(c)};
 CAT_ORDER.C.forEach(add);CAT_ORDER.SS.forEach(add);(state.categories||[]).forEach(add);
 state.items.forEach(i=>add(i.category));add('Autres');
 const rest=out.filter(c=>!CAT_ORDER.C.includes(c)&&!CAT_ORDER.SS.includes(c)&&c!=='Autres').sort((a,b)=>a.localeCompare(b,'fr',{numeric:true}));
 state.categories=[...out.filter(c=>CAT_ORDER.C.includes(c)||CAT_ORDER.SS.includes(c)),...rest,'Autres'];
}
function fillCategorySelect(current){
 const list=[...state.categories];if(current&&!list.includes(current))list.push(current);
 $('#itemCategory').innerHTML=list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
 $('#itemCategory').value=current||list[0];
}
function renderCats(){
 renderMagCats();
 const n=c=>state.items.filter(i=>i.category===c).length;
 $('#catList').innerHTML=state.categories.map(c=>`<div class="cat-row"><span>${esc(c)} <small>(${n(c)})</small></span>${c==='Autres'?'':`<button type="button" class="small-btn" data-delcat="${esc(c)}">Supprimer</button>`}</div>`).join('');
 $$('[data-delcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.delcat,k=n(c);
  if(!confirm(k?`Supprimer « ${c} » ? Les ${k} ligne(s) de matériel seront déplacées dans « Autres ».`:`Supprimer la catégorie « ${c} » ?`))return;
  state.items.forEach(i=>{if(i.category===c)i.category='Autres'});state.categories=state.categories.filter(x=>x!==c);save();renderCats();toast('Catégorie supprimée')});
}
let nameTouched=false;
function syncVariantUI(){
 const f=FAMILY.find(x=>x.kind===$('#itemFamily').value);
 $('#itemVariant').disabled=!f;if(!f)$('#itemVariant').value='';
 const used=f?familyVariants(f,state.items.filter(i=>familyInfo(i)?.family===f)):[];
 $('#variantList').innerHTML=used.map(v=>`<option value="${esc(v)}">`).join('');
 if(f&&!nameTouched)$('#itemName').value=f.name+($('#itemVariant').value.trim()?' '+$('#itemVariant').value.trim():'');
}
function renderMagCats(){
 const n=c=>state.magasin.filter(m=>m.place===c).length;
 $('#magCatList').innerHTML=magPlaces().map(c=>`<div class="cat-row"><span>${esc(c)} <small>(${n(c)})</small></span>${c==='Autres'?'':`<button type="button" class="small-btn" data-delmagcat="${esc(c)}">Supprimer</button>`}</div>`).join('');
 $$('[data-delmagcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.delmagcat,k=n(c);
  if(!confirm(k?`Supprimer « ${c} » ? Les ${k} ligne(s) du magasin seront déplacées dans « Autres ».`:`Supprimer la catégorie « ${c} » ?`))return;
  if(k&&!state.magPlaces.includes('Autres'))state.magPlaces.push('Autres');
  state.magasin.forEach(m=>{if(m.place===c)m.place='Autres'});state.magPlaces=state.magPlaces.filter(x=>x!==c);save();renderCats();toast('Catégorie supprimée')});
}
function openEdit(id=null){
 const i=id?state.items.find(x=>x.id===id):null;$('#dialogTitle').textContent=i?'Modifier le matériel':'Ajouter du matériel';$('#editId').value=i?.id||'';
 $('#itemName').value=i?.name||'';$('#itemVehicle').value=i?.vehicle||state.zones[0];fillCategorySelect(i?.category||'');{const x=i?familyInfo(i):null;$('#itemFamily').value=x?x.family.kind:'';$('#itemVariant').value=x?.variant||'';nameTouched=!!i;syncVariantUI()}$('#itemRequired').value=i?.required??0;$('#itemActual').value=i?.actual??0;$('#itemExpiry').value=i?.expiry||'';$('#itemLocation').value=i?.location||'';$('#itemNonOp').checked=!!i?.nonOperational;$('#itemDefect').value=i?.defect||'';$('#itemReported').value=i?.reportedAt||'';
 $('#deleteItemBtn').style.display=i?'inline-block':'none';$('#itemDialog').showModal();
}
let tSrc=null;
const earliest=(a,b)=>a&&b?(a<b?a:b):(a||b||null);
function tInfo(){const o=tSrc.obj;return tSrc.kind==='item'?{name:o.name,avail:Number(o.actual)||0,expiry:o.expiry||null,loc:o.location||'',from:o.vehicle}:{name:o.name,avail:Number(o.qty)||0,expiry:o.expiry||null,loc:o.place,from:'Magasin'}}
const tMoved=()=>$('#transferDateChanged').checked?($('#transferNewDate').value||null):tInfo().expiry;
function refreshTransferLines(){
 const zone=$('#transferDestZone').value,s=tInfo();
 const lines=state.items.filter(i=>i.vehicle===zone).sort((x,y)=>_coll.compare(x.category,y.category)||_coll.compare(x.name,y.name));
 const sv=tSrc.kind==='item'?(FAMILY.map(f=>variantName(tSrc.obj,f)).find(Boolean)||''):'';
 const match=lines.find(i=>nameKey(i.name)===nameKey(s.name)&&(!sv||(FAMILY.map(f=>variantName(i,f)).find(Boolean)||'')===sv));
 $('#transferDestLine').innerHTML='<option value="">➕ Nouvelle ligne</option>'+lines.map(i=>`<option value="${esc(i.id)}">${esc(i.name)} · ${esc(i.category)} · réel ${i.actual}</option>`).join('');
 $('#transferDestLine').value=match?match.id:'';
 const other=state.items.find(i=>nameKey(i.name)===nameKey(s.name));
 $('#transferCategory').innerHTML=state.categories.map(c=>`<option>${esc(c)}</option>`).join('');$('#transferCategory').value=other?.category||'Autres';
 updateTransferUI();
}
function updateTransferUI(){
 if(!tSrc)return;const s=tInfo(),dest=state.items.find(i=>i.id===$('#transferDestLine').value),qty=Number($('#transferQtyModal').value)||0,mv=tMoved(),merge=$('#transferMerge').value==='merge';
 $('#transferMergeRow').style.display=dest?'':'none';$('#transferLocRow').style.display=(dest&&merge)?'none':'';
 $('#transferCatRow').style.display=(!dest&&tSrc.kind==='mag')?'':'none';
 $('#transferNewDateRow').style.display=$('#transferDateChanged').checked?'':'none';
 const dv=x=>x?dateFR(x):'sans date';let t='';
 if(dest){t=`Déjà présent dans cette zone : ${dest.actual} (péremption : ${dv(dest.expiry)}). `;
  t+=merge?`Après transfert : ${dest.actual+qty}, péremption retenue : ${dv(earliest(dest.expiry,mv))} (la plus proche).`:`Une ligne séparée de ${qty} sera créée (péremption : ${dv(mv)}).`}
 else t=`Pas encore présent dans cette zone : une nouvelle ligne de ${qty} sera créée (péremption : ${dv(mv)}).`;
 $('#transferInfo').textContent=t;
}
function startTransfer(kind,obj,vehicles){
 tSrc={kind,obj};const s=tInfo();
 $('#transferMaterialLabel').textContent=`${s.name} · ${s.from} · ${s.loc||'Emplacement non renseigné'} · Disponible : ${s.avail}`;
 fillSelect($('#transferDestVehicle'),vehicles);
 $('#transferQtyModal').value=1;$('#transferQtyModal').max=s.avail;$('#transferDestLocation').value=kind==='item'?s.loc:'';
 $('#transferDateChanged').checked=false;$('#transferNewDate').value=s.expiry||'';$('#transferMerge').value='merge';
 updateTransferZones();$('#transferDialog').showModal();
}
function openTransfer(id){
 const i=state.items.find(x=>x.id===id);if(!i||Number(i.actual)<1){toast('Aucune quantité disponible à transférer.');return}
 startTransfer('item',i,ambulanceNames().filter(v=>v!==i.vehicle.split(' - ')[0]));
}
function openMagTransfer(id){
 const m=state.magasin.find(x=>x.id===id);if(!m||!(Number(m.qty)>0)){toast('Aucune quantité disponible à transférer.');return}
 startTransfer('mag',m,ambulanceNames());
}

$('#itemForm').addEventListener('submit',e=>{
 if(e.submitter?.value==='cancel')return;
 e.preventDefault();const id=$('#editId').value,old=state.items.find(x=>x.id===id);
 const item={...(old||{}),id:id||uid(),name:canonName($('#itemName').value.trim()),vehicle:$('#itemVehicle').value,category:$('#itemCategory').value||'Autres',required:Math.max(0,Number($('#itemRequired').value)||0),actual:Math.max(0,Number($('#itemActual').value)||0),expiry:$('#itemExpiry').value||null,location:$('#itemLocation').value.trim(),nonOperational:$('#itemNonOp').checked,defect:$('#itemDefect').value.trim(),reportedAt:$('#itemNonOp').checked?(old?.reportedAt||todayLocal()):'',sourceFlag:null};
 {const f=FAMILY.find(x=>x.kind===$('#itemFamily').value);if(f){item.variantOf=f.kind;item.variant=$('#itemVariant').value.trim()}else{delete item.variantOf;delete item.variant}}
 if(old)state.items[state.items.indexOf(old)]=item;else state.items.push(item);
 $('#itemDialog').close();save();initFilters();toast(old?'Matériel modifié':'Matériel ajouté');
});
$('#deleteItemBtn').onclick=()=>{const id=$('#editId').value;if(id&&confirm('Supprimer définitivement cette ligne de matériel ?')){state.items=state.items.filter(i=>i.id!==id);$('#itemDialog').close();save();initFilters();toast('Matériel supprimé')}};
$('#transferDestVehicle').onchange=updateTransferZones;
['#transferDestLine','#transferMerge','#transferDateChanged','#transferNewDate','#transferQtyModal'].forEach(q=>{$(q).addEventListener('input',updateTransferUI);$(q).addEventListener('change',updateTransferUI)});
$('#transferDestZone').onchange=refreshTransferLines;
$('#transferFormModal').onsubmit=e=>{
 e.preventDefault();if(!tSrc)return;const s=tInfo(),qty=Number($('#transferQtyModal').value),toZone=$('#transferDestZone').value;
 if(!Number.isInteger(qty)||qty<1||qty>s.avail){toast('Vérifie la quantité à transférer.');return}
 if(!toZone||(tSrc.kind==='item'&&toZone.split(' - ')[0]===tSrc.obj.vehicle.split(' - ')[0])){toast('Choisis une autre ambulance.');return}
 const dateChanged=$('#transferDateChanged').checked,mv=tMoved();
 if(dateChanged&&!mv){toast('Indique la nouvelle date de péremption.');return}
 const dest=state.items.find(i=>i.id===$('#transferDestLine').value),merge=!!dest&&$('#transferMerge').value==='merge',destLocation=$('#transferDestLocation').value.trim();
 let finalLoc=destLocation,category;
 if(merge){dest.actual=(Number(dest.actual)||0)+qty;dest.expiry=earliest(dest.expiry,mv);dest.sourceFlag=null;finalLoc=dest.location||'';category=dest.category}
 else{
  const src=tSrc.obj;category=dest?dest.category:(tSrc.kind==='item'?src.category:($('#transferCategory').value||'Autres'));
  const base=tSrc.kind==='item'?{...src,variantOf:src.variantOf,variant:src.variant}:{name:canonName(src.name)};
  state.items.push({...base,id:uid(),vehicle:toZone,category,required:0,actual:qty,expiry:mv,expiryRaw:'',sourceFlag:null,location:destLocation,nonOperational:false,defect:'',reportedAt:''});
 }
 const src=tSrc.obj,variant=tSrc.kind==='item'?(FAMILY.map(f=>variantName(src,f)).find(Boolean)||''):'';
 if(tSrc.kind==='item')src.actual-=qty;else src.qty-=qty;
 state.history.push({id:uid(),timestamp:nowISO(),name:tSrc.kind==='item'?(familyParent(src)?.name||src.name):src.name,variant,category,quantity:qty,fromVehicle:s.from,toVehicle:toZone,fromLocation:s.loc,toLocation:finalLoc,expiry:mv||null,dateChanged:dateChanged,merged:merge});
 $('#transferDialog').close();tSrc=null;save();initFilters();toast('Transfert enregistré et ajouté à l’historique');
};
$('#vehicleFilter').onchange=()=>{updateZoneFilter();renderInventory()};$('#zoneFilter').onchange=renderInventory;$('#searchInput').oninput=renderInventory;$('#magasinSearch').oninput=renderMagasin;$('#addItemBtn').onclick=()=>openEdit();
$$('.tab').forEach(b=>b.onclick=()=>activateTab(b.dataset.tab));
$('#clearHistoryBtn').onclick=()=>{if(confirm('Effacer tout l’historique des transferts ? Les transferts déjà effectués ne seront pas annulés.')){state.history=[];save();toast('Historique effacé')}};
$('#exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify({...state,backupCreatedAt:nowISO(),formatVersion:2},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sauvegarde-inventaire-ambulance-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);toast('Sauvegarde téléchargée')};
$('#importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.items)||!Array.isArray(d.history))throw new Error('format');if(confirm('Remplacer les données actuelles par cette sauvegarde ?')){state={items:d.items,zones:d.zones||seed.zones,history:d.history,categories:d.categories||null,magPlaces:Array.isArray(d.magPlaces)?d.magPlaces:null,magasin:Array.isArray(d.magasin)?d.magasin:null};dropZone('A3 - SS/C');fixNames();ensureCats();save();initFilters();toast('Sauvegarde restaurée')}}catch(err){toast('Fichier de sauvegarde invalide.')}e.target.value=''};
$('#resetBtn').onclick=()=>{if(confirm('Réinitialiser l’application avec les données du fichier Excel ? Toutes les modifications et l’historique seront perdus.')){state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]};ensureCats();save();initFilters();toast('Inventaire initial restauré')}};
$('#itemFamily').innerHTML='<option value="">Aucune</option>'+FAMILY.map(f=>`<option value="${f.kind}">${esc(f.name)}</option>`).join('');$('#itemFamily').onchange=$('#itemVariant').oninput=syncVariantUI;$('#itemName').oninput=()=>{nameTouched=true};
$('#cancelItemBtn').onclick=$('#closeItemBtn').onclick=()=>$('#itemDialog').close();
$('#settingsBtn').onclick=()=>{renderCats();$('#settingsDialog').showModal()};$('#closeSettingsBtn').onclick=()=>$('#settingsDialog').close();
$('#addMagCatBtn').onclick=()=>{const v=$('#newMagCatInput').value.trim();if(!v)return;if(magPlaces().some(c=>norm(c)===norm(v))){toast('Cette catégorie existe déjà.');return}
 state.magPlaces.push(v);$('#newMagCatInput').value='';save();renderCats();toast('Catégorie ajoutée')};
$('#addCatBtn').onclick=()=>{const v=$('#newCatInput').value.trim();if(!v)return;if(state.categories.some(c=>norm(c)===norm(v))){toast('Cette catégorie existe déjà.');return}
 state.categories.splice(state.categories.indexOf('Autres'),0,v);$('#newCatInput').value='';save();renderCats();toast('Catégorie ajoutée')};
$('#themeBtn').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('inventaire-theme',document.body.classList.contains('light')?'light':'dark')};
$('#itemDialog').addEventListener('close',()=>{if(!$('#editId').value){$('#itemForm').reset()}});
(async()=>{try{seed=await loadSeed();const raw=localStorage.getItem(STORE);if(raw&&JSON.parse(raw).seedVersion!==seed.version){localStorage.setItem(STORE+'-ancienne-liste',raw);localStorage.removeItem(STORE)}const raw2=localStorage.getItem(STORE);if(raw2){const d=JSON.parse(raw2);state={items:Array.isArray(d.items)?d.items:seed.items.map(x=>({...x})),zones:Array.isArray(d.zones)?d.zones:[...seed.zones],history:Array.isArray(d.history)?d.history:[],categories:Array.isArray(d.categories)?d.categories:null,magPlaces:Array.isArray(d.magPlaces)?d.magPlaces:null,magasin:Array.isArray(d.magasin)?d.magasin:null}}else{state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]}}dropZone('A3 - SS/C');fixNames();ensureCats();save();if(localStorage.getItem('inventaire-theme')==='light')document.body.classList.add('light');initFilters();render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(e){document.querySelector('main').innerHTML='<div class="empty">Impossible de charger les données initiales. Vérifie que le fichier inventory-seed.json est présent avec l’application.</div>';console.error(e)}})();

$('#closeTransferBtn').onclick=()=>$('#transferDialog').close();$('#cancelTransferBtn').onclick=()=>$('#transferDialog').close();
