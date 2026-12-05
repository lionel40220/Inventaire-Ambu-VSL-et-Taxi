const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const STORE='inventaire-ambulance-data-v1';
let seed=null,state=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||('id-'+Date.now()+'-'+Math.random().toString(16).slice(2));
const dateFR=v=>v?new Date(v+'T00:00:00').toLocaleDateString('fr-FR'):'Non renseignée';
const nowISO=()=>new Date().toISOString();
const FAMILY=[
 {name:'Gants à usage unique',aliases:['gants a usage unique'],variants:['S','M','L','XL'],kind:'gloves'},
 {name:"Sonde d'aspiration L50",aliases:["sonde d'aspiration l50","sonde d’aspiration l50"],variants:['Vert','Orange','Rouge','Bleu','Blanc','Noir'],kind:'sonde'},
 {name:'Canule de Guedel',aliases:['canule de guedel','canule de guedel :','canule  de guedel'],variants:['Size 1','Size 2','Size 3','Size 4','Size 5'],kind:'guedel'}
];
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,"'").replace(/\s+/g,' ').trim().toLocaleLowerCase('fr');
function familyParent(item){return FAMILY.find(f=>f.aliases.includes(norm(item.name)))||null}
function variantName(item,f){
 const n=norm(item.name);
 if(f.kind==='gloves')return f.variants.find(v=>norm(v)===n)||null;
 if(f.kind==='sonde'){
  const colors={'vert':'Vert','verte':'Vert','orange':'Orange','rouge':'Rouge','bleu':'Bleu','bleue':'Bleu','blanc':'Blanc','blanche':'Blanc','noir':'Noir','noire':'Noir'};
  let raw=n.replace(/^sonde d'aspiration\s*/,'').replace(/^sonde d'aspiration l50\s*/,'');
  return colors[raw]||null;
 }
 if(f.kind==='guedel')return f.variants.find(v=>norm(v)===n)||null;
 return null;
}
function effectiveInventoryItems(items=state.items){
 return items.filter(i=>{const f=familyParent(i);if(!f)return true;return !items.some(x=>x.vehicle===i.vehicle&&variantName(x,f))});
}
function displayItemName(i){
 for(const f of FAMILY){const v=variantName(i,f);if(v)return `${f.name} · ${v}`}
 return i.name;
}
function loadSeed(){return fetch('./inventory-seed.json').then(r=>r.json())}
function save(){localStorage.setItem(STORE,JSON.stringify(state));render()}
function dateStatus(item){
 if(item.expiry){const d=new Date(item.expiry+'T23:59:59'),now=new Date(),limit=new Date();limit.setMonth(limit.getMonth()+6);if(d<new Date(new Date().toDateString()))return 'Périmé';if(d<=limit)return 'Date courte'}
 if(item.sourceFlag==='X')return 'À remplacer (sans péremption)';
 if(item.sourceFlag==='!')return 'À contrôler (sans péremption)';
 if(item.sourceFlag==='✓')return 'Conforme (sans péremption)';
 if(item.expiry)return 'Conforme';return 'Date absente'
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
function updateTransferZones(){const v=$('#transferDestVehicle').value||ambulanceNames()[0];fillSelect($('#transferDestZone'),zonesFor(v))}
function metrics(){
 const all=effectiveInventoryItems(),present=all.reduce((n,i)=>n+Number(i.actual||0),0),short=all.filter(i=>dateStatus(i)==='Date courte').length,missing=all.filter(i=>i.actual<i.required).length,defects=all.filter(i=>i.nonOperational).length,expired=all.filter(i=>dateStatus(i)==='Périmé').length;
 $('#summary').innerHTML=`<div class="metric"><strong>${all.length.toLocaleString('fr-FR')}</strong><span>Références matériel</span></div><div class="metric"><strong>${present.toLocaleString('fr-FR')}</strong><span>Unités présentes</span></div><div class="metric"><strong>${missing.toLocaleString('fr-FR')}</strong><span>Manquants / insuffisants</span></div><div class="metric"><strong>${(short+defects+expired).toLocaleString('fr-FR')}</strong><span>Alertes à traiter</span></div>`;
}
function familyChildren(parent,items){
 const f=familyParent(parent);if(!f)return [];
 return items.filter(x=>x.id!==parent.id&&x.vehicle===parent.vehicle&&variantName(x,f));
}
function makeEntities(items){
 const used=new Set(),entities=[];
 const sorted=[...items].sort((a,b)=>a.vehicle.localeCompare(b.vehicle,'fr')||a.category.localeCompare(b.category,'fr')||a.name.localeCompare(b.name,'fr'));
 for(const item of sorted){
  if(used.has(item.id))continue;
  const parentFamily=familyParent(item);
  const family=parentFamily||FAMILY.find(f=>variantName(item,f));
  if(family){
   const familyItems=items.filter(x=>x.vehicle===item.vehicle&&(familyParent(x)?.kind===family.kind||variantName(x,family)));
   const variants=familyItems.filter(x=>variantName(x,family));
   if(variants.length){
    familyItems.forEach(x=>used.add(x.id));
    entities.push({family,items:variants,vehicle:item.vehicle,category:item.category});
    continue;
   }
  }
  used.add(item.id);entities.push({items:[item],vehicle:item.vehicle,category:item.category});
 }
 return entities;
}
function entitySummary(items){
 const qty=items.reduce((n,i)=>n+Number(i.actual||0),0),required=items.reduce((n,i)=>n+Number(i.required||0),0);
 const dates=items.map(i=>i.expiry).filter(Boolean).sort(),expiry=dates[0]||null;
 const nonop=items.some(i=>i.nonOperational),expired=items.some(i=>dateStatus(i)==='Périmé'),short=items.some(i=>dateStatus(i)==='Date courte');
 let status=nonop?'Non opérationnel':expired?'Périmé':short?'Date courte':qty<required?'Manquant / quantité insuffisante':expiry?'Conforme':'Date absente';
 return {qty,required,expiry,status};
}
function itemLine(i,label){
 const s=itemStatus(i);
 return `<div class="variant-row"><div class="variant-info"><strong>${esc(label||i.name)}</strong><span>Qté : <b>${Number(i.actual)||0}</b>${i.expiry?' · Péremption : '+dateFR(i.expiry):' · Sans date' }${i.nonOperational?' · Non opérationnel':''}${i.location?' · '+esc(i.location):''}</span>${i.defect?`<span class="defect-text">Défaut : ${esc(i.defect)}</span>`:''}</div><div class="item-actions"><button class="small-btn" data-edit="${esc(i.id)}">Modifier</button><button class="small-btn" data-transfer="${esc(i.id)}">Transférer</button></div></div>`;
}
function entityCard(e){
 const s=entitySummary(e.items),title=e.family?.name||e.items[0].name,details=e.family?e.items.map(i=>itemLine(i,variantName(i,e.family)||i.name)).join(''):itemLine(e.items[0]);
 const extra=e.family?`<details class="variant-details"><summary>Voir les variantes (${e.items.length})</summary>${details}</details>`:'';
 const single=!e.family?details:'';
 return `<article class="item-card"><div class="item-top"><div class="entity-main"><div class="item-name">${esc(title)}</div><div class="item-meta">Présent : <span class="qty">${s.qty}</span>${s.required?` / ${s.required} requis`:''} · ${esc(e.vehicle)}<br>${s.expiry?'Prochaine péremption : '+dateFR(s.expiry):'Sans date de péremption renseignée'}</div><span class="pill ${badgeClass(s.status)}">${esc(s.status)}</span></div></div>${extra||single}</article>`;
}
function renderInventory(){
 const veh=$('#vehicleFilter').value||'Tous',zone=$('#zoneFilter').value||'Toutes',q=$('#searchInput').value.trim().toLocaleLowerCase('fr');
 const filtered=state.items.filter(i=>(veh==='Tous'||i.vehicle.startsWith(veh+' - '))&&(zone==='Toutes'||i.vehicle===zone)&&(!q||(i.name+' '+i.category+' '+i.location+' '+i.vehicle).toLocaleLowerCase('fr').includes(q)));
 const entities=makeEntities(filtered),groups=new Map();
 for(const e of entities){const k=e.vehicle+'||'+e.category;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(e)}
 let html='';for(const [k,items] of groups){const [v,c]=k.split('||');html+=`<div class="group-title"><span>${esc(v)} · ${esc(c)}</span><span>${items.length} matériel(s)</span></div>${items.map(entityCard).join('')}`}
 $('#inventoryList').innerHTML=html||'<div class="empty">Aucun matériel ne correspond à ces filtres.</div>';bindItemActions($('#inventoryList'));
}
function alertCard(i,tag){return `<article class="alert-card"><div class="item-top"><div><div class="item-name">${esc(displayItemName(i))}</div><div class="item-meta">${esc(i.vehicle)} · ${esc(i.location||'Emplacement non renseigné')}<br>Présent : ${i.actual} / ${i.required} requis ${i.expiry?'· Péremption : '+dateFR(i.expiry):''}</div>${i.defect?`<div class="item-meta">Défaut : ${esc(i.defect)}</div>`:''}</div><button class="small-btn" data-edit="${esc(i.id)}">Ouvrir</button></div><span class="pill ${badgeClass(tag)}">${esc(tag)}</span></article>`}
function renderAlerts(){
 const source=effectiveInventoryItems();const sets=[['À signaler · matériel non opérationnel',source.filter(i=>i.nonOperational).map(i=>[i,'Non opérationnel'])],['Périmés',source.filter(i=>dateStatus(i)==='Périmé').map(i=>[i,'Périmé'])],['Dates courtes · 6 mois',source.filter(i=>dateStatus(i)==='Date courte').map(i=>[i,'Date courte'])],['Manquants / quantités insuffisantes',source.filter(i=>i.actual<i.required).map(i=>[i,'Manquant / quantité insuffisante'])],['À contrôler ou remplacer',source.filter(i=>['À contrôler (sans péremption)','À remplacer (sans péremption)','Date absente'].includes(dateStatus(i))).map(i=>[i,dateStatus(i)])]];
 $('#alertGroups').innerHTML=sets.map(([title,items])=>`<div class="group-title"><span>${title}</span><span>${items.length}</span></div>${items.length?items.map(([i,t])=>alertCard(i,t)).join(''):'<div class="empty">Aucun élément.</div>'}`).join('');
 bindItemActions($('#alertGroups'));
}
function magasinEntries(){
 const consumed=new Set(),entries=[];
 for(const fam of FAMILY){
  const allFamilyItems=state.items.filter(i=>familyParent(i)?.kind===fam.kind||variantName(i,fam));
  const familyItems=allFamilyItems.filter(i=>{if(!familyParent(i))return true;return !allFamilyItems.some(x=>x.vehicle===i.vehicle&&variantName(x,fam))});
  if(allFamilyItems.length){allFamilyItems.forEach(i=>consumed.add(i.id));entries.push({name:fam.name,family:fam,items:familyItems,qty:familyItems.reduce((n,i)=>n+Number(i.actual||0),0)})}
 }
 const byName=new Map();
 for(const i of state.items){if(consumed.has(i.id))continue;const key=norm(i.name);if(!byName.has(key))byName.set(key,{name:i.name,items:[]});byName.get(key).items.push(i)}
 for(const e of byName.values())entries.push({...e,qty:e.items.reduce((n,i)=>n+Number(i.actual||0),0)});
 return entries.sort((a,b)=>a.name.localeCompare(b.name,'fr'));
}
function renderMagasin(){
 const q=$('#magasinSearch').value.trim().toLocaleLowerCase('fr');
 const entries=magasinEntries().filter(e=>(e.name+' '+e.items.map(i=>i.vehicle+' '+i.location+' '+i.name).join(' ')).toLocaleLowerCase('fr').includes(q));
 $('#magasinList').innerHTML=entries.length?entries.map(e=>{
  const operational=e.items.filter(i=>!i.nonOperational).reduce((n,i)=>n+Number(i.actual||0),0),nonop=e.items.filter(i=>i.nonOperational).reduce((n,i)=>n+Number(i.actual||0),0);
  const variants=e.family?`<div class="magasin-variants">${e.family.variants.map(v=>{const arr=e.items.filter(i=>variantName(i,e.family)===v);const n=arr.reduce((s,i)=>s+Number(i.actual||0),0);return `<div class="magasin-variant"><strong>${esc(v)}</strong><span>${n}</span></div>`}).join('')}</div>`:'';
  const locations=e.items.filter(i=>Number(i.actual)>0).map(i=>`<div class="location-line"><span>${esc(i.vehicle)} · ${esc(i.location||'Emplacement non renseigné')}${e.family?' · '+esc(variantName(i,e.family)||i.name):''}</span><b>${Number(i.actual)||0}</b></div>`).join('');
  return `<article class="item-card magasin-card"><div class="item-top"><div><div class="item-name">${esc(e.name)}</div><div class="item-meta">Quantité totale : <b class="qty">${e.qty}</b> · Opérationnel : ${operational}${nonop?` · Non opérationnel : ${nonop}`:''}</div></div></div>${variants}<details class="variant-details"><summary>Où se trouve ce matériel ? (${e.items.filter(i=>i.actual>0).length} emplacement(s))</summary>${locations||'<div class="empty">Aucun exemplaire présent.</div>'}</details></article>`;
 }).join(''):'<div class="empty">Aucun matériel trouvé.</div>';
}
function renderHistory(){
 const h=[...state.history].sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
 $('#historyList').innerHTML=h.length?h.map(x=>`<article class="history-card"><div class="item-top"><div><div class="item-name">${esc(x.name)} <span class="pill info">× ${x.quantity}</span></div><div class="item-meta">${new Date(x.timestamp).toLocaleString('fr-FR')}</div></div><button class="danger-outline small-btn" data-delete-history="${esc(x.id)}">Supprimer</button></div><div class="history-route"><span>${esc(x.fromVehicle)}<small>${x.fromLocation?' · '+esc(x.fromLocation):''}</small></span><b>→</b><span>${esc(x.toVehicle)}<small>${x.toLocation?' · '+esc(x.toLocation):''}</small></span></div><div class="item-meta">${esc(x.category||'Sans catégorie')}${x.variant?' · Variante : '+esc(x.variant):''}${x.expiry?' · Péremption conservée : '+dateFR(x.expiry):''}</div></article>`).join(''):'<div class="empty">Aucun transfert enregistré pour le moment.</div>';
 $$('[data-delete-history]').forEach(b=>b.onclick=()=>{if(confirm('Supprimer cette ligne de l’historique ? Le transfert déjà effectué ne sera pas annulé.')){state.history=state.history.filter(x=>x.id!==b.dataset.deleteHistory);save();toast('Entrée d’historique supprimée')}});
}
function render(){metrics();renderInventory();renderAlerts();renderMagasin();renderHistory()}
function bindItemActions(root){root.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEdit(b.dataset.edit));root.querySelectorAll('[data-transfer]').forEach(b=>b.onclick=()=>openTransfer(b.dataset.transfer))}
function activateTab(tab){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$$('.panel').forEach(p=>p.classList.toggle('active',p.id===tab))}
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2300)}
function openEdit(id=null){
 const i=id?state.items.find(x=>x.id===id):null;$('#dialogTitle').textContent=i?'Modifier le matériel':'Ajouter du matériel';$('#editId').value=i?.id||'';
 $('#itemName').value=i?.name||'';$('#itemVehicle').value=i?.vehicle||state.zones[0];$('#itemCategory').value=i?.category||'';$('#itemRequired').value=i?.required??0;$('#itemActual').value=i?.actual??0;$('#itemExpiry').value=i?.expiry||'';$('#itemLocation').value=i?.location||'';$('#itemNonOp').checked=!!i?.nonOperational;$('#itemDefect').value=i?.defect||'';$('#itemReported').value=i?.reportedAt||'';
 $('#deleteItemBtn').style.display=i?'inline-block':'none';$('#itemDialog').showModal();
}
function openTransfer(id){
 const i=state.items.find(x=>x.id===id);if(!i||Number(i.actual)<1){toast('Aucune quantité disponible à transférer.');return}
 $('#transferSourceId').value=i.id;$('#transferMaterialLabel').textContent=`${i.name} · ${i.vehicle} · ${i.location||'Emplacement non renseigné'} · Disponible : ${i.actual}`;
 fillSelect($('#transferDestVehicle'),ambulanceNames().filter(v=>v!==i.vehicle.split(' - ')[0]));updateTransferZones();
 $('#transferQtyModal').value=1;$('#transferQtyModal').max=i.actual;$('#transferDestLocation').value=i.location||'';$('#transferDialog').showModal();
}
$('#itemNonOp').addEventListener('change',()=>{if($('#itemNonOp').checked&&!$('#itemReported').value)$('#itemReported').value=new Date().toISOString().slice(0,10)});
$('#itemForm').addEventListener('submit',e=>{
 if(e.submitter?.value==='cancel')return;
 e.preventDefault();const id=$('#editId').value,old=state.items.find(x=>x.id===id);
 const item={...(old||{}),id:id||uid(),name:$('#itemName').value.trim(),vehicle:$('#itemVehicle').value,category:$('#itemCategory').value.trim()||'Autres',required:Math.max(0,Number($('#itemRequired').value)||0),actual:Math.max(0,Number($('#itemActual').value)||0),expiry:$('#itemExpiry').value||null,location:$('#itemLocation').value.trim(),nonOperational:$('#itemNonOp').checked,defect:$('#itemDefect').value.trim(),reportedAt:$('#itemReported').value||($('#itemNonOp').checked?new Date().toISOString().slice(0,10):''),sourceFlag:null};
 if(old)state.items[state.items.indexOf(old)]=item;else state.items.push(item);
 $('#itemDialog').close();save();initFilters();toast(old?'Matériel modifié':'Matériel ajouté');
});
$('#deleteItemBtn').onclick=()=>{const id=$('#editId').value;if(id&&confirm('Supprimer définitivement cette ligne de matériel ?')){state.items=state.items.filter(i=>i.id!==id);$('#itemDialog').close();save();initFilters();toast('Matériel supprimé')}};
$('#transferDestVehicle').onchange=updateTransferZones;
$('#transferFormModal').onsubmit=e=>{
 e.preventDefault();const src=state.items.find(i=>i.id===$('#transferSourceId').value),qty=Number($('#transferQtyModal').value),toZone=$('#transferDestZone').value;
 if(!src||!Number.isInteger(qty)||qty<1||qty>src.actual){toast('Vérifie la quantité à transférer.');return}
 if(!toZone||toZone.split(' - ')[0]===src.vehicle.split(' - ')[0]){toast('Choisis une autre ambulance.');return}
 const oldVehicle=src.vehicle,oldLocation=src.location||'',destLocation=$('#transferDestLocation').value.trim(),variant=FAMILY.map(f=>variantName(src,f)).find(Boolean)||'';
 src.actual-=qty;
 const moved={...src,id:uid(),vehicle:toZone,actual:qty,required:0,location:destLocation,sourceFlag:src.sourceFlag||null};
 state.items.push(moved);
 state.history.push({id:uid(),timestamp:nowISO(),name:familyParent(src)?.name||src.name,variant,category:src.category,quantity:qty,fromVehicle:oldVehicle,toVehicle:toZone,fromLocation:oldLocation,toLocation:destLocation,expiry:src.expiry||null});
 $('#transferDialog').close();save();initFilters();toast('Transfert enregistré et ajouté à l’historique');
};
$('#vehicleFilter').onchange=()=>{updateZoneFilter();renderInventory()};$('#zoneFilter').onchange=renderInventory;$('#searchInput').oninput=renderInventory;$('#magasinSearch').oninput=renderMagasin;$('#addItemBtn').onclick=()=>openEdit();
$$('.tab').forEach(b=>b.onclick=()=>activateTab(b.dataset.tab));
$('#clearHistoryBtn').onclick=()=>{if(confirm('Effacer tout l’historique des transferts ? Les transferts déjà effectués ne seront pas annulés.')){state.history=[];save();toast('Historique effacé')}};
$('#exportBtn').onclick=()=>{const blob=new Blob([JSON.stringify({...state,backupCreatedAt:nowISO(),formatVersion:2},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sauvegarde-inventaire-ambulance-'+new Date().toISOString().slice(0,10)+'.json';a.click();URL.revokeObjectURL(url);toast('Sauvegarde téléchargée')};
$('#importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.items)||!Array.isArray(d.history))throw new Error('format');if(confirm('Remplacer les données actuelles par cette sauvegarde ?')){state={items:d.items,zones:d.zones||seed.zones,history:d.history};save();initFilters();toast('Sauvegarde restaurée')}}catch(err){toast('Fichier de sauvegarde invalide.')}e.target.value=''};
$('#resetBtn').onclick=()=>{if(confirm('Réinitialiser l’application avec les données du fichier Excel ? Toutes les modifications et l’historique seront perdus.')){state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]};save();initFilters();toast('Inventaire initial restauré')}};
$('#themeBtn').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('inventaire-theme',document.body.classList.contains('light')?'light':'dark')};
$('#itemDialog').addEventListener('close',()=>{if(!$('#editId').value){$('#itemForm').reset()}});
(async()=>{try{seed=await loadSeed();const raw=localStorage.getItem(STORE);if(raw){const d=JSON.parse(raw);state={items:Array.isArray(d.items)?d.items:seed.items.map(x=>({...x})),zones:Array.isArray(d.zones)?d.zones:[...seed.zones],history:Array.isArray(d.history)?d.history:[]}}else state={items:seed.items.map(x=>({...x})),zones:[...seed.zones],history:[]};if(localStorage.getItem('inventaire-theme')==='light')document.body.classList.add('light');initFilters();render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});}catch(e){document.querySelector('main').innerHTML='<div class="empty">Impossible de charger les données initiales. Vérifie que le fichier inventory-seed.json est présent avec l’application.</div>';console.error(e)}})();

$('#closeTransferBtn').onclick=()=>$('#transferDialog').close();$('#cancelTransferBtn').onclick=()=>$('#transferDialog').close();
