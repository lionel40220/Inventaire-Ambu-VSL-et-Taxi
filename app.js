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
function effectiveInventoryItems(items=ambItems()){const familyRows=activeFamilyRows(items);const familyIds=new Set(items.filter(i=>familyInfo(i)).map(i=>i.id));return [...items.filter(i=>!familyIds.has(i.id)),...familyRows]}
function displayItemName(i){const x=familyInfo(i);return x?`${x.family.name}${x.variant?' · '+x.variant:' · Variante non renseignée'}`:i.name}
function loadSeed(){return fetch('./inventory-seed.json').then(r=>r.json())}
function save(){state.seedVersion=seed.version;localStorage.setItem(STORE,JSON.stringify(state));render()}
function dateStatus(item){
 if(item.expiry){const d=new Date(item.expiry+'T23:59:59'),now=new Date(),limit=new Date();limit.setMonth(limit.getMonth()+6);if(d<new Date(new Date().toDateString()))return 'Périmé';if(d<=limit)return 'Date courte'}
 if(item.sourceFlag==='X')return 'À remplacer';
 if(item.sourceFlag==='!')return 'À contrôler';
 if(item.sourceFlag==='✓')return 'Conforme';
 if(item.expiry)return 'Conforme';return 'Date absente'
}
const STATUS_ORDER=['Signaler','Périmé','Manquant','Date courte','À remplacer','À contrôler','Date absente','Conforme','Conforme','Facultatif'];
function entitySummary(items,family,controls=[]){
 const vsl=items.length&&isVsl(items[0]);
 if(!family){
  const order=STATUS_ORDER,_o=['Signaler','Périmé','Manquant','Date courte','À remplacer','À contrôler','Date absente','Conforme','Conforme'];
  const sts=items.map(itemStatus).sort((a,b)=>order.indexOf(a)-order.indexOf(b));
  const q=items.reduce((n,i)=>n+Number(i.actual||0),0),r=items.reduce((n,i)=>n+Number(i.required||0),0);
  return {qty:q,required:r,expiry:items.map(i=>i.expiry).filter(Boolean).sort()[0]||null,status:!vsl&&!r&&!q&&sts[0]!=='Signaler'?'Facultatif':sts[0]};
 }
 const qty=items.reduce((n,i)=>n+Number(i.actual||0),0);
 const varSum=items.reduce((n,i)=>n+Number(i.required||0),0),ctrlSum=controls.reduce((n,i)=>n+Number(i.required||0),0);
 const required=vsl?0:(family?(varSum>0?varSum:(ctrlSum>0?ctrlSum:family.required)):varSum);
 const dated=[...items.filter(i=>Number(i.actual)>0),...controls].map(i=>i.expiry).filter(Boolean).sort();
 const expiry=dated[0]||null,ds=dateStatus({expiry,sourceFlag:null});
 let status;
 if(items.some(i=>i.nonOperational))status='Signaler';
 else if(ds==='Périmé')status=ds;
 else if(qty<required)status='Manquant';
 else status=ds==='Date absente'&&!vsl?(qty===0?'Manquant':'Conforme'):ds;
 if(!vsl&&!required&&!qty&&status!=='Signaler')status='Facultatif';
 return {qty,required,expiry,status};
}
const qtyZeroNoDate=i=>i.actual!=null&&(Number(i.actual)||0)===0&&!i.expiry;
function itemStatus(i){if(i.nonOperational)return 'Signaler';if(!isVsl(i)&&!Number(i.required)&&!Number(i.actual))return 'Facultatif';const ds=dateStatus(i);if(ds==='Périmé')return ds;if(i.actual<i.required||qtyZeroNoDate(i))return 'Manquant';if(!i.expiry&&i.actual!=null)return 'Conforme';return ds}
function badgeClass(s){if(s==='Facultatif')return 'opt';if(s==='Absent')return 'bad';if(s==='Conforme'||s==='Conforme')return 'good';if(s==='Date courte'||s==='À contrôler')return 'warn';if(s==='Signaler'||s==='Périmé'||s==='Manquant'||s==='À remplacer'||s==='Date absente')return 'bad';return 'info'}
const isVsl=i=>i.fleet==='vsl';
const ambItems=()=>state.items.filter(i=>!isVsl(i)),vslItems=()=>state.items.filter(isVsl);
let invMode=(()=>{try{return localStorage.getItem('inventaire-mode')==='vsl'?'vsl':'amb'}catch(e){return 'amb'}})();
const _numSort=(a,b)=>a.localeCompare(b,'fr',{numeric:true});
function vslNames(){return [...new Set([...(state.vslInfo||[]).map(v=>v.id),...vslItems().map(i=>i.vehicle)])].sort(_numSort)}
const ZONE_LABELS=[['C','C · Cellule'],['SS','SS · Sacs de secours'],['T','T · Tiroirs']];
function fillOpts(sel,pairs){sel.innerHTML=pairs.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}
const vehCmp=(a,b)=>{const ba=String(a).split(' - ')[0],bb=String(b).split(' - ')[0],ra=/^AG/i.test(ba)?0:1,rb=/^AG/i.test(bb)?0:1;return ra-rb||ba.localeCompare(bb,'fr',{numeric:true})||String(a).localeCompare(String(b),'fr',{numeric:true})};
function ambulanceNames(){return [...new Set([...(state.ambInfo||[]).map(v=>v.id),...ambItems().map(i=>i.vehicle.split(' - ')[0])])].sort(vehCmp)}
function zonesFor(vehicle){return [...new Set(ambItems().filter(i=>i.vehicle.split(' - ')[0]===vehicle).map(i=>i.vehicle))].sort()}
function fillSelect(sel,values,first){sel.innerHTML=(first?`<option value="">${esc(first)}</option>`:'')+values.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('')}
function initFilters(){
 const vf=$('#vehicleFilter'),oldV=vf.value,names=invMode==='vsl'?vslNames():ambulanceNames();
 fillSelect(vf,['Tous',...names]);vf.value=names.includes(oldV)?oldV:'Tous';updateZoneFilter();buildVehBar();buildZoneBar();vf.parentElement.style.display='none';
 
 $('#zoneRow').style.display='none';
 $('#modeAmb').classList.toggle('active',invMode==='amb');$('#modeVsl').classList.toggle('active',invMode==='vsl');
 $('#searchInput').placeholder=invMode==='vsl'?'Nom du matériel VSL / Taxi…':'Nom du matériel…';
}
const BAD_ST=['Périmé','Manquant','Signaler'],WARN_ST=['Date courte'];
function vehHealth(kind){
 const out=new Map();
 for(const e of makeEntities(kind==='vsl'?vslItems():ambItems())){
  const st=entitySummary(e.items,e.family,e.controlItems||[]).status,v=e.vehicle.split(' - ')[0],o=out.get(v)||out.set(v,{g:0,o:0,r:0,n:0}).get(v);
  if(st==='Facultatif'){o.n++;continue}if(BAD_ST.includes(st))o.r++;else if(WARN_ST.includes(st))o.o++;else o.g++;
 }
 return out;
}
const stClass=st=>st==='Facultatif'?'n':BAD_ST.includes(st)?'r':WARN_ST.includes(st)?'o':'g';
const DOT_TXT={g:'conforme(s)',o:'date(s) courte(s)',r:'à traiter',n:'facultatif(s)'};
const dot=(c,n,t,kind,v)=>`<i class="dot ${c}${n?' blink':' off'}" title="${n} ${t}" data-dk="${c}" data-dkind="${kind||''}" data-dv="${esc(v||'')}" role="button"></i>`;
const dotsHtml=(h,v,kind)=>`<span class="dots">${dot('g',h.g,DOT_TXT.g,kind,v)}${dot('o',h.o,DOT_TXT.o,kind,v)}${dot('r',h.r,DOT_TXT.r+' (périmé, manquant ou absent)',kind,v)}${dot('n',h.n,DOT_TXT.n,kind,v)}</span>`;
function statusEntries(kind,v,cls){
 return makeEntities(kind==='vsl'?vslItems():ambItems()).filter(e=>e.vehicle.split(' - ')[0]===v).map(e=>({e,s:entitySummary(e.items,e.family,e.controlItems||[])})).filter(x=>stClass(x.s.status)===cls)
  .sort((a,b)=>_coll.compare(zoneCode(a.e.vehicle),zoneCode(b.e.vehicle))||catRank(zoneCode(a.e.vehicle),a.e.category)-catRank(zoneCode(b.e.vehicle),b.e.category)||_coll.compare(a.e.family?.name||a.e.items[0].name,b.e.family?.name||b.e.items[0].name));
}
const isHidden=k=>(state.shopping||[]).some(x=>x.key===k&&x.list==='hidden');
function hideKeys(e){const f=e.items.filter(i=>i.nonOperational);return e.family&&!f.length?[keyOfItem({id:e.items[0].id,_fam:e.family.kind})]:(e.family?f:e.items).map(keyOfItem)}
function toggleHidden(kind,v,e,s){
 const keys=hideKeys(e),show=keys.every(isHidden);
 state.shopping=(state.shopping||[]).filter(x=>!keys.includes(x.key));
 if(!show)keys.forEach(key=>state.shopping.push({id:uid(),key,list:'hidden',since:nowISO(),lastNotified:null,name:e.family?.name||e.items[0].name,vehicle:e.vehicle,src:kind,reason:s.status,qty:s.qty,expiry:s.expiry}));
 save();toast(show?'Alerte réaffichée':'Alerte masquée');
}
function openStatusList(kind,v,cls){
 const list=statusEntries(kind,v,cls),lab={g:'Conformes',o:'Dates courtes',r:'À traiter',n:'Facultatif'}[cls];
 $('#stEyebrow').textContent=(kind==='vsl'?'VSL / TAXI':'AMBULANCE')+' · '+v;$('#stTitle').innerHTML=`<i class="dot ${cls}"></i> ${lab} (${list.length})`;
 $('#stList').innerHTML=list.length?list.map(({e,s})=>{const t=e.family?.name||e.items[0].name,z=kind==='vsl'?e.category:zoneCode(e.vehicle)+' · '+e.category;
  return `<div class="st-row"><div class="st-main"><b>${esc(t)}</b><br><small>${esc(z)} · Réel ${e.items.every(i=>i.actual==null)?'—':s.qty}${s.required?' / ARS '+s.required:''}${s.expiry?' · '+dateFR(s.expiry):''}</small><br><span class="pill ${badgeClass(s.status)}">${esc(s.status)}</span></div><div class="st-btns"><button type="button" class="small-btn" data-stedit="${esc(e.items[0].id)}">Ouvrir</button><button type="button" class="small-btn danger-outline" data-stflag="${esc(e.items[0].id)}">Signaler</button><button type="button" class="small-btn" data-sthide="${list.findIndex(x=>x.e===e)}">${hideKeys(e).every(isHidden)?'Afficher':'Masquer'}</button></div></div>`}).join(''):'<div class="empty">Aucun matériel dans cette catégorie.</div>';
 $$('[data-stedit]').forEach(b=>b.onclick=()=>{$('#statusDialog').close();openEdit(b.dataset.stedit)});
 $$('[data-stflag]').forEach(b=>b.onclick=()=>{$('#statusDialog').close();openEdit(b.dataset.stflag);$('#itemNonOp').checked=true;$('#itemDefectRow').style.display='';$('#itemDefect').focus()});
 $$('[data-sthide]').forEach(b=>b.onclick=()=>{const x=list[b.dataset.sthide];toggleHidden(kind,v,x.e,x.s);openStatusList(kind,v,cls)});
 if(!$('#statusDialog').open)$('#statusDialog').showModal();
}
$('#stClose').onclick=()=>$('#statusDialog').close();
function bindDots(root){root.querySelectorAll('[data-dk]').forEach(d=>d.onclick=e=>{e.preventDefault();e.stopPropagation();if(d.dataset.dkind&&d.dataset.dv)openStatusList(d.dataset.dkind,d.dataset.dv,d.dataset.dk)})}
function buildVehBar(){
 const vf=$('#vehicleFilter'),names=invMode==='vsl'?vslNames():ambulanceNames(),sl=$('#vehBar').scrollLeft;
 $('#vehBar').innerHTML=names.map(n=>`<button type="button" class="veh-btn${vf.value===n?' active':''}${verifyInfo(invMode,n).due?' overdue':''}" data-veh="${esc(n)}"><span class="vname">${esc(n)}</span></button>`).join('')+`<button type="button" class="veh-btn add" id="vehAddBtn" aria-label="${invMode==='vsl'?'Ajouter un VSL / Taxi':'Ajouter une ambulance'}">＋</button>`;$('#vehAddBtn').onclick=()=>openVslVeh(null,invMode);
 $('#vehBar').querySelectorAll('[data-veh]').forEach(b=>b.onclick=()=>{vf.value=vf.value===b.dataset.veh?'Tous':b.dataset.veh;renderInventory()});
 $('#vehBar').scrollLeft=sl;
}
function buildZoneBar(){
 $('#zoneFilter').value='Toutes';$('#zoneBar').style.display='none';
}
function updateZoneFilter(){const z=$('#zoneFilter'),old=z.value;fillOpts(z,[['Toutes','Toutes'],...ZONE_LABELS]);z.value=ZONE_ORDER.includes(old)?old:'Toutes'}
function setMode(m){invMode=m;try{localStorage.setItem('inventaire-mode',m)}catch(e){}$('#searchInput').value='';$('#vehicleFilter').value='Tous';$('#zoneFilter').value='Toutes';initFilters();renderInventory()}
$('#modeAmb').onclick=()=>setMode('amb');$('#modeVsl').onclick=()=>setMode('vsl');
const tFleet=()=>!tSrc?'amb':(tSrc.kind==='item'?(isVsl(tSrc.obj)?'vsl':'amb'):$('#transferFleet').value);
function updateTransferZones(){
 const v=$('#transferDestVehicle').value;
 if(tFleet()==='vsl'){fillSelect($('#transferDestZone'),[v||'']);$('#transferZoneRow').style.display='none'}
 else{$('#transferZoneRow').style.display='';const b=v||ambulanceNames()[0];fillOpts($('#transferDestZone'),ZONE_LABELS.map(([c,l])=>[b+' - '+c,l]))}
 if(tSrc)refreshTransferLines();
}
function fillTransferVehicles(){
 const f=tFleet(),names=f==='vsl'?vslNames():ambulanceNames(),excl=tSrc&&tSrc.kind==='item'?tSrc.obj.vehicle.split(' - ')[0]:null;
 fillSelect($('#transferDestVehicle'),names.filter(v=>v!==excl));
 $('#transferDestVehicle').parentElement.firstChild.textContent=f==='vsl'?'VSL / Taxi d’arrivée':'Ambulance d’arrivée';
 updateTransferZones();
}
function metrics(){
 const all=effectiveInventoryItems(),groups=makeEntities(state.items).filter(e=>e.family),present=all.reduce((n,i)=>n+Number(i.actual||0),0),short=all.filter(i=>!familyInfo(i)&&dateStatus(i)==='Date courte').length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Date courte').length,missing=all.filter(i=>!familyInfo(i)&&i.actual<i.required).length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).qty<e.family.required).length,defects=all.filter(i=>i.nonOperational).length,expired=all.filter(i=>!familyInfo(i)&&dateStatus(i)==='Périmé').length+groups.filter(e=>entitySummary(e.items,e.family,e.controlItems||[]).status==='Périmé').length;
 $('#summary').innerHTML=`<div class="metric"><strong>${all.length.toLocaleString('fr-FR')}</strong><span>Références matériel</span></div><div class="metric"><strong>${present.toLocaleString('fr-FR')}</strong><span>Unités présentes</span></div><div class="metric"><strong>${missing.toLocaleString('fr-FR')}</strong><span>Manquants</span></div><div class="metric"><strong>${(short+defects+expired).toLocaleString('fr-FR')}</strong><span>Alertes à traiter</span></div>`;
}
function familyChildren(parent,items){
 const f=familyParent(parent);if(!f)return [];
 return items.filter(x=>x.id!==parent.id&&x.vehicle===parent.vehicle&&variantName(x,f));
}
const _coll=new Intl.Collator('fr');
const nameKey=n=>norm(n).replace(/[^a-z0-9]+/g,' ').trim();
function makeEntities(items){
 const info=new Map(items.map(i=>[i.id,familyInfo(i)]));
 const sorted=[...items].sort((a,b)=>vehCmp(a.vehicle,b.vehicle)||_coll.compare(a.category,b.category)||_coll.compare(a.name,b.name));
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
function itemMeta(i,opts={}){return `Réel <b>${i.actual==null?'—':(Number(i.actual)||0)}</b>${i.required?' / ARS '+i.required:''}${i.expiry?' · '+dateFR(i.expiry):(i.expiryRaw?' · '+esc(i.expiryRaw):'')}${i.nonOperational?' · Signaler':''}${i.location&&!opts.noLoc?' · '+esc(i.location):''}`}
function itemLine(i,label,opts={}){
 return `<div class="variant-row">${btns(i)}<div class="variant-info">${label===false?'':`<strong>${esc(label||i.name)}</strong>`}<span>${itemMeta(i,opts)}</span>${i.defect?`<span class="defect-text">Défaut : ${esc(i.defect)}</span>`:''}</div></div>`;
}
const famIds=e=>e.items.map(i=>i.id).join(',');
const famActions=e=>`<div class="fam-actions"><button type="button" class="small-btn" data-famedit="${famIds(e)}">Modifier</button><button type="button" class="small-btn" data-famtransfer="${famIds(e)}">Tout transférer</button></div>`;
function familyRows(e){return familyVariants(e.family,e.items).map(v=>{const rows=e.items.filter(i=>variantName(i,e.family)===v);return rows.length?rows.map(i=>itemLine(i,v)).join(''):isVsl(e.items[0])?'':`<div class="variant-row"><div class="variant-info"><strong>${esc(v)}</strong><span>Réel 0 · aucun stock</span></div></div>`}).join('')+e.items.filter(i=>!variantName(i,e.family)).map(i=>itemLine(i,'Variante non renseignée')).join('')}
const entBadge=e=>{const keys=e.family?['item:'+e.items[0].id+':'+e.family.kind]:e.items.map(i=>'item:'+i.id);for(const k of keys){const b=listBadge(k);if(b)return ' '+b}return ''};
function entityCard(e){
 const s=entitySummary(e.items,e.family,e.controlItems||[]),title=e.family?.name||e.items[0].name,hidePill=isVsl(e.items[0])&&['Date absente','Conforme','À contrôler'].includes(s.status),pill=(hidePill?'':`<span class="pill ${badgeClass(s.status)}">${esc(s.status)}</span>`)+entBadge(e);
 if(!e.family&&e.items.length===1){const i=e.items[0];
  return `<article class="item-card single${!isVsl(i)&&!s.required?' optional':''}">${btns(i)}<div class="entity-main"><div class="item-name">${esc(title)} ${pill}</div><div class="item-meta">${itemMeta(i)}</div>${i.defect?`<div class="item-meta defect-text">Défaut : ${esc(i.defect)}</div>`:''}</div></article>`}
 const details=e.family?familyRows(e):e.items.map((i,k)=>itemLine(i,i.location||('Ligne '+(k+1)),{noLoc:true})).join('');
 const meta=`Réel <b>${e.items.every(i=>i.actual==null)?'—':s.qty}</b>${s.required?' / ARS '+s.required:''}${s.expiry?' · '+dateFR(s.expiry):''}`;
 return `<article class="item-card${!isVsl(e.items[0])&&!s.required?' optional':''}"><details class="variant-details"><summary><span class="item-name">${esc(title)} ${pill}</span><span class="item-meta">${meta} · ${e.family?e.items.length+' variantes':e.items.length+' lignes'}</span></summary>${e.family?famActions(e):''}${details}</details></article>`;
}

function aggCard(a){
 const E=a.entities,S=E.map(e=>entitySummary(e.items,e.family,e.controlItems||[]));
 const qty=S.reduce((n,x)=>n+x.qty,0),req=S.reduce((n,x)=>n+(x.required||0),0),exp=S.map(x=>x.expiry).filter(Boolean).sort()[0]||null;
 const status=S.map(x=>x.status).sort((x,y)=>STATUS_ORDER.indexOf(x)-STATUS_ORDER.indexOf(y))[0];
 const base=e=>e.vehicle.split(' - ')[0];
 const chips=E.map((e,k)=>`<span class="amb-chip${S[k].qty?'':' zero'}">${esc(base(e))} <b>${S[k].qty}</b></span>`).join('');
 const rows=E.map(e=>e.family?`<div class="amb-title">${esc(base(e))}</div>${famActions(e)}${familyRows(e)}`:(e.items.length>1?`<div class="amb-title">${esc(base(e))}</div>`+e.items.map((i,k)=>itemLine(i,i.location||('Ligne '+(k+1)),{noLoc:true})).join(''):itemLine(e.items[0],base(e)))).join('');
 return `<article class="item-card${!req&&!E.some(e=>isVsl(e.items[0]))?' optional':''}"><details class="variant-details"><summary><span class="item-name">${esc(a.title)} <span class="pill ${badgeClass(status)}">${esc(status)}</span></span><span class="item-meta">Réel <b>${qty}</b>${req?' / ARS '+req:''}${exp?' · '+dateFR(exp):''}</span><span class="amb-chips">${chips}</span></summary>${rows}</details></article>`;
}
const ZONE_NAMES={C:'Cellule (C)',SS:'Sacs de secours (SS)','SS/C':'Sacs de secours / Cellule',T:'Tiroirs (T)'};
const ZONE_ORDER=['C','SS','SS/C','T'];
const CAT_ORDER={C:['Kit','Ventilation et aspiration','Oxygène','Protection et Hygiène','Immobilisation et sécurisation','Mobilisation','Appareil','Évacuation et Élimination'],SS:['Ventilation et aspiration','Canule de guedel','Oxygène','Protection et Hygiène','Hémorragies et plaies','Immobilisation','Accouchement','Appareil','Sacs pédiatrique'],T:['Tiroir 1','Tiroir 2','Tiroir 3','Tiroir 4']};
const openCats=new Map(),catData=new Map();
const zoneCode=v=>v.includes(' - ')?v.split(' - ').slice(1).join(' - ').trim():'';
function catRank(zc,c){const zo=state.zoneOrder?.[zc];if(zo){const i=zo.indexOf(c);return c==='Autres'?999:i<0?900:i}if(state.catOrder){const i=state.catOrder.indexOf(c);return c==='Autres'?999:i<0?900:i}const k=(CAT_ORDER[zc==='SS/C'?'SS':zc]||[]).indexOf(c);if(k>=0)return k;if(/^Tiroir \d/.test(c))return 50+parseInt(c.slice(7));return c==='Autres'?99:90}
let groupBy='fam';
function buildGroupBar(){
 groupBy=state.groupBy||'fam';$('#groupBar')?.remove();
 $$('[data-sort]').forEach(x=>{x.classList.toggle('active',x.dataset.sort===groupBy);x.onclick=()=>{state.groupBy=x.dataset.sort;save();buildGroupBar()}});
}
/* validation par emplacement : une famille n'est validée que lorsque tous ses emplacements le sont */
function locList(kind,v){
 const vsl=kind==='vsl',items=vsl?vslItems().filter(i=>i.vehicle===v):ambItems().filter(i=>i.vehicle.startsWith(v+' - ')),m=new Map();
 for(const e of makeEntities(items)){const z=vsl?'':zoneCode(e.vehicle),loc=[...new Set(e.items.map(i=>i.location).filter(Boolean))].join(' / ')||'Sans emplacement',key='@'+z+'|'+loc;
  (m.get(key)||m.set(key,{key,groups:new Set()}).get(key)).groups.add(vsl?e.category:z+'|'+e.category)}
 return [...m.values()];
}
const locOk=(m,l)=>!!m[l.key]||[...l.groups].every(g=>m[g]);
function toggleLoc(kind,v,key){
 const all=locList(kind,v),t=all.find(l=>l.key===key),m=chkMap(kind,v);if(!t)return;
 const k=kind+':'+v,on=!locOk(m,t),keep=all.filter(l=>l!==t&&locOk(m,l));
 const c=(state.vehChecks||(state.vehChecks={}))[k]||(state.vehChecks[k]={});
 keep.forEach(l=>c[l.key]=1);
 if(!on){delete c[t.key];t.groups.forEach(g=>delete c[g]);save();return}
 c[t.key]=1;
 const todo=[...new Set(all.flatMap(l=>[...l.groups]))].filter(g=>!c[g]&&all.filter(l=>l.groups.has(g)).every(l=>locOk(c,l)));
 if(todo.length)todo.forEach(g=>toggleCheck(kind,v,g));else save();
}
function renderByLoc(){
 const vsl=invMode==='vsl',veh=$('#vehicleFilter').value,zone=$('#zoneFilter').value||'Toutes',q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
 const items=(vsl?vslItems().filter(i=>i.vehicle===veh):ambItems().filter(i=>i.vehicle.startsWith(veh+' - ')&&(zone==='Toutes'||zoneCode(i.vehicle)===zone))).filter(i=>!q||(i.name+' '+i.category+' '+(i.location||'')).toLocaleLowerCase('fr').includes(q));
 const zones=new Map();
 for(const e of makeEntities(items)){const z=vsl?'':zoneCode(e.vehicle),loc=[...new Set(e.items.map(i=>i.location).filter(Boolean))].join(' / ')||'Sans emplacement',m=zones.get(z)||zones.set(z,new Map()).get(z);(m.get(loc)||m.set(loc,[]).get(loc)).push(e)}
 const block=(z,loc,l)=>{
  const key='LOC||'+veh+'||'+z+'||'+loc,cats=new Map(),one=loc==='Sans emplacement'||loc.includes(' / ')?'':loc;
  l.forEach(e=>(cats.get(e.category)||cats.set(e.category,[]).get(e.category)).push(e));
  const body=[...cats].map(([c,es])=>`<div class="vsl-cat"><span>${esc(c)}</span></div>${es.map(entityCard).join('')}`).join('');
  const gs=[...cats.keys()].map(c=>vsl?c:z+'|'+c),lk='@'+z+'|'+loc,ok=locOk(chkMap(invMode,veh),{key:lk,groups:new Set(gs)});
  const chk=`<button type="button" class="chk ${ok?'ok':'ko'}" data-locchk="${esc(lk)}" aria-label="${ok?'Emplacement vérifié':'Emplacement non vérifié'}">${ok?'✓':'✕'}</button>`;
  const add=addBtn(veh,z,[...cats.keys()][0]).replace('data-addcat','data-al="'+esc(one)+'" data-addcat');
  return `<details class="cat-group" data-key="${esc(key)}"${q||openCats.get(key)?' open':''}><summary><span>${esc(loc)}</span><span class="sum-right"><span>${l.length}</span>${chk}${add}</span></summary>${body}</details>`};
 const html=[...zones].sort((a,b)=>ZONE_ORDER.indexOf(a[0])-ZONE_ORDER.indexOf(b[0])).map(([z,m])=>(vsl?'':`<div class="group-title zone-title"><span>${esc(ZONE_NAMES[z]||z)}</span><span>${[...m.values()].reduce((n,x)=>n+x.length,0)} matériel(s)</span></div>`)+[...m].sort((a,b)=>{const o=state.locOrder?.[invMode+'|'+z]||[],r=x=>{const i=o.indexOf(x);return i<0?999:i};return r(a[0])-r(b[0])||_coll.compare(a[0],b[0])}).map(([loc,l])=>block(z,loc,l)).join('')).join('');
 $('#inventoryList').innerHTML=(vsl?vehInfoHtml(vslInfoOf(veh),'vsl'):ambInfoBlock(veh))+(html||'<div class="empty">Aucun matériel.</div>');
 bindAddCat($('#inventoryList'));
 $$('[data-locchk]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();toggleLoc(invMode,veh,b.dataset.locchk)});
 bindVehInfo();$('#inventoryList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>openCats.set(d.dataset.key,d.open)));
 bindItemActions($('#inventoryList'));
}
function renderInventory(){
 buildVehBar();buildGroupBar();
 if(groupBy==='loc'&&($('#vehicleFilter').value||'Tous')!=='Tous'){renderByLoc();return}
  if(invMode==='vsl'){renderVsl();return}
 const veh=$('#vehicleFilter').value||'Tous',zone=$('#zoneFilter').value||'Toutes',q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
 const filtered=ambItems().filter(i=>(veh==='Tous'||i.vehicle.startsWith(veh+' - '))&&(zone==='Toutes'||zoneCode(i.vehicle)===zone)&&(!q||(i.name+' '+i.category+' '+i.location+' '+i.vehicle).toLocaleLowerCase('fr').includes(q)));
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
    h2+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}>${sumHtml(c,list.length,'',zc)}${open?list.map(aggCard).join(''):''}</details>`;
   }
  }
  $('#inventoryList').innerHTML=ambInfoBlock(veh)+(h2||EMPTY_ADD);bindVehInfo();bindAddCat($('#inventoryList'));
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
   html+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}>${sumHtml(c,list.length,zv.split(' - ')[0],zoneCode(zv))}${open?list.map(entityCard).join(''):''}</details>`;
  }
 }
 $('#inventoryList').innerHTML=ambInfoBlock(veh)+(html||EMPTY_ADD);bindVehInfo();bindAddCat($('#inventoryList'));
 $('#inventoryList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>{openCats.set(d.dataset.key,d.open);if(d.open&&!d.querySelector('.item-card')){d.insertAdjacentHTML('beforeend',(catData.get(d.dataset.key)||[]).map(entityCard).join(''));bindItemActions(d)}}));
 bindItemActions($('#inventoryList'));
}
const alertIndex=new Map();
const LIST_LABEL={urgent:'Achat urgent',later:'En attente',hidden:'Alerte masquée'};
const LIST_ICON={urgent:'🛒',later:'⏳',hidden:'🔕'};
const keyOfItem=i=>'item:'+i.id+(i._fam?':'+i._fam:'');
const shopOf=key=>(state.shopping||[]).find(x=>x.key===key);
const listBadge=key=>{const e=shopOf(key);return e?`<span class="pill info list-badge">${LIST_ICON[e.list]} ${LIST_LABEL[e.list]}</span>`:''};
const listBtn=key=>`<button class="small-btn" data-lk="${esc(key)}">Liste</button>`;
function alertCard(i,tag){const key=keyOfItem(i);alertIndex.set(key,{key,name:displayItemName(i),vehicle:i.vehicle,src:isVsl(i)?'vsl':'amb',reason:tag,qty:Number(i.actual)||0,expiry:i.expiry||null,itemId:i.id});return `<article class="alert-card"><div class="item-top"><div><div class="item-name">${esc(displayItemName(i))}</div><div class="item-meta">${isVsl(i)?'VSL / Taxi':'Ambulance'} · ${esc(i.vehicle)} · ${esc(i.location||'Emplacement non renseigné')}<br>Présent : ${Number(i.actual)||0}${i.required?' / '+i.required+' requis':''} ${i.expiry?'· Péremption : '+dateFR(i.expiry):''}</div>${i.defect?`<div class="item-meta">Défaut : ${esc(i.defect)}</div>`:''}</div><div class="alert-btns"><button class="small-btn" data-edit="${esc(i.id)}">Ouvrir</button>${listBtn(key)}</div></div><span class="pill ${badgeClass(tag)}">${esc(tag)}</span> ${listBadge(key)}</article>`}

function vslInfoOf(id){return (state.vslInfo||[]).find(v=>v.id===id)||{id}}
const AMB_ADD='<div style="margin-top:12px"><button type="button" class="secondary" id="addAmbVehBtn">＋ Ajouter une ambulance</button></div>';
const verifyDays=()=>Math.max(1,Number(state.settings&&state.settings.verifyDays)||30);
function vehRec(kind,id){const list=kind==='vsl'?state.vslInfo:state.ambInfo;let r=list.find(v=>v.id===id);if(!r){r={id};list.push(r)}return r}
function vehGroups(kind,v){const its=kind==='vsl'?vslItems().filter(i=>i.vehicle===v):ambItems().filter(i=>i.vehicle.split(' - ')[0]===v);return [...new Set(its.map(i=>kind==='vsl'?i.category:zoneCode(i.vehicle)+'|'+i.category))]}
const chkMap=(kind,v)=>(state.vehChecks&&state.vehChecks[kind+':'+v])||{};
const addMonths=(d,m)=>{const x=new Date(d);x.setMonth(x.getMonth()+m);return x};
const DELAYS={'7d':['7 jours',d=>new Date(d.getTime()+7*864e5)],'15d':['15 jours',d=>new Date(d.getTime()+15*864e5)],'1m':['1 mois',d=>addMonths(d,1)],'3m':['3 mois',d=>addMonths(d,3)]};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function verifyInfo(kind,v){
 const rec=kind==='vsl'?vslInfoOf(v):ambInfoOf(v),groups=vehGroups(kind,v),m=chkMap(kind,v),done=groups.filter(g=>m[g]).length,last=rec.verifiedAt||null;
 const planned=new Date((rec.dueBase||'2027-01-01')+'T12:00:00'),deadline=planned;
 return {last,done,total:groups.length,due:groups.length>0&&todayLocal()>ymd(deadline),next:deadline,delay:rec.delay||null};
}
function dueClass(kind,v){
 if(!verifyInfo(kind,v).due)return '';
 const m=chkMap(kind,v),groups=vehGroups(kind,v),zone=g=>g.split('|')[0];
 const started=kind==='amb'&&[...new Set(groups.map(zone))].some(z=>groups.filter(g=>zone(g)===z).every(g=>m[g]));
 return started?' soon':' late';
}
function verifyHead(kind,v){const x=verifyInfo(kind,v);return x.total?`<span class="ico-item${dueClass(kind,v)}" title="Échéance de vérification" aria-label="Échéance de vérification${x.due?' dépassée':''}">📅 ${x.next.toLocaleDateString('fr-FR')}</span>`:''}
const verifyLine=(kind,v)=>{const h=vehHealth(kind).get(v)||{g:0,o:0,r:0,n:0};return `<div class="health"><span class="hs" data-dk="g" data-dkind="${kind}" data-dv="${esc(v)}"><span class="hs-top"><i class="dot g blink"></i><b>${h.g}</b></span><span class="hs-lab">${h.g>1?'conformes':'conforme'}</span></span><span class="hs" data-dk="o" data-dkind="${kind}" data-dv="${esc(v)}"><span class="hs-top"><i class="dot o blink"></i><b>${h.o}</b></span><span class="hs-lab">${h.o>1?'dates courtes':'date courte'}</span></span><span class="hs" data-dk="n" data-dkind="${kind}" data-dv="${esc(v)}"><span class="hs-top"><i class="dot n"></i><b>${h.n}</b></span><span class="hs-lab">facultatif</span></span><span class="hs" data-dk="r" data-dkind="${kind}" data-dv="${esc(v)}"><span class="hs-top"><i class="dot r blink"></i><b>${h.r}</b></span><span class="hs-lab">à traiter</span></span></div>`};
const verifyLineOld=(kind,v)=>{const x=verifyInfo(kind,v);return `<div>Vérification : ${x.last?dateFR(x.last.slice(0,10)):'jamais'} · familles vérifiées ${x.done}/${x.total} ${x.total?(x.due?'<span class="pill bad">À vérifier</span>':'<span class="pill good">À jour</span>'):''}${x.total?` <small>(échéance le ${x.next.toLocaleDateString('fr-FR')})</small>`:''}</div>`};
const chkBtn=(kind,v,g)=>{const ok=!!chkMap(kind,v)[g];return `<button type="button" class="chk ${ok?'ok':'ko'}" data-chk="1" data-ck="${kind}" data-cv="${esc(v)}" data-cg="${esc(g)}" aria-label="${ok?'Famille vérifiée':'Famille non vérifiée'}">${ok?'✓':'✕'}</button>`};
function toggleCheck(kind,v,g){
 const k=kind+':'+v;state.vehChecks[k]=state.vehChecks[k]||{};
 if(vehRec(kind,v).done&&state.vehChecks[k][g]){toast('Véhicule entièrement vérifié : annulation impossible');return}
 if(state.vehChecks[k][g])for(const l of locList(kind,v))if(l.groups.has(g))delete state.vehChecks[k][l.key];
 if(state.vehChecks[k][g])delete state.vehChecks[k][g];else state.vehChecks[k][g]=nowISO();
 const groups=vehGroups(kind,v);
 if(groups.length&&groups.every(x=>state.vehChecks[k][x])){const r=vehRec(kind,v);r.verifiedAt=nowISO();r.nagAt=null;r.delay=null;r.dueBase=ymd(new Date(Date.now()+verifyDays()*864e5));state.vehChecks[k]={};toast(`${v} entièrement vérifié : date mise à jour`)}
 save();
}
const addBtn=(veh,zone,cat)=>`<button type="button" class="add-cat" data-addcat="1" data-av="${esc(veh||'')}" data-az="${esc(zone||'')}" data-ac="${esc(cat||'')}" aria-label="Ajouter du matériel dans ${esc(cat||'')}">＋</button>`;
const sumHtml=(c,n,veh,zone)=>`<summary><span>${esc(c)}</span><span class="sum-right"><span>${n}</span>${veh?chkBtn('amb',veh,zone+'|'+c):''}${addBtn(veh,zone,c)}</span></summary>`;
function bindAddCat(root){root.querySelectorAll('[data-chk]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();toggleCheck(b.dataset.ck,b.dataset.cv,b.dataset.cg)});root.querySelectorAll('[data-addcat]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openEdit(null,{vehicle:b.dataset.av,zone:b.dataset.az,category:b.dataset.ac,location:b.dataset.al})})}
const EMPTY_ADD='<div class="empty">Aucun matériel pour ces filtres. <button type="button" class="small-btn" data-addcat="1" data-av="" data-az="" data-ac="">＋ Ajouter du matériel</button></div>';
function ambInfoBlock(veh){
 if(veh!=='Tous')return vehInfoHtml(ambInfoOf(veh),'amb');
 return '';
 const rows=ambulanceNames().map(v=>{const inf=ambInfoOf(v);return `<div class="veh-row"><div><b>${esc(v)}</b>${inf.plate?' · '+esc(inf.plate):''}<br><small>${inf.tel?'Tél : '+esc(inf.tel)+' · ':''}CT : ${inf.ct?dateFR(inf.ct):'non renseigné'}</small></div><button type="button" class="small-btn" data-vehinfo="${esc(v)}" data-kind="amb">Modifier</button></div>`}).join('');
 return `<details class="cat-group veh-infos"><summary><span>Plaques, téléphones et contrôles techniques</span><span>${ambulanceNames().length}</span></summary>${rows}</details>`;
}
function ambInfoOf(id){return (state.ambInfo||[]).find(v=>v.id===id)||{id}}
const vehInfoHtml=(inf,kind)=>`<div class="vsl-info"><div class="veh-head"><span><b>${esc(inf.id)}</b>${inf.plate?' · '+esc(inf.plate):''}</span></div><div class="veh-dates">${inf.tel?`<span class="ico-item" title="Téléphone" aria-label="Téléphone">📞 ${esc(inf.tel)}</span>`:''}<span class="ico-item${ctClass(inf.ct)}" title="Contrôle technique" aria-label="Contrôle technique">🔧 ${inf.ct?dateFR(inf.ct):'—'}</span>${verifyHead(kind,inf.id)}${inf.maj?` <span class="ico-item" title="Mise à jour">🔄 ${esc(inf.maj)}</span>`:''}</div>${verifyLine(kind,inf.id)}<div class="veh-btns"><button type="button" class="small-btn" data-vehinfo="${esc(inf.id)}" data-kind="${kind}">Modifier le véhicule</button><button type="button" class="small-btn danger-outline" data-vehdel="${esc(inf.id)}" data-kind="${kind}">Supprimer le véhicule</button><button type="button" class="small-btn" data-vdue="${esc(inf.id)}" data-kind="${kind}">Vérifier le véhicule</button></div></div>`
const ctClass=ct=>{const st=ct?dateStatus({expiry:ct,sourceFlag:null}):'';return st==='Périmé'?' late':st==='Date courte'?' soon':''};
function renderVsl(){
 const veh=$('#vehicleFilter').value||'Tous',q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
 const filtered=vslItems().filter(i=>(veh==='Tous'||i.vehicle===veh)&&(!q||(i.name+' '+i.category).toLocaleLowerCase('fr').includes(q)));
 const byV=new Map();for(const e of makeEntities(filtered)){(byV.get(e.vehicle)||byV.set(e.vehicle,[]).get(e.vehicle)).push(e)}
 const rank=c=>{const k=state.vslGroups.indexOf(c);return k<0?999:k};
 let html='';
 for(const v of vslNames()){
  if(veh!=='Tous'&&v!==veh)continue;const list=byV.get(v)||[];if(!list.length&&q)continue;
  const inf=vslInfoOf(v),key='VSL||'+v,open=openCats.has(key)?openCats.get(key):(q!==''||veh!=='Tous'),cats=new Map();
  list.sort((a,b)=>rank(a.category)-rank(b.category)||_coll.compare(a.family?.name||a.items[0].name,b.family?.name||b.items[0].name)).forEach(e=>(cats.get(e.category)||cats.set(e.category,[]).get(e.category)).push(e));
  const info='';
  html+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}><summary><span>${esc(v)}${inf.plate?' · '+esc(inf.plate):''}</span><span>${list.length}</span></summary>${info}${[...cats].map(([c,l])=>`<div class="vsl-cat"><span>${esc(c)}</span><span class="sum-right">${chkBtn('vsl',v,c)}${addBtn(v,'',c)}</span></div>${l.map(entityCard).join('')}`).join('')||`<div class="empty">Aucun matériel. ${'<button type="button" class="small-btn" data-addcat="1" data-av="'+esc(v)+'" data-az="" data-ac="">＋ Ajouter du matériel</button>'}</div>`}</details>`;
 }
 $('#inventoryList').innerHTML=(veh!=='Tous'?vehInfoHtml(vslInfoOf(veh),'vsl'):'')+(html||'<div class="empty">Aucun matériel ne correspond à ces filtres.</div>'); 
 $('#inventoryList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>openCats.set(d.dataset.key,d.open)));
 bindItemActions($('#inventoryList'));
 bindVehInfo();
 bindAddCat($('#inventoryList'));
}
function deleteVehicle(id,kind){
 const its=(kind==='vsl'?vslItems():ambItems()).filter(i=>i.vehicle.split(' - ')[0]===id);
 if(!confirm(`Supprimer ${id}${its.length?` et ses ${its.length} ligne(s) de matériel`:''} ? Pensez à exporter une sauvegarde avant.`))return;
 const ids=new Set(its.map(i=>i.id));state.items=state.items.filter(i=>!ids.has(i.id));
 if(kind==='vsl')state.vslInfo=state.vslInfo.filter(v=>v.id!==id);else{state.ambInfo=state.ambInfo.filter(v=>v.id!==id);state.zones=state.zones.filter(z=>z.split(' - ')[0]!==id)}
 $('#vehicleFilter').value='Tous';save();initFilters();renderInventory();toast('Véhicule supprimé');
}
function bindVehInfo(){bindDots($('#inventoryList'));$('#inventoryList').querySelectorAll('[data-vehinfo]').forEach(b=>b.onclick=()=>openVslVeh(b.dataset.vehinfo,b.dataset.kind));$('#inventoryList').querySelectorAll('[data-vehdel]').forEach(b=>b.onclick=()=>deleteVehicle(b.dataset.vehdel,b.dataset.kind));const ab=$('#addAmbVehBtn');if(ab)ab.onclick=()=>openVslVeh(null,'amb')}
function openVslVeh(id,kind='vsl'){
 const v=id?(kind==='vsl'?vslInfoOf(id):ambInfoOf(id)):{};$('#vslKind').value=kind;$('#vslDialog .eyebrow').textContent=kind==='vsl'?'VSL / TAXI':'AMBULANCE';$('#vslId').placeholder=kind==='vsl'?'Ex. : V6':'Ex. : A10';$('#vslTitle').textContent=id?`Modifier ${id}`:(kind==='vsl'?'Ajouter un VSL / Taxi':'Ajouter une ambulance');$('#vslOrig').value=id||'';
 $('#vslId').value=v.id||'';$('#vslId').disabled=!!id;$('#vslPlate').value=v.plate||'';$('#vslTel').value=v.tel||'';$('#vslCt').value=v.ct||'';$('#vslDialog').showModal();
}
$('#vslCancel').onclick=$('#vslClose').onclick=()=>$('#vslDialog').close();
$('#vslSave').onclick=()=>{
 const kind=$('#vslKind').value,orig=$('#vslOrig').value,id=orig||$('#vslId').value.trim();if(!id){toast('Indiquez le nom du véhicule.');return}
 if(!orig&&[...vslNames(),...ambulanceNames()].some(n=>norm(n)===norm(id))){toast('Ce véhicule existe déjà.');return}
 const list=kind==='vsl'?state.vslInfo:state.ambInfo,rec={...((kind==='vsl'?vslInfoOf(orig):ambInfoOf(orig))||{}),id,plate:$('#vslPlate').value.trim(),tel:$('#vslTel').value.trim(),ct:$('#vslCt').value||''};
 if(!orig)rec.dueBase=ymd(new Date(Date.now()+verifyDays()*864e5));const k=list.findIndex(v=>v.id===id);if(k>=0)list[k]=rec;else list.push(rec);
 $('#vslDialog').close();save();initFilters();renderInventory();toast(kind==='vsl'?'VSL / Taxi enregistré':'Ambulance enregistrée');
};

let alertSrc='amb',alertType='r';
const ALERT_CATS=[['g','Conformes'],['o','Dates courtes'],['n','Facultatif'],['r','À traiter'],['s','Signaler']];
const ALERT_SRC=[['amb','Ambulance'],['vsl','VSL / Taxi'],['mag','Magasin']];
// chaque entrée : [matériel, statut, catégorie g/o/r]
function alertEntries(src){
 if(src==='mag')return state.magasin.map(m=>{const st=m.qty===0?'Rupture':magStatus(m);return [m,st,st==='Rupture'?'r':stClass(st)]});
 const out=[],add=(i,st)=>{const c=st==='Signaler'?'s':stClass(st);if(c)out.push([i,st,c])};
 for(const e of makeEntities(src==='vsl'?vslItems():ambItems())){
  const flagged=e.items.filter(i=>i.nonOperational);
  if(!e.family)e.items.forEach(i=>add(i,itemStatus(i)));
  else if(flagged.length)flagged.forEach(i=>add(i,'Signaler'));
  else{const x=entitySummary(e.items,e.family,e.controlItems||[]);add({...e.items[0],_fam:e.family.kind,name:e.family.name,actual:x.qty,required:x.required,vehicle:e.vehicle,expiry:x.expiry},x.status)}
 }
 return out;
}
function magAlertCard(m,tag){const key='mag:'+m.id;alertIndex.set(key,{key,name:m.name,vehicle:m.place,src:'mag',reason:tag,qty:m.qty==null?null:m.qty,expiry:m.expiry||null,itemId:m.id});return `<article class="alert-card"><div class="item-top"><div><div class="item-name">${esc(m.name)}</div><div class="item-meta">Magasin · ${esc(m.place)}<br>Qté : ${m.qty==null?'—':m.qty}${m.expiryRaw?' · Péremption : '+esc(m.expiryRaw):''}</div></div><div class="alert-btns"><button class="small-btn" data-magedit="${esc(m.id)}">Ouvrir</button>${listBtn(key)}</div></div><span class="pill ${tag==='Rupture'?'bad':badgeClass(tag)}">${esc(tag)}</span> ${listBadge(key)}</article>`}
let alertView='alerts';
const SRC_LABEL={amb:'Ambulance',vsl:'VSL / Taxi',mag:'Magasin'};
function renderAlerts(){
 alertIndex.clear();
 const hidden=new Set((state.shopping||[]).filter(x=>x.list==='hidden').map(x=>x.key));
 const S={};for(const [k] of ALERT_SRC)S[k]=alertEntries(k).filter(([i])=>!hidden.has(k==='mag'?'mag:'+i.id:keyOfItem(i)));
 const chip=(attr,val,label,n,on)=>`<button type="button" class="chip${on?' active':''}" data-${attr}="${val}">${label} <b>${n}</b></button>`;
 const L=l=>(state.shopping||[]).filter(x=>x.list===l).length;
 const cat=([k,l])=>chip('atype',k,k==='s'?l:`<i class="dot ${k}"></i> ${l}`,S[alertSrc].filter(x=>x[2]===k).length,alertView==='alerts'&&alertType===k);
 const block=(title,...rows)=>`<div class="f-title">${title}</div>${rows.map(r=>`<div class="f-row">${r.join('')}</div>`).join('')}`;
 const top=block('Lieux',ALERT_SRC.map(([k,l])=>chip('asrc',k,l,S[k].filter(x=>x[2]==='r'||x[2]==='s').length,alertView==='alerts'&&alertSrc===k)))
  +block('État',ALERT_CATS.slice(0,3).map(cat),ALERT_CATS.slice(3).map(cat))
  +block('Liste',[['urgent','🛒 Urgent'],['later','⏳ En attente'],['hidden','🔕 Masquer']].map(([k,l])=>chip('aview',k,l,L(k),alertView===k)));
 $('#alertFilters').innerHTML=top;
 $('#alertFilters').querySelectorAll('[data-aview]').forEach(b=>b.onclick=()=>{alertView=b.dataset.aview;renderAlerts()});
 $('#alertFilters').querySelectorAll('[data-asrc]').forEach(b=>b.onclick=()=>{alertView='alerts';alertSrc=b.dataset.asrc;renderAlerts()});
 $('#alertFilters').querySelectorAll('[data-atype]').forEach(b=>b.onclick=()=>{alertView='alerts';alertType=b.dataset.atype;renderAlerts()});
 if(alertView!=='alerts'){
  const list=(state.shopping||[]).filter(x=>x.list===alertView).sort((a,b)=>a.since.localeCompare(b.since));
  const old=x=>(Date.now()-new Date(x.since))/864e5>=30;
  $('#alertGroups').innerHTML=`<div class="group-title"><span>${LIST_ICON[alertView]} ${alertView==='urgent'?'À acheter d’urgence':alertView==='later'?'À acheter plus tard':'Alertes masquées'}</span><span>${list.length}</span></div>`+(list.length?list.map(x=>`<article class="alert-card"><div class="item-top"><div><div class="item-name">${esc(x.name)}</div><div class="item-meta">${SRC_LABEL[x.src]} · ${esc(x.vehicle)}${x.qty==null?'':' · Qté : '+x.qty}${x.expiry?' · Péremption : '+dateFR(x.expiry):''}<br>Motif : ${esc(x.reason)} · Dans la liste depuis le ${new Date(x.since).toLocaleDateString('fr-FR')}</div></div><div class="alert-btns">${listBtn(x.key)}</div></div>${alertView==='later'&&old(x)?'<span class="pill warn">Plus d’un mois</span>':''}</article>`).join(''):'<div class="empty">Aucun matériel dans cette liste.</div>');
  $('#alertGroups').querySelectorAll('[data-lk]').forEach(b=>b.onclick=()=>openListDialog(b.dataset.lk));
  if(list.length&&alertView!=='hidden'){
   const title=alertView==='urgent'?'À acheter d’urgence':'À acheter plus tard';
   const lines=list.map(x=>`- ${x.name} (${SRC_LABEL[x.src]} · ${x.vehicle})${x.qty==null?'':' · Qté : '+x.qty} · ${x.reason}`);
   $('#alertGroups').insertAdjacentHTML('afterbegin','<div class="list-tools"><button type="button" class="secondary" id="printList">🖨️ Imprimer</button><button type="button" class="secondary" id="shareList">📤 Partager</button></div>');
   $('#printList').onclick=()=>{$('#printArea')?.remove();document.body.insertAdjacentHTML('beforeend',`<div id="printArea"><h2>${title}</h2><p>${new Date().toLocaleDateString('fr-FR')}</p>${lines.map(l=>'<p>'+esc(l.slice(2))+'</p>').join('')}</div>`);window.print()};
   $('#shareList').onclick=async()=>{const text=title+' ('+new Date().toLocaleDateString('fr-FR')+')\n\n'+lines.join('\n');
    if(navigator.share){try{await navigator.share({title,text});return}catch(e){if(e.name==='AbortError')return}}
    location.href='mailto:?subject='+encodeURIComponent(title)+'&body='+encodeURIComponent(text)};
  }
  return;
 }
 const by=new Map();
 for(const [i,st,c] of S[alertSrc]){if(c!==alertType)continue;const g=alertSrc==='mag'?i.place:i.vehicle.split(' - ')[0];(by.get(g)||by.set(g,[]).get(g)).push([i,st])}
 $('#alertGroups').innerHTML=[...by].sort((a,b)=>_coll.compare(a[0],b[0])).map(([g,list])=>`<details class="cat-group"${by.size===1?' open':''}><summary><span>${esc(g)}</span><span>${list.length}</span></summary>${list.map(([i,st])=>alertSrc==='mag'?magAlertCard(i,st):alertCard(i,st)).join('')}</details>`).join('')||'<div class="empty">Aucun élément.</div>';
 bindItemActions($('#alertGroups'));
 $('#alertGroups').querySelectorAll('[data-magedit]').forEach(b=>b.onclick=()=>openMag(b.dataset.magedit));
 $('#alertGroups').querySelectorAll('[data-lk]').forEach(b=>b.onclick=()=>openListDialog(b.dataset.lk));
}
let listKey=null,listSnap=null;
function openListDialog(key){
 const cur=shopOf(key);listKey=key;listSnap=cur||alertIndex.get(key);if(!listSnap)return;
 $('#listTitle').textContent=listSnap.name;
 $('#listInfo').textContent=`${SRC_LABEL[listSnap.src]} · ${listSnap.vehicle} · ${listSnap.reason}${cur?' — actuellement : '+LIST_LABEL[cur.list]:''}`;
 $$('.list-opt').forEach(b=>b.classList.toggle('primary',!!cur&&cur.list===b.dataset.list));
 $('#listRemove').style.display=cur?'':'none';$('#listDialog').showModal();
}
$$('.list-opt').forEach(b=>b.onclick=()=>{
 if(!listSnap)return;const l=b.dataset.list,cur=shopOf(listKey);
 if(cur){if(cur.list!==l){cur.list=l;cur.since=nowISO();cur.lastNotified=null}}
 else state.shopping.push({id:uid(),key:listKey,list:l,since:nowISO(),lastNotified:null,name:listSnap.name,vehicle:listSnap.vehicle,src:listSnap.src,reason:listSnap.reason,qty:listSnap.qty,expiry:listSnap.expiry});
 $('#listDialog').close();save();toast(l==='hidden'?'Alerte masquée : visible dans la liste « Masquées »':'Ajouté à la liste : '+LIST_LABEL[l]);
});
$('#listRemove').onclick=()=>{state.shopping=state.shopping.filter(x=>x.key!==listKey);$('#listDialog').close();save();toast('Retiré des listes')};
$('#listClose').onclick=()=>$('#listDialog').close();
/* rappel flottant : liste « En attente » depuis plus d'un mois, puis tous les 15 jours */
function floatHost(){let h=document.getElementById('floatHost');if(!h){h=document.createElement('div');h.id='floatHost';document.body.appendChild(h)}return h}
function checkVerify(){
 if(!state||!state.settings||document.getElementById('verifyBox'))return;
 const now=Date.now(),due=[];
 for(const [kind,names] of [['amb',ambulanceNames()],['vsl',vslNames()]])for(const v of names){const x=verifyInfo(kind,v);if(!x.due)continue;const rec=kind==='vsl'?vslInfoOf(v):ambInfoOf(v);if(rec.nagAt&&(now-new Date(rec.nagAt))<864e5)continue;due.push({kind,v,x})}
 if(!due.length)return;
 const box=document.createElement('div');box.id='verifyBox';box.className='reminder';
 box.innerHTML=`<div><b>✓ Vérification à faire</b><br>${esc(due.slice(0,4).map(d=>d.v+' ('+('échéance dépassée : '+d.x.next.toLocaleDateString('fr-FR'))+')').join(', '))}${due.length>4?'…':''}</div><div class="reminder-btns"><button type="button" class="small-btn" id="verView">Voir</button><button type="button" class="small-btn" id="verLater">Plus tard</button></div>`;
 floatHost().appendChild(box);
 $('#verLater').onclick=()=>{due.forEach(d=>{vehRec(d.kind,d.v).nagAt=nowISO()});box.remove();save()};
 $('#verView').onclick=()=>{const d=due[0];box.remove();setMode(d.kind);$('#vehicleFilter').value=d.v;buildVehBar();activateTab('inventory');renderInventory()};
}
function checkReminder(){
 if(!state||!Array.isArray(state.shopping)||document.getElementById('reminderBox'))return;
 const now=Date.now(),due=state.shopping.filter(x=>x.list==='later'&&(now-new Date(x.since))/864e5>=30&&(!x.lastNotified||(now-new Date(x.lastNotified))/864e5>=15));
 if(!due.length)return;
 const box=document.createElement('div');box.id='reminderBox';box.className='reminder';
 box.innerHTML=`<div><b>⏳ Achats en attente</b><br>${due.length} matériel(s) attendent depuis plus d’un mois : ${esc(due.slice(0,3).map(x=>x.name).join(', '))}${due.length>3?'…':''}</div><div class="reminder-btns"><button type="button" class="small-btn" id="remView">Voir la liste</button><button type="button" class="small-btn" id="remOk">OK</button></div>`;
floatHost().appendChild(box);
 const done=()=>{due.forEach(x=>{x.lastNotified=nowISO()});box.remove();save()};
 $('#remOk').onclick=done;$('#remView').onclick=()=>{done();alertView='later';activateTab('alerts')};
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkReminder();checkVerify()}});setInterval(()=>{checkReminder();checkVerify()},36e5);
const seedMag=()=>(seed.magasin||[]).map(x=>({...x}));
const magPlaces=()=>{if(!Array.isArray(state.magPlaces))state.magPlaces=[...(seed.magasinPlaces||[])];state.magasin.forEach(m=>{if(m.place&&!state.magPlaces.includes(m.place))state.magPlaces.push(m.place)});return state.magPlaces};
function parseMagDates(txt){
 const ds=[];for(let t of String(txt||'').split('+')){t=t.trim();let m=t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})\??$/);
  if(m){let y=+m[3];if(y<100)y+=2000;const d=new Date(y,+m[2]-1,+m[1]);if(!isNaN(d))ds.push(d);continue}
  m=t.match(/^(\d{1,2})\/(\d{2,4})$/);if(m&&+m[1]>=1&&+m[1]<=12){let y=+m[2];if(y<100)y+=2000;ds.push(new Date(y,+m[1]-1,1))}}
 if(!ds.length)return null;const d=new Date(Math.min(...ds));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
}
function magStatus(m){if(m.qty===0)return 'Rupture';if(m.expiry){const s=dateStatus({expiry:m.expiry,sourceFlag:null});if(s==='Périmé'||s==='Date courte')return s;return Number(m.qty)>0?'Conforme':null}return Number(m.qty)>0?'Conforme':null}
function magCard(m){
 const st=magStatus(m),pill=st?`<span class="pill ${st==='Rupture'?'bad':badgeClass(st)}">${esc(st)}</span>`:'';
 const meta=[m.qty==null?null:`Qté <b>${m.qty}</b>`,m.unit!=null?'/u '+m.unit:null,m.expiryRaw?esc(m.expiryRaw):null].filter(Boolean).join(' · ');
 return `<article class="item-card single"><div class="entity-main"><div class="item-name">${esc(m.name)} ${pill}</div><div class="item-meta">${meta||'—'}</div></div><div class="item-actions"><button class="small-btn" data-magedit="${esc(m.id)}">Modifier</button><button class="small-btn" data-magtransfer="${esc(m.id)}">Transférer</button></div></article>`;
}
function renderMagasin(){
 const q=$('#magasinSearch').value.trim().toLocaleLowerCase('fr');
 const list=state.magasin.filter(m=>!q||(m.name+' '+m.place).toLocaleLowerCase('fr').includes(q));
 const by=new Map();for(const p of magPlaces())by.set(p,[]);list.forEach(m=>{if(!by.has(m.place))by.set(m.place,[]);by.get(m.place).push(m)});
 let html='';for(const [p,l] of by){if(!l.length&&q)continue;const key='MAG||'+p,open=openCats.has(key)?openCats.get(key):(q!=='');
  html+=`<details class="cat-group" data-key="${esc(key)}"${open?' open':''}><summary><span>${esc(p)}</span><span class="sum-right"><span>${l.length}</span><button type="button" class="add-cat" data-addmag="${esc(p)}" aria-label="Ajouter du matériel dans ${esc(p)}">＋</button></span></summary>${l.map(magCard).join('')}</details>`}
 $('#magasinList').innerHTML=html||'<div class="empty">Aucun matériel ne correspond à cette recherche.</div>';
 $('#magasinList').querySelectorAll('details.cat-group').forEach(d=>d.addEventListener('toggle',()=>openCats.set(d.dataset.key,d.open)));
 $('#magasinList').querySelectorAll('[data-magedit]').forEach(b=>b.onclick=()=>openMag(b.dataset.magedit));
 $('#magasinList').querySelectorAll('[data-addmag]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openMag(null,{place:b.dataset.addmag})});
 $('#magasinList').querySelectorAll('[data-magtransfer]').forEach(b=>b.onclick=()=>openMagTransfer(b.dataset.magtransfer));
}
let magDateInit='';
function openMag(id=null,pre=null){
 const m=id?state.magasin.find(x=>x.id===id):null;
 $('#magTitle').textContent=m?'Modifier le matériel du magasin':'Ajouter au magasin';$('#magId').value=m?.id||'';
 $('#magPlace').innerHTML=magPlaces().map(p=>`<option>${esc(p)}</option>`).join('');
 $('#magName').value=m?.name||'';$('#magPlace').value=m?.place||magPlaces()[0];$('#magUnit').value=m?.unit??'';$('#magQty').value=m?.qty??'';magDateInit=m?.expiry||'';$('#magDate').value=magDateInit;
 $('#magDelete').style.display=m?'inline-block':'none';
 if(!m&&pre&&pre.place){$('#magPlace').value=pre.place;$('#magTitle').textContent='Ajouter · '+pre.place}
 $('#magPlaceRow').style.display=(!m&&pre&&pre.place)?'none':'';$('#magasinDialog').showModal();
}
$('#addMagBtn').onclick=()=>openMag();$('#magCancel').onclick=$('#magClose').onclick=()=>$('#magasinDialog').close();
$('#magSave').onclick=()=>{
 const name=$('#magName').value.trim();if(!name){toast('Indiquez une désignation.');return}
 const id=$('#magId').value,old=state.magasin.find(x=>x.id===id),num=v=>v===''?null:Math.max(0,Number(v)||0),dv=$('#magDate').value,same=!!old&&dv===magDateInit,raw=same?(old.expiryRaw||''):(dv?dateFR(dv):'');
 const m={...(old||{}),id:id||uid(),name,place:$('#magPlace').value,unit:num($('#magUnit').value),qty:num($('#magQty').value),expiryRaw:raw,expiry:same?(old.expiry||null):(dv||null),note:undefined};delete m.note;
 if(old){const c=[];if((old.qty==null?null:Number(old.qty))!==(m.qty==null?null:Number(m.qty)))c.push({field:'Quantité',from:old.qty==null?'—':String(old.qty),to:m.qty==null?'—':String(m.qty)});if((old.expiryRaw||'')!==(m.expiryRaw||''))c.push({field:'Date de péremption',from:old.expiryRaw||'aucune',to:m.expiryRaw||'aucune'});logChange('mag',m.name,m.place,'',c)}
 if(old)state.magasin[state.magasin.indexOf(old)]=m;else state.magasin.push(m);
 $('#magasinDialog').close();save();toast(old?'Matériel modifié':'Matériel ajouté');
};
$('#magDelete').onclick=()=>{const id=$('#magId').value;if(id&&confirm('Supprimer cette ligne du magasin ?')){state.magasin=state.magasin.filter(x=>x.id!==id);$('#magasinDialog').close();save();toast('Ligne supprimée')}};
const fmtD=x=>x?dateFR(x):'aucune';
function logChange(kind,name,where,category,changes){
 if(!changes.length)return;
 state.history.push({id:uid(),timestamp:nowISO(),type:'change',name,where,category:category||'',fleet:kind,changes});
}
function itemChanges(o,n){
 const c=[],q=v=>v==null?'—':(Number(v)||0);
 if(q(o.actual)!==q(n.actual))c.push({field:'Quantité réelle',from:String(q(o.actual)),to:String(q(n.actual))});
 if((Number(o.required)||0)!==(Number(n.required)||0))c.push({field:'Quantité ARS',from:String(Number(o.required)||0),to:String(Number(n.required)||0)});
 if((o.expiry||null)!==(n.expiry||null))c.push({field:'Date de péremption',from:fmtD(o.expiry),to:fmtD(n.expiry)});
 return c;
}
let histFilter='all',histType='all';
const FLEET_LABEL={amb:'Ambulance',vsl:'VSL / Taxi',mag:'Magasin'};
const histKinds=x=>({from:x.fleetFrom||(x.fromVehicle==='Magasin'?'mag':'amb'),to:x.fleetTo||'amb'});
function renderHistory(){
 const all=[...state.history].sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
 const isChg=x=>x.type==='change';
 const inK=(x,k)=>{if(isChg(x))return x.fleet===k;const t=histKinds(x);return t.from===k||t.to===k};
 const byType=all.filter(x=>histType==='all'||(histType==='change'?isChg(x):!isChg(x)));
 const chip=(attr,val,label,n,on)=>`<button type="button" class="chip${on?' active':''}" data-${attr}="${val}">${label} <b>${n}</b></button>`;
 $('#historyFilters').innerHTML=`<div class="chip-row"><span class="chip-label">Type</span>${chip('ht','all','Tout',all.length,histType==='all')}${chip('ht','transfer','Transferts',all.filter(x=>!isChg(x)).length,histType==='transfer')}${chip('ht','change','Modifications',all.filter(isChg).length,histType==='change')}</div><div class="chip-row"><span class="chip-label">Concerne</span>${chip('hf','all','Tous',byType.length,histFilter==='all')}${['amb','vsl','mag'].map(k=>chip('hf',k,FLEET_LABEL[k],byType.filter(x=>inK(x,k)).length,histFilter===k)).join('')}</div>`;
 $('#historyFilters').querySelectorAll('[data-hf]').forEach(b=>b.onclick=()=>{histFilter=b.dataset.hf;renderHistory()});
 $('#historyFilters').querySelectorAll('[data-ht]').forEach(b=>b.onclick=()=>{histType=b.dataset.ht;renderHistory()});
 const h=histFilter==='all'?byType:byType.filter(x=>inK(x,histFilter));
 const side=(k,v,loc)=>k==='mag'?`<span><em class="tag mag">Magasin</em><small>${loc?' · '+esc(loc):''}</small></span>`:`<span><em class="tag ${k}">${FLEET_LABEL[k]}</em> ${esc(v)}<small>${loc?' · '+esc(loc):''}</small></span>`;
 const del=x=>`<button class="danger-outline small-btn" data-delete-history="${esc(x.id)}">Supprimer</button>`;
 const card=x=>{
  if(isChg(x))return `<article class="history-card"><div class="item-top"><div><div class="item-name"><em class="tag ${x.fleet}">${FLEET_LABEL[x.fleet]||''}</em> ${esc(x.name)} <span class="pill warn">Modification</span></div><div class="item-meta">${new Date(x.timestamp).toLocaleString('fr-FR')}${x.where?' · '+esc(x.where):''}</div></div>${del(x)}</div>${x.changes.map(c=>`<div class="change-line"><span>${esc(c.field)}</span><b>${esc(c.from)}</b><i>→</i><b>${esc(c.to)}</b></div>`).join('')}</article>`;
  const t=histKinds(x);
  return `<article class="history-card"><div class="item-top"><div><div class="item-name">${esc(x.name)} <span class="pill info">× ${x.quantity}</span> <span class="pill info">Transfert</span></div><div class="item-meta">${new Date(x.timestamp).toLocaleString('fr-FR')}</div></div>${del(x)}</div><div class="history-route">${side(t.from,x.fromVehicle,x.fromLocation)}<b>→</b>${side(t.to,x.toVehicle,x.toLocation)}</div><div class="item-meta">${esc(x.category||'Sans catégorie')}${x.variant?' · Variante : '+esc(x.variant):''}${x.expiry?' · Péremption '+(x.dateChanged===true?'modifiée : ':'conservée : ')+dateFR(x.expiry):''}${x.merged?' · Ajouté à une ligne existante':''}</div></article>`};
 $('#historyList').innerHTML=h.length?h.map(card).join(''):'<div class="empty">Aucun mouvement enregistré pour le moment.</div>';
 $$('[data-delete-history]').forEach(b=>b.onclick=()=>{if(confirm('Supprimer cette ligne de l’historique ? Le mouvement déjà effectué ne sera pas annulé.')){state.history=state.history.filter(x=>x.id!==b.dataset.deleteHistory);save();toast('Entrée d’historique supprimée')}});
}
/* zones des ambulances, gérées dans les réglages */
const NOZ='Sans zone';
const zonesList=()=>state.zoneDefs||(state.zoneDefs=[{c:'C',n:'Cellule'},{c:'SS',n:'Sacs de secours'},{c:'T',n:'Tiroirs'}]);
function syncZones(){
 const all=[...zonesList()];
 state.items.forEach(i=>{const c=!isVsl(i)&&zoneCode(i.vehicle);if(c&&!all.some(z=>z.c===c))all.push({c,n:ZONE_NAMES[c]||c})});
 if(!all.some(z=>z.c===NOZ))all.push({c:NOZ,n:NOZ});else all.push(all.splice(all.findIndex(z=>z.c===NOZ),1)[0]);
 ZONE_ORDER.splice(0,ZONE_ORDER.length,...all.map(z=>z.c));
 ZONE_LABELS.splice(0,ZONE_LABELS.length,...all.map(z=>[z.c,z.c===NOZ?NOZ:z.c+' · '+z.n]));
 zonesList().forEach(z=>ZONE_NAMES[z.c]=z.n+' ('+z.c+')');
 ZONE_NAMES[NOZ]=NOZ;
}
function render(){syncZones();
 for(const k in state.vehChecks||{}){const [kind,...x]=k.split(':'),v=x.join(':'),r=vehRec(kind,v);if(r.done){state.vehChecks[k]={};r.done=false}}
 const a=document.querySelector('.panel.active')?.id||'inventory';({inventory:renderInventory,alerts:renderAlerts,magasin:renderMagasin,history:renderHistory}[a]||renderInventory)()}
function famItems(ids){const set=new Set(ids.split(','));return state.items.filter(i=>set.has(i.id))}
let feItems=[],ftItems=[];
function openFamEdit(ids){
 feItems=famItems(ids);if(!feItems.length)return;const fam=familyInfo(feItems[0]).family;
 $('#famEditTitle').textContent=fam.name+' · '+feItems[0].vehicle;
 $('#famEditRows').innerHTML=feItems.map(i=>`<div class="fam-edit-row"><span class="fe-name">${esc(variantName(i,fam)||i.name)}</span><label>ARS<input type="number" min="0" step="1" data-fid="${esc(i.id)}" value="${Number(i.required)||0}"></label><small>Réel ${i.actual==null?'—':(Number(i.actual)||0)}</small></div>`).join('');
 $('#famEditDialog').showModal();
}
$('#famEditSave').onclick=()=>{
 let n=0;$$('#famEditRows [data-fid]').forEach(inp=>{const it=state.items.find(x=>x.id===inp.dataset.fid);if(!it)return;const v=Math.max(0,Math.floor(Number(inp.value)||0));
  if(v!==(Number(it.required)||0)){const old={...it};it.required=v;logChange(isVsl(it)?'vsl':'amb',it.name,it.vehicle,it.category,itemChanges(old,it));n++}});
 $('#famEditDialog').close();save();toast(n?'Quantités ARS modifiées':'Aucun changement');
};
$('#famEditCancel').onclick=$('#famEditClose').onclick=()=>$('#famEditDialog').close();
function openFamTransfer(ids){
 ftItems=famItems(ids).filter(i=>Number(i.actual)>0);if(!ftItems.length){toast('Aucune quantité à transférer.');return}
 const first=ftItems[0],fam=familyInfo(first).family,fleet=isVsl(first)?'vsl':'amb',src=first.vehicle.split(' - ')[0];
 $('#ftTitle').textContent=fam.name+' · '+first.vehicle;
 $('#ftInfo').textContent=ftItems.map(i=>(variantName(i,fam)||i.name)+' : '+i.actual).join(' · ');
 fillSelect($('#ftVeh'),(fleet==='vsl'?vslNames():ambulanceNames()).filter(v=>v!==src));
 $('#ftVehLabel').firstChild.textContent=fleet==='vsl'?'VSL / Taxi d’arrivée':'Ambulance d’arrivée';
 $('#ftZoneRow').style.display=fleet==='vsl'?'none':'';
 fillOpts($('#ftZone'),ZONE_LABELS);$('#ftZone').value=zoneCode(first.vehicle);
 $('#famTransferDialog').showModal();
}
$('#ftGo').onclick=()=>{
 if(!ftItems.length)return;const first=ftItems[0],fam=familyInfo(first).family,fleet=isVsl(first)?'vsl':'amb',toV=$('#ftVeh').value;if(!toV){toast('Choisissez un véhicule.');return}
 const toZone=fleet==='vsl'?toV:toV+' - '+$('#ftZone').value;let moved=0;
 for(const src of ftItems){const q=Number(src.actual)||0;if(q<1)continue;const variant=variantName(src,fam)||'';
  const dest=state.items.find(i=>i.vehicle===toZone&&i.id!==src.id&&familyInfo(i)?.family===fam&&(variantName(i,fam)||'')===variant&&!familyInfo(i).control);
  if(dest){dest.actual=(Number(dest.actual)||0)+q;dest.expiry=earliest(dest.expiry,src.expiry)}
  else state.items.push({...src,id:uid(),vehicle:toZone,required:0,actual:q,location:''});
  src.actual=0;
  state.history.push({id:uid(),timestamp:nowISO(),name:fam.name,variant,category:src.category,quantity:q,fromVehicle:src.vehicle,toVehicle:toZone,fromLocation:src.location||'',toLocation:dest?(dest.location||''):'',expiry:src.expiry||null,dateChanged:false,merged:!!dest,fleetFrom:fleet,fleetTo:fleet});moved+=q}
 if(fleet==='amb'&&!state.zones.includes(toZone))state.zones.push(toZone);
 $('#famTransferDialog').close();ftItems=[];save();initFilters();toast(moved+' unité(s) transférée(s)');
};
$('#ftCancel').onclick=$('#ftClose').onclick=()=>$('#famTransferDialog').close();
function bindItemActions(root){root.querySelectorAll('[data-famedit]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openFamEdit(b.dataset.famedit)});root.querySelectorAll('[data-famtransfer]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();openFamTransfer(b.dataset.famtransfer)});root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEdit(b.dataset.edit));root.querySelectorAll('[data-transfer]').forEach(b=>b.onclick=()=>openTransfer(b.dataset.transfer))}
function activateTab(tab){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===tab));render()}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
const todayLocal=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const canonName=n=>/^gants d['’]inter.*chir/i.test(String(n||'').trim())?"Gants d'intervention chirurgicale":n;
function fixNames(){state.items.forEach(i=>{i.name=canonName(i.name)});(state.magasin||[]).forEach(i=>{i.name=canonName(i.name)})}
function dropZone(z){state.items=state.items.filter(i=>i.vehicle!==z);state.zones=state.zones.filter(x=>x!==z)}
function ensureCats(){
 if(!state.vslSeeded){if(seed.vsl){state.items.push(...seed.vsl.items.map(x=>({...x})));state.vslInfo=seed.vsl.vehicles.map(x=>({...x}));state.vslGroups=[...seed.vsl.groups]}state.vslSeeded=true}
 if(!Array.isArray(state.ambInfo))state.ambInfo=[];if(!Array.isArray(state.shopping))state.shopping=[];
 if(!state.noteV){state.items.forEach(i=>{delete i.note});(state.magasin||[]).forEach(m=>{if(m.note&&/^Tailles/.test(m.note))m.name=m.name+' — '+m.note.replace(/^Tailles\s*:\s*/,'');delete m.note});state.noteV=true}
 if(!state.verifyV3){[...(state.ambInfo||[]),...(state.vslInfo||[])].forEach(r=>{r.delay=null});state.verifyV3=true}
 if(!state.verifyV2){[['amb',ambulanceNames()],['vsl',vslNames()]].forEach(([k,ns])=>ns.forEach(n=>{const r=vehRec(k,n);r.dueBase='2027-01-01';r.delay=null;delete r.verifiedAt;delete r.nagAt}));state.vehChecks={};state.verifyV2=true}
 [['amb',ambulanceNames()],['vsl',vslNames()]].forEach(([k,ns])=>ns.forEach(n=>{const r=vehRec(k,n);if(!r.dueBase)r.dueBase='2027-01-01'}));if(!state.settings)state.settings={verifyDays:30};if(!state.vehChecks)state.vehChecks={};if(!state.verifyStart)state.verifyStart=nowISO();if(!Array.isArray(state.vslInfo))state.vslInfo=[];if(!Array.isArray(state.vslGroups))state.vslGroups=['Matériel','Autres'];
 vslItems().forEach(i=>{if(i.category&&!state.vslGroups.includes(i.category))state.vslGroups.splice(Math.max(0,state.vslGroups.indexOf('Autres')),0,i.category)});
 if(!Array.isArray(state.magasin))state.magasin=seedMag();
 magPlaces();
 if(!Array.isArray(state.categories)||!state.categories.length){
  const out=[];const add=c=>{c=String(c||'').trim();if(c&&!out.some(x=>norm(x)===norm(c)))out.push(c)};
  CAT_ORDER.C.forEach(add);CAT_ORDER.SS.forEach(add);ambItems().forEach(i=>add(i.category));
  state.categories=[...out.filter(c=>c!=='Autres'),'Autres'];
 }
 ambItems().forEach(i=>{if(i.category&&!state.categories.includes(i.category))state.categories.splice(Math.max(0,state.categories.indexOf('Autres')),0,i.category)});
 [state.categories,state.vslGroups].forEach(l=>{if(!l.includes('Autres'))l.push('Autres')});
 if(!state.catV2){[...CAT_ORDER.C,...CAT_ORDER.SS,...CAT_ORDER.T].forEach(c=>insertCat(state.categories,c));state.catV2=true}
}
const orderedCats=()=>{const d=c=>{const i=[...new Set([...CAT_ORDER.C,...CAT_ORDER.SS,...CAT_ORDER.T])].indexOf(c);return i<0?900:i};
 return allCatNames().filter(c=>c!=='Autres').sort((a,b)=>state.catOrder?catRank('',a)-catRank('',b):d(a)-d(b))};
function moveCat(c,dir,visible){
 const l=[...visible],i=l.indexOf(c),j=i+dir;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];
 if(catView==='vsl')state.vslGroups=[...l,...state.vslGroups.filter(x=>!l.includes(x))];
 else (state.zoneOrder||(state.zoneOrder={}))[catView]=l;
 save();renderCats();
}
function catsForZone(zc){
 if(zc===NOZ)return [...state.categories];
 const d=catsBase(zc),m=state.catZones||{};
 if(!CAT_ORDER[zc]&&zc!=='SS/C')return state.categories.filter(c=>c==='Autres'||m[c]?.includes(zc));
 const list=[...d.filter(c=>!m[c]||m[c].includes(zc)),...state.categories.filter(c=>!d.includes(c)&&m[c]?.includes(zc))];
 return state.catOrder||state.zoneOrder?.[zc]?list.sort((a,b)=>catRank(zc,a)-catRank(zc,b)):list;
}
const zonesOfCat=c=>ZONE_ORDER.filter(z=>z!==NOZ&&(catsForZone(z).includes(c)||ambItems().some(i=>i.category===c&&zoneCode(i.vehicle)===z)));
function catsBase(zc){
 if(!CAT_ORDER[zc]&&zc!=='SS/C')return [...state.categories];
 const base=CAT_ORDER[zc]||[],all=new Set([...CAT_ORDER.C,...CAT_ORDER.SS,...CAT_ORDER.T]);
 const list=base.filter(c=>state.categories.includes(c));
 state.categories.forEach(c=>{if(!all.has(c)&&c!=='Autres'&&!list.includes(c))list.push(c)});
 if(zc!=='T'&&state.categories.includes('Autres'))list.push('Autres');
 return list;
}
function fillCategorySelect(current,fleet='amb'){
 const list=fleet==='vsl'?[...state.vslGroups]:catsForZone($('#itemZone').value||'C');if(current&&!list.includes(current))list.push(current);
 $('#itemCategory').innerHTML=list.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
 $('#itemCategory').value=current||list[0];
}
const allCatNames=()=>{const o=[];[...state.categories,...state.vslGroups].forEach(c=>{if(c!=='Autres'&&!o.includes(c))o.push(c)});return [...o,'Autres']};
const catCount=(c,f)=>(f==='vsl'?vslItems():ambItems()).filter(i=>i.category===c).length;
function insertCat(list,c){if(!list.includes(c))list.splice(Math.max(0,list.indexOf('Autres')),0,c)}
let catView='all';
function renderCats(){
 renderMagCats();
 const zs=zonesList(),pend=state.newCats||(state.newCats=[]);
 if(catView!=='vsl'&&catView!=='mag'&&!zs.some(z=>z.c===catView))catView=zs[0].c;
 const tabs=[...zs.map(z=>[z.c,z.n]),['vsl','VSL / Taxi'],['mag','Magasin']],label=Object.fromEntries(tabs),isZone=catView!=='vsl'&&catView!=='mag';
 $('#catView').innerHTML=tabs.map(([k,l])=>`<button type="button" class="chip${catView===k?' active':''}" data-cv2="${esc(k)}">${esc(l)}</button>`).join('');
 $('#catView').querySelectorAll('[data-cv2]').forEach(x=>x.onclick=()=>{catView=x.dataset.cv2;renderCats()});
 const mag=catView==='mag';
 $('#magBox').style.display=mag?'':'none';$('#catList').style.display=mag?'none':'';

 if(mag){renderMagZone(zs);return}
 const list=isZone?orderedCats().filter(c=>state.categories.includes(c)&&zonesOfCat(c).includes(catView)).sort((x,y)=>catRank(catView,x)-catRank(catView,y)):state.vslGroups.filter(c=>c!=='Autres');
 const go=state.gearOrder?.[catView];if(go){const r=c=>{const i=go.indexOf(c);return i<0?999:i};list.sort((x,y)=>r(x)-r(y))}
 const opts=c=>{const inz=state.categories.includes(c)?zonesOfCat(c):[],v=state.vslGroups.includes(c),o=['<option value="">⇄</option>'];
  zs.filter(z=>!inz.includes(z.c)).forEach(z=>{if(isZone&&inz.includes(catView))o.push(`<option value="move:${esc(z.c)}">Vers ${esc(z.n)}</option>`);o.push(`<option value="add:${esc(z.c)}">Aussi dans ${esc(z.n)}</option>`)});
  if(isZone&&inz.length>1)o.push('<option value="out:">Retirer de cette zone</option>');
  o.push(v?'<option value="vsloff:">Retirer des VSL / Taxi</option>':'<option value="vslon:">Aussi dans VSL / Taxi</option>');return o.join('')};
 const row=(c,p)=>`<div class="cat-line"${p?'':` data-c="${esc(c)}"`}><span>${esc(c)}${p?' <small>(à définir)</small>':''}</span><select data-move="${esc(c)}" aria-label="Basculer ${esc(c)}">${opts(c)}</select><button type="button" class="small-btn" ${p?'data-pren':'data-rencat'}="${esc(c)}" aria-label="Renommer">✏️</button><button type="button" class="small-btn danger-outline" ${p?'data-pdel':'data-delcat'}="${esc(c)}" aria-label="Supprimer">🗑️</button></div>`;
 const fleetNames=isZone?[...ambulanceNames(),...vslNames()]:vslNames();
 const ambs=`<p class="muted">Véhicules ayant la zone ${esc(label[catView])} :</p><div class="chip-row">${fleetNames.map(v=>`<button type="button" class="chip${zoneAllowed(v,catView)?' active':''}" data-za="${esc(v)}">${esc(v)}</button>`).join('')}</div>${fleetNames.some(v=>zoneAllowed(v,catView))?'':'<p class="muted">Aucun véhicule concerné.</p>'}`;
 $('#catList').innerHTML=ambs+pend.map(c=>row(c,true)).join('')+(list.map(c=>row(c)).join('')||'<p class="muted">Aucune catégorie ici.</p>');
 $$('[data-za]').forEach(x=>x.onclick=()=>{const v=x.dataset.za,name=v+' - '+catView,vsl=catView==='vsl',on=zoneAllowed(v,catView);
  if(on){const nb=vsl?vslItems().filter(i=>i.vehicle===v).length:ambItems().filter(i=>i.vehicle===name).length;if(nb){alert(v+' a encore '+nb+' matériel(s) dans cette zone. Déplacez-les d’abord.');return}}
  (state.zoneOn||(state.zoneOn={}))[name]=!on;save();renderCats()});
 $$('[data-pren]').forEach(x=>x.onclick=()=>{const c=x.dataset.pren,v=(prompt('Nouveau nom :',c)||'').trim();if(!v||v===c)return;if([...allCatNames(),...pend].some(y=>norm(y)===norm(v))){toast('Cette catégorie existe déjà.');return}pend[pend.indexOf(c)]=v;save();renderCats()});
 $$('[data-pdel]').forEach(x=>x.onclick=()=>{if(!confirm('Supprimer « '+x.dataset.pdel+' » ?'))return;pend.splice(pend.indexOf(x.dataset.pdel),1);save();renderCats()});
 $$('[data-move]').forEach(x=>x.onchange=()=>{
  const c=x.dataset.move,[act,z]=x.value.split(':');if(!act)return;
  const m=state.catZones||(state.catZones={});let inz=state.categories.includes(c)?zonesOfCat(c):[];
  const here=ambItems().filter(i=>i.category===c&&zoneCode(i.vehicle)===catView);
  if(act==='vslon')insertCat(state.vslGroups,c);
  else if(act==='vsloff'){const it=vslItems().filter(i=>i.category===c);if(!inz.length&&!pend.includes(c))pend.push(c);if(!confirm('Retirer « '+c+' » des VSL / Taxi ?'+(it.length?' '+it.length+' matériel(s) iront dans « Autres ».':''))){renderCats();return}it.forEach(i=>i.category='Autres');state.vslGroups=state.vslGroups.filter(y=>y!==c)}
  else{
   if(act==='out'&&here.length){alert(here.length+' matériel(s) sont dans cette zone : utilisez « Vers… » pour les déplacer.');renderCats();return}
   if(act==='move'){
    if(here.length&&!confirm('Déplacer « '+c+' » et ses '+here.length+' matériel(s) vers '+label[z]+' ?')){renderCats();return}
    here.forEach(i=>{i.vehicle=i.vehicle.split(' - ')[0]+' - '+z;if(!state.zones.includes(i.vehicle))state.zones.push(i.vehicle)});
   }
   if(act!=='add')inz=inz.filter(y=>y!==catView);
   if(z&&!inz.includes(z))inz.push(z);
   insertCat(state.categories,c);m[c]=inz;
  }
  state.newCats=(state.newCats||[]).filter(y=>y!==c||(!state.categories.includes(c)&&!state.vslGroups.includes(c)));
  save();renderCats();toast('Catégorie mise à jour')});
 $('#addZoneBtn2').onclick=openZoneDialog;
 $('#delZoneBtn').disabled=!isZone||zs.length<2;
 $('#delZoneBtn').onclick=()=>{const z=zs.find(y=>y.c===catView),nb=ambItems().filter(i=>zoneCode(i.vehicle)===z.c).length;
  if(nb){alert('Impossible : '+nb+' matériel(s) sont encore dans « '+z.n+' ». Déplacez-les d’abord.');return}
  if(!confirm('Supprimer la zone « '+z.n+' » ?'))return;
  zs.splice(zs.indexOf(z),1);delete ZONE_NAMES[z.c];for(const c in state.catZones||{})state.catZones[c]=state.catZones[c].filter(y=>y!==z.c);
  catView=zs[0].c;syncZones();updateZoneFilter();save();renderCats();toast('Zone supprimée')};
 $$('[data-catz]').forEach(b=>b.onclick=()=>{const c=b.dataset.c,z=b.dataset.catz,cur=state.categories.includes(c)?zonesOfCat(c):[],on=cur.includes(z);
  if(on){const nb=ambItems().filter(i=>i.category===c&&zoneCode(i.vehicle)===z).length;
   if(nb){alert('Impossible : '+nb+' matériel(s) de « '+c+' » sont dans cette zone. Changez leur catégorie ou leur zone d’abord.');return}}
  const next=on?cur.filter(x=>x!==z):[...cur,z],m=state.catZones||(state.catZones={});
  if(!next.length){state.categories=state.categories.filter(x=>x!==c);delete m[c]}
  else{if(!state.categories.includes(c))insertCat(state.categories,c);m[c]=next}
  save();renderCats()});
 $$('[data-togcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.c,f=b.dataset.togcat,list=f==='vsl'?state.vslGroups:state.categories;
  if(list.includes(c)){const k=catCount(c,f);if(k&&!confirm(`Retirer « ${c} » des ${f==='vsl'?'VSL / Taxi':'ambulances'} ? Les ${k} ligne(s) seront déplacées dans « Autres ».`))return;
   (f==='vsl'?vslItems():ambItems()).forEach(i=>{if(i.category===c)i.category='Autres'});list.splice(list.indexOf(c),1);if(f==='amb')delete state.catZones?.[c]}
  else insertCat(list,c);
  save();renderCats()});
 $$('[data-rencat]').forEach(b=>b.onclick=()=>{const c=b.dataset.rencat,v=(prompt('Nouveau nom de la catégorie :',c)||'').trim();if(!v||v===c)return;
  if(allCatNames().some(x=>x!==c&&norm(x)===norm(v))){toast('Cette catégorie existe déjà.');return}
  [state.categories,state.vslGroups].forEach(l=>{const k=l.indexOf(c);if(k>=0)l[k]=v});
  state.items.forEach(i=>{if(i.category===c)i.category=v});if(state.catZones?.[c]){state.catZones[v]=state.catZones[c];delete state.catZones[c]}if(state.catOrder)state.catOrder=state.catOrder.map(x=>x===c?v:x);for(const z in state.gearOrder||{})state.gearOrder[z]=state.gearOrder[z].map(x=>x===c?v:x);for(const z in state.zoneOrder||{})state.zoneOrder[z]=state.zoneOrder[z].map(x=>x===c?v:x);save();renderCats();toast('Catégorie renommée')});
 $$('[data-delcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.delcat,k=catCount(c,'amb')+catCount(c,'vsl');
  if(!confirm(k?`Supprimer « ${c} » ? Les ${k} ligne(s) de matériel seront déplacées dans « Autres ».`:`Supprimer la catégorie « ${c} » ?`))return;
  state.items.forEach(i=>{if(i.category===c)i.category='Autres'});state.categories=state.categories.filter(x=>x!==c);state.vslGroups=state.vslGroups.filter(x=>x!==c);delete state.catZones?.[c];save();renderCats();toast('Catégorie supprimée')});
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
 $('#magCatList').innerHTML=magPlaces().map(c=>`<div class="cat-row"><span>${esc(c)} <small>(${n(c)})</small></span>${c==='Autres'?'':`<button type="button" class="small-btn" data-renmagcat="${esc(c)}" aria-label="Renommer">✏️</button><button type="button" class="small-btn danger-outline" data-delmagcat="${esc(c)}" aria-label="Supprimer">🗑️</button>`}</div>`).join('');
 $$('[data-renmagcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.renmagcat,v=(prompt('Nouveau nom :',c)||'').trim();if(!v||v===c)return;
  const list=magPlaces();if(list.some(y=>norm(y)===norm(v))){toast('Cette catégorie existe déjà.');return}
  state.magPlaces=list.map(y=>y===c?v:y);state.magasin.forEach(m=>{if(m.place===c)m.place=v});save();renderCats();toast('Catégorie renommée')});
 $$('[data-delmagcat]').forEach(b=>b.onclick=()=>{const c=b.dataset.delmagcat,k=n(c);
  if(!confirm(k?`Supprimer « ${c} » ? Les ${k} ligne(s) du magasin seront déplacées dans « Autres ».`:`Supprimer la catégorie « ${c} » ?`))return;
  if(k&&!state.magPlaces.includes('Autres'))state.magPlaces.push('Autres');
  state.magasin.forEach(m=>{if(m.place===c)m.place='Autres'});state.magPlaces=state.magPlaces.filter(x=>x!==c);save();renderCats();toast('Catégorie supprimée')});
}
$('#addItemBtn').onclick=()=>openEdit(null,{});
$('#itemNonOp').addEventListener('change',()=>{$('#itemDefectRow').style.display=$('#itemNonOp').checked?'':'none'});
function syncVehicle(){$('#itemVehicle').value=$('#itemDialog').dataset.fleet==='vsl'?$('#itemVeh').value:$('#itemVeh').value+' - '+$('#itemZone').value}
function openEdit(id=null,pre=null){
 const i=id?state.items.find(x=>x.id===id):null,fleet=i?(isVsl(i)?'vsl':'amb'):invMode;
 $('#itemDialog').dataset.fleet=fleet;
 {const names=fleet==='vsl'?vslNames():ambulanceNames(),[vv,zz]=i?i.vehicle.split(' - '):[pre?.vehicle||($('#vehicleFilter').value!=='Tous'?$('#vehicleFilter').value:names[0]),pre?.zone||($('#zoneFilter').value!=='Toutes'?$('#zoneFilter').value:NOZ)];
  fillSelect($('#itemVeh'),names);$('#itemVeh').value=names.includes(vv)?vv:names[0];fillOpts($('#itemZone'),ZONE_LABELS);$('#itemZone').value=ZONE_ORDER.includes(zz)?zz:NOZ;$('#itemZoneRow').style.display=fleet==='vsl'?'none':'';}$('#dialogTitle').textContent=i?'Modifier le matériel':'Ajouter du matériel';$('#editId').value=i?.id||'';
 $('#itemName').value=i?.name||'';fillCategorySelect(i?.category||pre?.category||'',fleet);{const x=i?familyInfo(i):null;$('#itemFamily').value=x?x.family.kind:'';$('#itemVariant').value=x?.variant||'';nameTouched=!!i;syncVariantUI()}$('#itemRequired').value=i?.required??0;$('#itemActual').value=i?.actual??0;$('#itemExpiry').value=i?.expiry||'';$('#itemLocation').value=i?.location||pre?.location||'';$('#itemNonOp').checked=!!i?.nonOperational;$('#itemDefect').value=i?.defect||'';$('#itemReported').value=i?.reportedAt||'';
 $('#deleteItemBtn').style.display=i?'inline-block':'none';
 const ctx=!i&&pre?pre:{};
 $('#itemVehRow').style.display=ctx.vehicle?'none':'';
 $('#itemZoneRow').style.display=(fleet==='vsl'||ctx.zone)?'none':'';
 $('#itemCatRow').style.display=ctx.category?'none':'';
 if(ctx.category)$('#itemExpiry').parentElement.insertAdjacentElement('afterend',$('#itemLocRow'));else $('#itemCatRow').insertAdjacentElement('afterend',$('#itemLocRow'));
 $('#itemDefectRow').style.display=$('#itemNonOp').checked?'':'none';
 $('#itemMore').open=!!(i&&familyInfo(i));
 $('#dialogTitle').textContent=i?'Modifier le matériel':(ctx.category?'Ajouter · '+ctx.category:'Ajouter du matériel');
 $('#itemDialog').showModal();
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
 const other=state.items.find(i=>isVsl(i)===(tFleet()==='vsl')&&nameKey(i.name)===nameKey(s.name));
 const cats=tFleet()==='vsl'?state.vslGroups:catsForZone(zoneCode($('#transferDestZone').value)||'C');$('#transferCategory').innerHTML=cats.map(c=>`<option>${esc(c)}</option>`).join('');$('#transferCategory').value=other&&cats.includes(other.category)?other.category:'Autres';
 updateTransferUI();
}
function updateTransferUI(){
 if(!tSrc)return;const s=tInfo(),dest=state.items.find(i=>i.id===$('#transferDestLine').value),qty=Number($('#transferQtyModal').value)||0,mv=tMoved(),merge=$('#transferMerge').value==='merge';
 $('#transferMergeRow').style.display=dest?'':'none';$('#transferLocRow').style.display=(dest&&merge)?'none':'';
 $('#transferCatRow').style.display=(!dest&&tSrc.kind==='mag')?'':'none';
 $('#transferNewDateRow').style.display=$('#transferDateChanged').checked?'':'none';
 const kept=dest&&merge?earliest(dest.expiry,mv):mv;
 const date=x=>!x?'Péremption : sans date':`Péremption ${x===kept?'<b>'+dateFR(x)+'</b>':dateFR(x)}`;
 const ars=(n,req)=>req===undefined||req===null?'':`, ARS <span class="${n>=Number(req)?'ars-ok':'ars-no'}">${n>=Number(req)?'✓':'✕'}</span>`;
 const giver=tSrc.kind==='mag'?'Magasin':s.from.split(' - ')[0],left=s.avail-qty,have=dest?Number(dest.actual)||0:0,total=(merge&&dest?have:0)+qty;
 const q=n=>`${n} quantité${n>1?'s':''}`;
 $('#transferInfo').innerHTML=`<div><strong>Véhicule donneur : ${esc(giver)}</strong><br>${q(s.avail)} détectée${s.avail>1?'s':''} (reste <b>${left}</b>)${ars(left,tSrc.kind==='item'?tSrc.obj.required||0:null)}<br>${date(mv)}</div>
 <div style="margin-top:8px"><strong>Véhicule receveur : ${esc($('#transferDestVehicle').value)}</strong><br>${q(have)} déjà présente${have>1?'s':''} (total <b>${total}</b>)${ars(total,dest?dest.required||0:null)}<br>${date(dest?dest.expiry:null)}</div>`;
}
function startTransfer(kind,obj){
 tSrc={kind,obj};const s=tInfo();
 $('#transferFleetRow').style.display=kind==='mag'?'':'none';if(kind==='mag')$('#transferFleet').value='amb';
 $('#transferMaterialLabel').textContent=`${s.name} · ${s.from} · ${s.loc||'Emplacement non renseigné'} · Disponible : ${s.avail}`;
 $('#transferQtyModal').value=1;$('#transferQtyModal').max=s.avail;$('#transferDestLocation').value=kind==='item'?s.loc:'';
 $('#transferDateChanged').checked=false;$('#transferNewDate').value=s.expiry||'';$('#transferMerge').value='merge';
 fillTransferVehicles();$('#transferDialog').showModal();
}
function openTransfer(id){
 const i=state.items.find(x=>x.id===id);if(!i||!(Number(i.actual)>=1)){toast('Aucune quantité disponible à transférer.');return}
 startTransfer('item',i);
}
function openMagTransfer(id){
 const m=state.magasin.find(x=>x.id===id);if(!m||!(Number(m.qty)>0)){toast('Aucune quantité disponible à transférer.');return}
 startTransfer('mag',m);
}

$('#itemForm').addEventListener('submit',e=>{
 if(e.submitter?.value==='cancel')return;
 e.preventDefault();syncVehicle();const id=$('#editId').value,old=state.items.find(x=>x.id===id);
 const item={...(old||{}),id:id||uid(),name:canonName($('#itemName').value.trim()),vehicle:$('#itemVehicle').value,category:$('#itemCategory').value||'Autres',required:Math.max(0,Number($('#itemRequired').value)||0),actual:Math.max(0,Number($('#itemActual').value)||0),expiry:$('#itemExpiry').value||null,location:$('#itemLocation').value.trim(),nonOperational:$('#itemNonOp').checked,defect:$('#itemDefect').value.trim(),reportedAt:$('#itemNonOp').checked?(old?.reportedAt||todayLocal()):'',sourceFlag:null};
 {const f=FAMILY.find(x=>x.kind===$('#itemFamily').value);if(f){item.variantOf=f.kind;item.variant=$('#itemVariant').value.trim()}else{delete item.variantOf;delete item.variant}}
 if($('#itemDialog').dataset.fleet==='vsl')item.fleet='vsl';else{delete item.fleet;if(!state.zones.includes(item.vehicle))state.zones.push(item.vehicle)}
 delete item.note;
 if(old)logChange(isVsl(item)?'vsl':'amb',item.name,item.vehicle+(item.location?' · '+item.location:''),item.category,itemChanges(old,item));
 if(old)state.items[state.items.indexOf(old)]=item;else state.items.push(item);
 $('#itemDialog').close();save();initFilters();toast(old?'Matériel modifié':'Matériel ajouté');
});
$('#deleteItemBtn').onclick=()=>{const id=$('#editId').value;if(id&&confirm('Supprimer définitivement cette ligne de matériel ?')){state.items=state.items.filter(i=>i.id!==id);$('#itemDialog').close();save();initFilters();toast('Matériel supprimé')}};
$('#transferDestVehicle').onchange=updateTransferZones;$('#transferFleet').onchange=fillTransferVehicles;
['#transferDestLine','#transferMerge','#transferDateChanged','#transferNewDate','#transferQtyModal'].forEach(q=>{$(q).addEventListener('input',updateTransferUI);$(q).addEventListener('change',updateTransferUI)});
$('#transferDestZone').onchange=refreshTransferLines;
$('#transferFormModal').onsubmit=e=>{
 e.preventDefault();if(!tSrc)return;const s=tInfo(),qty=Number($('#transferQtyModal').value),toZone=$('#transferDestZone').value;
 if(!Number.isInteger(qty)||qty<1||qty>s.avail){toast('Vérifie la quantité à transférer.');return}
 if(!toZone||(tSrc.kind==='item'&&toZone.split(' - ')[0]===tSrc.obj.vehicle.split(' - ')[0])){toast('Choisis un autre véhicule.');return}
 const dateChanged=$('#transferDateChanged').checked,mv=tMoved();
 if(dateChanged&&!mv){toast('Indique la nouvelle date de péremption.');return}
 const dest=state.items.find(i=>i.id===$('#transferDestLine').value),merge=!!dest&&$('#transferMerge').value==='merge',destLocation=$('#transferDestLocation').value.trim();
 let finalLoc=destLocation,category;
 if(merge){dest.actual=(Number(dest.actual)||0)+qty;dest.expiry=earliest(dest.expiry,mv);dest.sourceFlag=null;finalLoc=dest.location||'';category=dest.category}
 else{
  const src=tSrc.obj;category=dest?dest.category:(tSrc.kind==='item'?src.category:($('#transferCategory').value||'Autres'));
  const base=tSrc.kind==='item'?{...src,variantOf:src.variantOf,variant:src.variant}:{name:canonName(src.name)};if(tFleet()==='vsl')base.fleet='vsl';else delete base.fleet;
  state.items.push({...base,id:uid(),vehicle:toZone,category,required:0,actual:qty,expiry:mv,expiryRaw:'',sourceFlag:null,location:destLocation,nonOperational:false,defect:'',reportedAt:''});
 }
 const src=tSrc.obj,variant=tSrc.kind==='item'?(FAMILY.map(f=>variantName(src,f)).find(Boolean)||''):'';
 if(tSrc.kind==='item')src.actual-=qty;else src.qty-=qty;
 state.history.push({id:uid(),timestamp:nowISO(),name:tSrc.kind==='item'?(familyParent(src)?.name||src.name):src.name,variant,category,quantity:qty,fromVehicle:s.from,toVehicle:toZone,fromLocation:s.loc,toLocation:finalLoc,expiry:mv||null,dateChanged:dateChanged,merged:merge,fleetFrom:tSrc.kind==='item'?(isVsl(src)?'vsl':'amb'):'mag',fleetTo:tFleet()});
 $('#transferDialog').close();tSrc=null;save();initFilters();toast('Transfert enregistré et ajouté à l’historique');
};
$('#vehicleFilter').onchange=()=>{updateZoneFilter();renderInventory()};$('#zoneFilter').onchange=renderInventory;$('#searchInput').oninput=renderInventory;$('#magasinSearch').oninput=renderMagasin;
$$('.tab').forEach(b=>b.onclick=()=>activateTab(b.dataset.tab));
$('#clearHistoryBtn').onclick=()=>{if(confirm('Effacer tout l’historique des transferts ? Les transferts déjà effectués ne seront pas annulés.')){state.history=[];save();toast('Historique effacé')}};
$('#exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify({...state,backupCreatedAt:nowISO(),formatVersion:2},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sauvegarde-inventaire-ambulance-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);toast('Sauvegarde téléchargée')};
$('#importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.items)||!Array.isArray(d.history))throw new Error('format');if(confirm('Remplacer les données actuelles par cette sauvegarde ?')){state={items:d.items,zones:d.zones||seed.zones,history:d.history,zoneDefs:d.zoneDefs,catZones:d.catZones,catOrder:d.catOrder,zoneOrder:d.zoneOrder,groupBy:d.groupBy,zoneOff:d.zoneOff,zoneOn:d.zoneOn,vehZones:d.vehZones,gearOrder:d.gearOrder,newCats:d.newCats,locOrder:d.locOrder,categories:d.categories||null,magPlaces:Array.isArray(d.magPlaces)?d.magPlaces:null,magasin:Array.isArray(d.magasin)?d.magasin:null,vslInfo:Array.isArray(d.vslInfo)?d.vslInfo:null,vslGroups:Array.isArray(d.vslGroups)?d.vslGroups:null,vslSeeded:!!d.vslSeeded,ambInfo:Array.isArray(d.ambInfo)?d.ambInfo:null,shopping:Array.isArray(d.shopping)?d.shopping:null,settings:d.settings&&typeof d.settings==='object'?d.settings:null,vehChecks:d.vehChecks&&typeof d.vehChecks==='object'?d.vehChecks:null,verifyStart:d.verifyStart||null,verifyV2:!!d.verifyV2,verifyV3:!!d.verifyV3,noteV:!!d.noteV,catV2:!!d.catV2};dropZone('A3 - SS/C');fixNames();ensureCats();save();initFilters();toast('Sauvegarde restaurée')}}catch(err){toast('Fichier de sauvegarde invalide.')}e.target.value=''};
$('#resetBtn').onclick=()=>{if(confirm('Réinitialiser l’application avec les données du fichier Excel ? Toutes les modifications et l’historique seront perdus.')){state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]};ensureCats();save();initFilters();toast('Inventaire initial restauré')}};
$('#itemFamily').innerHTML='<option value="">Aucune</option>'+FAMILY.map(f=>`<option value="${f.kind}">${esc(f.name)}</option>`).join('');$('#itemZone').onchange=()=>{const cur=$('#itemCategory').value;fillCategorySelect(catsForZone($('#itemZone').value||'C').includes(cur)?cur:'','amb')};$('#itemFamily').onchange=$('#itemVariant').oninput=syncVariantUI;$('#itemName').oninput=()=>{nameTouched=true};
$('#cancelItemBtn').onclick=$('#closeItemBtn').onclick=()=>$('#itemDialog').close();
$('#settingsBtn').onclick=()=>{$('#verifyDays').value=verifyDays();renderVerifList();renderCats();$('#settingsDialog').showModal()};$('#closeSettingsBtn').onclick=()=>$('#settingsDialog').close();
$('#addMagCatBtn').onclick=()=>{const v=$('#newMagCatInput').value.trim();if(!v)return;if(magPlaces().some(c=>norm(c)===norm(v))){toast('Cette catégorie existe déjà.');return}
 state.magPlaces.push(v);$('#newMagCatInput').value='';save();renderCats();toast('Catégorie ajoutée')};
function dueNow(kind,v){const r=vehRec(kind,v);r.dueBase=ymd(new Date(Date.now()-864e5));r.delay=null;r.nagAt=null}
document.addEventListener('click',e=>{const b=e.target.closest('[data-vdue]');if(!b)return;dueNow(b.dataset.kind,b.dataset.vdue);save();toast(b.dataset.vdue+' : vérification à faire au plus tôt')});
function renderVerifList(){
 const btn=(k,t)=>`<button type="button" class="secondary" data-dueall="${k}" style="width:100%;margin-top:8px">${t}</button>`;
 $('#verifList').innerHTML=btn('amb','Vérifier toutes les ambulances')+btn('vsl','Vérifier tous les VSL / Taxi');
 $$('[data-dueall]').forEach(b=>b.onclick=()=>{const k=b.dataset.dueall,label=k==='amb'?'toutes les ambulances':'tous les VSL / Taxi';if(!confirm('Mettre '+label+' en « à vérifier au plus tôt » ?'))return;(k==='amb'?ambulanceNames():vslNames()).forEach(v=>dueNow(k,v));save();toast('Vérification demandée pour '+label)});
}
$('#verifyDays').onchange=()=>{state.settings.verifyDays=Math.min(365,Math.max(1,Number($('#verifyDays').value)||30));$('#verifyDays').value=state.settings.verifyDays;save();renderVerifList();toast('Délai de vérification enregistré')};
$$('[data-vd]').forEach(b=>b.onclick=()=>{state.settings.verifyDays=Number(b.dataset.vd);$('#verifyDays').value=b.dataset.vd;save();toast('Délai de vérification enregistré')});
$('#addCatBtn').onclick=()=>{const v=$('#newCatInput').value.trim(),a=$('#newCatAmb').checked,w=$('#newCatVsl').checked;if(!v)return;
 if(!a&&!w){toast('Choisissez Ambulance et/ou VSL / Taxi.');return}
 if(allCatNames().some(c=>norm(c)===norm(v))){toast('Cette catégorie existe déjà.');return}
 if(a)insertCat(state.categories,v);if(w)insertCat(state.vslGroups,v);$('#newCatInput').value='';save();renderCats();toast('Catégorie ajoutée')};
$('#themeBtn').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('inventaire-theme',document.body.classList.contains('light')?'light':'dark')};
$('#itemDialog').addEventListener('close',()=>{if(!$('#editId').value){$('#itemForm').reset()}});
(async()=>{try{seed=await loadSeed();const raw=localStorage.getItem(STORE);if(raw&&JSON.parse(raw).seedVersion!==seed.version){localStorage.setItem(STORE+'-ancienne-liste',raw);localStorage.removeItem(STORE)}const raw2=localStorage.getItem(STORE);if(raw2){const d=JSON.parse(raw2);state={items:Array.isArray(d.items)?d.items:seed.items.map(x=>({...x})),zones:Array.isArray(d.zones)?d.zones:[...seed.zones],history:Array.isArray(d.history)?d.history:[],categories:Array.isArray(d.categories)?d.categories:null,magPlaces:Array.isArray(d.magPlaces)?d.magPlaces:null,magasin:Array.isArray(d.magasin)?d.magasin:null,vslInfo:Array.isArray(d.vslInfo)?d.vslInfo:null,vslGroups:Array.isArray(d.vslGroups)?d.vslGroups:null,vslSeeded:!!d.vslSeeded,ambInfo:Array.isArray(d.ambInfo)?d.ambInfo:null,shopping:Array.isArray(d.shopping)?d.shopping:null,settings:d.settings&&typeof d.settings==='object'?d.settings:null,vehChecks:d.vehChecks&&typeof d.vehChecks==='object'?d.vehChecks:null,verifyStart:d.verifyStart||null,verifyV2:!!d.verifyV2,verifyV3:!!d.verifyV3,noteV:!!d.noteV,catV2:!!d.catV2}}else{state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]}}dropZone('A3 - SS/C');fixNames();ensureCats();save();if(localStorage.getItem('inventaire-theme')==='light')document.body.classList.add('light');initFilters();render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(e){document.querySelector('main').innerHTML='<div class="empty">Impossible de charger les données initiales. Vérifie que le fichier inventory-seed.json est présent avec l’application.</div>';console.error(e)}})();

$('#closeTransferBtn').onclick=()=>$('#transferDialog').close();$('#cancelTransferBtn').onclick=()=>$('#transferDialog').close();
setTimeout(checkReminder,2500);setTimeout(checkVerify,3000);

/* famille : glisser à gauche = valider / annuler, à droite = transférer ; réglages : appui long pour déplacer une catégorie */
let sw=null;
const clearSw=()=>{if(sw){sw.head.classList.remove('peek','peek-tr');sw=null}};
const noClick=()=>{const f=e=>{e.stopPropagation();e.preventDefault()};window.addEventListener('click',f,{capture:true,once:true});setTimeout(()=>window.removeEventListener('click',f,true),60)};
document.addEventListener('pointerdown',e=>{const head=e.target.closest('summary,.vsl-cat'),chk=head&&head.querySelector('.chk');sw=chk?{x:e.clientX,y:e.clientY,head,chk}:null});
document.addEventListener('pointermove',e=>{if(!sw)return;const dx=e.clientX-sw.x,h=Math.abs(dx)>2*Math.abs(e.clientY-sw.y);sw.head.classList.toggle('peek',h&&dx<-25);sw.head.classList.toggle('peek-tr',h&&dx>25)});
document.addEventListener('pointercancel',clearSw);
document.addEventListener('pointerup',e=>{
 if(!sw)return;const {x,y,head,chk}=sw,dx=e.clientX-x;clearSw();
 if(Math.abs(dx)<60||Math.abs(dx)<2*Math.abs(e.clientY-y))return;
 noClick();setTimeout(()=>{window.addEventListener('click',()=>{},{once:true});chk.onclick({preventDefault(){},stopPropagation(){}})},0);
});
/* véhicule choisi : appui long sur une famille puis glisser pour changer l'ordre */
let press=null,drag=null,grab=0;
const headOf=el=>el.matches('.vsl-cat')?el:el.querySelector(':scope > summary');
const cgOf=el=>el.dataset?.key?.startsWith('LOC||')?'LOC|'+el.dataset.key.split('||')[2]:headOf(el)?.querySelector('[data-cg]')?.dataset.cg;
const peers=el=>{const z=cgOf(el).includes('|')?cgOf(el).split('|')[0]+'|':'';return [...el.parentNode.children].filter(x=>{const g=cgOf(x);return g&&(cgOf(el).startsWith('LOC|')?g===cgOf(el):z?g.startsWith(z):!g.includes('|'))})};
document.addEventListener('touchstart',e=>{
 const head=e.target.closest('#inventoryList summary,#inventoryList .vsl-cat');
 if(!head||e.target.closest('button')||($('#vehicleFilter').value||'Tous')==='Tous'||!head.querySelector('[data-cg],[data-locchk]'))return;
 const el=head.matches('.vsl-cat')?head:head.parentNode;
 press={y:e.touches[0].clientY,t:setTimeout(()=>{drag=el;grab=press.y-el.getBoundingClientRect().top;el.classList.add('dragging');$('#inventoryList').classList.add('jiggle');navigator.vibrate?.(30)},450)};
},{passive:true});
document.addEventListener('touchmove',e=>{
 const y=e.touches[0].clientY;
 if(!drag){if(press&&Math.abs(y-press.y)>18)clearTimeout(press.t);return}
 e.preventDefault();
 const l=peers(drag).filter(x=>x!==drag),next=l.find(r=>y<headOf(r).getBoundingClientRect().top+headOf(r).offsetHeight/2);
 if(next)drag.parentNode.insertBefore(drag,next);else if(l.length)l[l.length-1].after(drag);
 drag.style.transform='';drag.style.transform=`translateY(${y-grab-drag.getBoundingClientRect().top}px) scale(1.03)`;
 if(y<90)scrollBy(0,-14);else if(y>innerHeight-90)scrollBy(0,14);
},{passive:false});
const endDrag=()=>{
 clearTimeout(press?.t);press=null;if(!drag)return;
 if(cgOf(drag).startsWith('LOC|')){
  const key=invMode+'|'+cgOf(drag).slice(4),names=peers(drag).map(x=>x.dataset.key.split('||')[3]),m=state.locOrder||(state.locOrder={});
  m[key]=[...names,...(m[key]||[]).filter(x=>!names.includes(x))];
  drag.classList.remove('dragging');drag.style.transform='';drag=null;$('#inventoryList').classList.remove('jiggle');noClick();save();toast('Ordre modifié');return}
 const g=cgOf(drag),z=g.includes('|')?g.split('|')[0]:'',seen=peers(drag).map(x=>cgOf(x).split('|').pop()).filter(c=>c!=='Autres');drag.classList.remove('dragging');drag.style.transform='';drag=null;$('#inventoryList').classList.remove('jiggle');noClick();
 const full=z?orderedCats().filter(c=>seen.includes(c)||catsForZone(z).includes(c)).sort((a,b)=>catRank(z,a)-catRank(z,b)):state.vslGroups.filter(c=>c!=='Autres');
 let k=0;const next=full.map(c=>seen.includes(c)?seen[k++]:c);
 if(z)(state.zoneOrder||(state.zoneOrder={}))[z]=next;else state.vslGroups=[...next,...state.vslGroups.filter(c=>!next.includes(c))];
 save();toast('Ordre modifié');
};
document.addEventListener('touchend',endDrag);document.addEventListener('touchcancel',endDrag);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#inventoryList summary,#inventoryList .vsl-cat'))e.preventDefault()});


/* nouvelle catégorie : créée d'abord, son utilisation est choisie ensuite */
$('#addCatBtn').onclick=()=>{const n=$('#newCatInput').value.trim();if(!n)return;
 if(catView==='mag'){const l=magPlaces();if(l.some(y=>norm(y)===norm(n))){toast('Cette catégorie existe déjà.');return}state.magPlaces=[...l];insertCat(state.magPlaces,n);$('#newCatInput').value='';save();renderCats();toast('Catégorie ajoutée');return}
 const p=state.newCats||(state.newCats=[]);if([...allCatNames(),...p].some(y=>norm(y)===norm(n))){toast('Cette catégorie existe déjà.');return}
 p.push(n);$('#newCatInput').value='';save();renderCats();toast('Catégorie créée : choisissez où l’utiliser')};

/* zones affectées à chaque ambulance : les formulaires ne proposent que les bonnes */
function zoneAllowed(v,z){
 if(z===NOZ)return true;
 if(z==='vsl')return state.zoneOn?.[v+' - vsl']!==false||vslItems().some(i=>i.vehicle===v);
 const name=v+' - '+z,set=state.zoneOn?.[name];
 if(ambItems().some(i=>i.vehicle===name))return true;
 if(set!==undefined)return set;
 return !(state.zoneOff?.[z]||[]).includes(v)&&(state.zones||[]).includes(name);
}
function limitZones(sel){
 const vehSel={itemZone:'#itemVeh',ftZone:'#ftVeh'}[sel.id];
 [...sel.options].forEach(o=>{const [v,z]=vehSel?[($(vehSel)?.value||'').split(' - ')[0],o.value]:o.value.split(' - ');o.disabled=o.hidden=!!z&&z!=='vsl'&&z!=='mag'&&!(vehSel&&!ambItems().some(i=>i.vehicle.startsWith(v+' - ')))&&!zoneAllowed(v,z)});
 if(sel.selectedOptions[0]?.disabled){const o=[...sel.options].find(o=>!o.disabled);if(o){sel.value=o.value;sel.dispatchEvent(new Event('change'))}}
}
['itemZone','ftZone','transferDestZone'].forEach(id=>{const el=$('#'+id);if(!el)return;new MutationObserver(()=>limitZones(el)).observe(el,{childList:true});el.addEventListener('focus',()=>limitZones(el))});
['itemVeh','ftVeh'].forEach(id=>$('#'+id)?.addEventListener('change',()=>{const el=$(id==='itemVeh'?'#itemZone':'#ftZone');if(el)limitZones(el)}));
/* engrenage : appui long sur le nom pour changer l'ordre de cette liste seulement */
let gp=null,gd=null;
const gLines=()=>[...$('#catList').querySelectorAll('.cat-line[data-c]')];
$('#catList').addEventListener('touchstart',e=>{const line=e.target.closest('.cat-line > span')?.parentNode;if(!line?.dataset.c)return;
 gp={y:e.touches[0].clientY,t:setTimeout(()=>{gd=line;line.classList.add('dragging');$('#catList').classList.add('jiggle');navigator.vibrate?.(30)},450)}},{passive:true});
$('#catList').addEventListener('touchmove',e=>{const y=e.touches[0].clientY;
 if(!gd){if(gp&&Math.abs(y-gp.y)>18)clearTimeout(gp.t);return}
 e.preventDefault();const l=gLines().filter(x=>x!==gd),next=l.find(r=>y<r.getBoundingClientRect().top+r.offsetHeight/2);
 if(next)next.before(gd);else if(l.length)l[l.length-1].after(gd);
 if(y<110)$('#settingsDialog').scrollTop-=14;else if(y>innerHeight-90)$('#settingsDialog').scrollTop+=14},{passive:false});
const gEnd=()=>{clearTimeout(gp?.t);gp=null;if(!gd)return;(state.gearOrder||(state.gearOrder={}))[catView]=gLines().map(x=>x.dataset.c);gd=null;$('#catList').classList.remove('jiggle');save();renderCats();toast('Ordre modifié')};
$('#catList').addEventListener('touchend',gEnd);$('#catList').addEventListener('touchcancel',gEnd);
$('#catList').addEventListener('contextmenu',e=>{if(e.target.closest('.cat-line'))e.preventDefault()});

/* véhicule choisi : appui long sur le titre d'une zone pour la déplacer avec tout son contenu */
let zp=null,zd=null;
const zTitles=()=>[...$('#inventoryList').querySelectorAll(':scope > .zone-title')];
const zBlock=t=>{const b=[t];for(let n=t.nextElementSibling;n&&!n.classList.contains('zone-title');n=n.nextElementSibling)b.push(n);return b};
const zCode=t=>{const g=t.nextElementSibling&&cgOf(t.nextElementSibling);return g?g.startsWith('LOC|')?g.slice(4):g.split('|')[0]:''};
function applyZoneOrder(){
 const v=$('#vehicleFilter').value,o=state.vehZones?.[v],t=zTitles();if(zd||!o||t.length<2)return;
 const rank=x=>{const i=o.indexOf(zCode(x));return i<0?999:i},want=[...t].sort((a,b)=>rank(a)-rank(b));
 if(want.every((x,i)=>x===t[i]))return;
 want.map(zBlock).forEach(b=>$('#inventoryList').append(...b));
}
new MutationObserver(applyZoneOrder).observe($('#inventoryList'),{childList:true});
document.addEventListener('touchstart',e=>{const t=e.target.closest('#inventoryList > .zone-title');
 if(!t||($('#vehicleFilter').value||'Tous')==='Tous')return;
 zp={y:e.touches[0].clientY,base:e.touches[0].clientY,t:setTimeout(()=>{zd=t;t.classList.add('dragging');$('#inventoryList').classList.add('jigz');t.scrollIntoView({block:'center'});navigator.vibrate?.(30)},450)}},{passive:true});
document.addEventListener('touchmove',e=>{const y=e.touches[0].clientY;
 if(!zd){if(zp&&Math.abs(y-zp.y)>18)clearTimeout(zp.t);return}
 e.preventDefault();
 const all=zTitles(),i=all.indexOf(zd),dy=y-zp.base;
 if(dy>35&&all[i+1]){zBlock(all[i+1]).at(-1).after(...zBlock(zd));zp.base=y}
 else if(dy<-35&&all[i-1]){all[i-1].before(...zBlock(zd));zp.base=y}
 if(y<90)scrollBy(0,-14);else if(y>innerHeight-90)scrollBy(0,14)},{passive:false});
const zEnd=()=>{clearTimeout(zp?.t);zp=null;if(!zd)return;
 (state.vehZones||(state.vehZones={}))[$('#vehicleFilter').value]=zTitles().map(zCode);
 zd.classList.remove('dragging');zd=null;$('#inventoryList').classList.remove('jigz');noClick();save();toast('Ordre des zones modifié')};
document.addEventListener('touchend',zEnd);document.addEventListener('touchcancel',zEnd);
document.addEventListener('contextmenu',e=>{if(e.target.closest('#inventoryList .zone-title'))e.preventDefault()});

/* un VSL / Taxi retiré de sa zone n'est plus proposé à l'ajout ou au transfert */
['itemVeh','transferDestVehicle'].forEach(id=>{const el=$('#'+id);new MutationObserver(()=>{const vs=vslNames();[...el.options].forEach(o=>{o.disabled=o.hidden=vs.includes(o.value)&&!zoneAllowed(o.value,'vsl')});
 if(el.selectedOptions[0]?.disabled){const o=[...el.options].find(o=>!o.disabled);if(o){el.value=o.value;el.dispatchEvent(new Event('change'))}}}).observe(el,{childList:true})});

/* nouvelle zone : son nom, puis les ambulances concernées */
function openZoneDialog(){
 $('#zoneDialog')?.remove();
 document.body.insertAdjacentHTML('beforeend',`<dialog id="zoneDialog"><h3>Nouvelle zone</h3><input id="zdName" placeholder="Nom de la zone"><p class="muted">Véhicules concernés (facultatif) :</p><div class="chip-row">${[...ambulanceNames(),...vslNames()].map(v=>`<button type="button" class="chip" data-zd="${esc(v)}">${esc(v)}</button>`).join('')}</div><button type="button" class="small-btn" id="zdAll">Tous</button><div class="zone-tools"><button type="button" class="small-btn" id="zdCancel">Annuler</button><button type="button" class="primary" id="zdOk">Créer</button></div></dialog>`);
 const d=$('#zoneDialog'),chips=[...d.querySelectorAll('[data-zd]')];
 chips.forEach(c=>c.onclick=()=>c.classList.toggle('active'));
 $('#zdAll').onclick=()=>{const on=!chips.every(c=>c.classList.contains('active'));chips.forEach(c=>c.classList.toggle('active',on))};
 $('#zdCancel').onclick=()=>d.remove();
 d.addEventListener('cancel',()=>d.remove());
 $('#zdOk').onclick=()=>{
  const n=$('#zdName').value.trim(),zs=zonesList(),sel=chips.filter(c=>c.classList.contains('active')).map(c=>c.dataset.zd);
  if(!n){toast('Donnez un nom à la zone.');return}
  if([...zs.map(z=>z.n),NOZ,'Magasin','VSL / Taxi'].some(y=>norm(y)===norm(n))){toast('Cette zone existe déjà.');return}
  const base=n.split(/\s+/).map(w=>w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g,'')||'Z';let code=base,k=2;while(ZONE_ORDER.includes(code))code=base+k++;
  zs.push({c:code,n});const on=state.zoneOn||(state.zoneOn={});sel.forEach(v=>on[v+' - '+code]=true);
  d.remove();catView=code;syncZones();updateZoneFilter();save();renderCats();toast('Zone ajoutée')};
 d.showModal();
}

/* onglet Magasin : véhicules concernés, ⇄ sur chaque catégorie, mêmes boutons que les zones */
function renderMagZone(zs){
 $('#magBox .cat-add').style.display='none';
 $('#addZoneBtn2').onclick=openZoneDialog;$('#delZoneBtn').disabled=true;
 const names=[...ambulanceNames(),...vslNames()];
 let box=$('#magVeh');if(!box){$('#magCatList').insertAdjacentHTML('beforebegin','<div id="magVeh"></div>');box=$('#magVeh')}
 box.innerHTML=`<p class="muted">Véhicules ayant la zone Magasin :</p><div class="chip-row">${names.map(v=>`<button type="button" class="chip${zoneAllowed(v,'mag')?' active':''}" data-zm="${esc(v)}">${esc(v)}</button>`).join('')}</div>${names.some(v=>zoneAllowed(v,'mag'))?'':'<p class="muted">Aucun véhicule concerné.</p>'}`;
 box.querySelectorAll('[data-zm]').forEach(b=>b.onclick=()=>{const v=b.dataset.zm,on=state.zoneOn||(state.zoneOn={});on[v+' - mag']=!zoneAllowed(v,'mag');save();renderCats()});
 $('#magCatList').querySelectorAll('[data-renmagcat]').forEach(r=>{const c=r.dataset.renmagcat;
  r.insertAdjacentHTML('beforebegin',`<select class="mag-move" aria-label="Basculer ${esc(c)}"><option value="">⇄</option>${zs.map(z=>`<option value="${esc(z.c)}">Aussi dans ${esc(z.n)}</option>`).join('')}<option value="vsl">Aussi dans VSL / Taxi</option></select>`);
  r.previousElementSibling.onchange=e=>{const z=e.target.value;if(!z)return;
   if(z==='vsl')insertCat(state.vslGroups,c);
   else{const cur=state.categories.includes(c)?zonesOfCat(c):[];insertCat(state.categories,c);(state.catZones||(state.catZones={}))[c]=[...new Set([...cur,z])]}
   save();renderCats();toast('« '+c+' » ajoutée')}});
}

/* ajout : choix VSL / Taxi et Magasin dans la liste des zones */
new MutationObserver(()=>{const el=$('#itemZone');
 if($('#itemDialog').dataset.fleet==='vsl'||$('#dialogTitle').textContent.startsWith('Modifier')||el.querySelector('[value=mag]')||!el.options.length)return;
 el.insertAdjacentHTML('beforeend','<option value="vsl">VSL / Taxi</option><option value="mag">Magasin</option>');
}).observe($('#itemZone'),{childList:true});
$('#itemZone').addEventListener('change',()=>{const z=$('#itemZone').value;if(z!=='vsl'&&z!=='mag')return;
 const name=$('#itemName').value;$('#itemDialog').close();
 if(z==='mag'){openMag();$('#magName').value=name}
 else{const prev=invMode;invMode='vsl';openEdit(null,{});invMode=prev;$('#itemName').value=name}});
/* transfert : nouvelle ligne, ou le même matériel déjà présent (quantité ajoutée, date la plus courte) */
new MutationObserver(()=>{const el=$('#transferDestLine');if(!el.options.length)return;
 const m=el.selectedOptions[0],name=m&&m.value?norm(state.items.find(i=>i.id===m.value)?.name):null;
 [...el.options].forEach(o=>{if(o.value&&(!name||norm(state.items.find(i=>i.id===o.value)?.name)!==name))o.remove()});
 $('#transferMerge').value='merge';updateTransferUI();
}).observe($('#transferDestLine'),{childList:true});
