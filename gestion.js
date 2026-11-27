/* =====================================================================
   GESTION COMMERCIALE — clients, devis & factures, paiements (dont mobile money),
   stock, comptabilité (SYSCOHADA) et fiche entreprise avec logo.
   Toute la logique sensible (numérotation, TVA, stock, écritures) s'exécute dans la base.
   ===================================================================== */
(function injectStyle(){
  const css=`
  #gHome.spaces{margin-top:18px}
  #gHome h1{font-size:clamp(1.6rem,4vw,2.3rem);font-weight:800;letter-spacing:-.02em;margin-bottom:6px}
  .gback{flex:none;border:1px solid var(--border);background:var(--surface);border-radius:999px;padding:8px 14px;font-weight:700;cursor:pointer;min-height:40px;color:var(--sub)}
  #adminNav{display:flex;gap:6px;overflow-x:auto;padding:4px 0 12px;margin-bottom:6px;border-bottom:1px solid var(--border)}
  #adminNav button{flex:none;border:1px solid var(--border);background:var(--surface);border-radius:999px;padding:8px 14px;font-weight:700;cursor:pointer;min-height:40px}
  #adminNav button[aria-selected="true"]{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
  .drawer.wide{width:min(900px,100%)}
  .lines{width:100%;border-collapse:collapse}
  .lines td,.lines th{padding:6px 4px;border-bottom:1px solid var(--border);white-space:normal;vertical-align:top}
  .lines input,.lines select{min-height:40px;padding:6px 8px}
  .lines .num{width:96px}
  .tot{display:grid;grid-template-columns:1fr auto;gap:4px 16px;max-width:320px;margin-left:auto;margin-top:10px}
  .tot b{text-align:right}
  .tot .big{font-family:var(--display);font-size:1.3rem}
  .logo-prev{max-width:180px;max-height:90px;border:1px dashed var(--border);border-radius:10px;padding:6px;background:#fff}
  .brand img{height:30px;max-width:120px;object-fit:contain;background:#fff;border-radius:6px;padding:2px}
  .right{text-align:right}
  .formgrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .formgrid label{display:grid;gap:4px;font-weight:700;font-size:.92rem}
  .formgrid .full{grid-column:1/-1}
  @media(max-width:620px){.formgrid{grid-template-columns:1fr}}`;
  const s=document.createElement("style");s.textContent=css;document.head.appendChild(s);
})();

const G={tab:"",module:"",ent:null,clients:[],produits:[],docs:[],paiements:[],mvts:[],ecr:[],
  f:{type:"",statut:"",q:"",cq:""},periode:new Date().toISOString().slice(0,7),journal:"",comptaVue:"journal"};
/* Deux modules d'activité, interconnectés (même base Supabase) mais présentés séparément :
   « Enquête » (inchangé) et « Gestion commerciale et financière ».
   Le super admin ('admin') voit les deux et a tous les droits, y compris le paramétrage sensible.
   L'« administrateur » voit aussi les deux (choix via #gHome) et fait les tâches courantes des deux modules,
   mais n'a pas accès au paramétrage verrouillé (fiche entreprise/TVA/comptes, configuration du questionnaire,
   gestion des comptes et rôles) : celui-ci reste exclusivement réservé au super admin.
   Les gestionnaires n'entrent que dans le monde qui les concerne. */
const G_TABS_ENQUETE=[["prospection","Prospection"],["questionnaire","Questionnaire"]];
const G_TABS_GESTION=[["clients","Clients"],["ventes","Devis & factures"],["stock","Stock"],["compta","Comptabilité"],["params","Entreprise"]];
const ENQUETE_TABS_BY_ROLE={
  admin:["prospection","questionnaire"],
  administrateur:["prospection"]
};
const GESTION_TABS_BY_ROLE={
  admin:["clients","ventes","stock","compta","params"],
  administrateur:["clients","ventes","stock","compta"],
  gestionnaire_commercial:["clients","ventes","stock"],
  gestionnaire_financier:["ventes","compta"]
};
const MODULE_LABEL={enquete:"Enquête",gestion:"Gestion commerciale et financière"};
const MODES={especes:"Espèces",wave:"Wave",orange_money:"Orange Money",free_money:"Free Money",virement:"Virement",cheque:"Chèque"};
const ST={brouillon:["Brouillon","wait"],emise:["Émise","warm"],partielle:["Partiellement payée","warm"],payee:["Payée","okp"],annulee:["Annulée","bad"],acceptee:["Acceptée","okp"],refusee:["Refusée","bad"]};
const COMPTES={"411":"Clients","4431":"État, TVA facturée","521":"Banques","552":"Monnaie électronique (mobile money)","571":"Caisse","701":"Ventes de marchandises","702":"Ventes de produits finis"};
const money=n=>fmt(n)+" FCFA";
const dfr=d=>d?new Date(d+"T12:00:00").toLocaleDateString("fr-FR"):"—";
const addDays=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)};
async function gq(p){const {data,error}=await p;if(error){toast("Erreur : "+error.message);throw error}return data}
const clientOf=id=>G.clients.find(c=>c.id===id);

/* ---------- chargements ---------- */
async function loadEnt(){G.ent=await gq(SB.from("entreprise").select("*").eq("id",1).single());LS.set("ent",G.ent);gBrand()}
async function loadClients(){G.clients=await gq(SB.from("clients").select("*").order("nom"))}
async function loadProduits(){G.produits=await gq(SB.from("produits").select("*").order("designation"))}
async function loadDocs(){G.docs=await gq(SB.from("factures").select("*").order("created_at",{ascending:false}).limit(2000))}
async function loadPaiements(){G.paiements=await gq(SB.from("paiements").select("*").order("date",{ascending:false}).limit(5000))}
async function loadMvts(){G.mvts=await gq(SB.from("mouvements_stock").select("*").order("created_at",{ascending:false}).limit(1000))}
async function loadEcr(){const [y,m]=G.periode.split("-").map(Number);const start=`${y}-${String(m).padStart(2,"0")}-01`;const e=new Date(y,m,1);const end=`${e.getFullYear()}-${String(e.getMonth()+1).padStart(2,"0")}-01`;
  G.ecr=await gq(SB.from("ecritures").select("*").gte("date",start).lt("date",end).order("date").order("id"))}

function gBrand(){
  const b=document.querySelector(".brand");if(!b||!G.ent)return;
  if(G.ent.logo_url){b.innerHTML=`<img src="${esc(G.ent.logo_url)}" alt="">${esc(G.ent.nom||"Collecte Alvéoles")}`}
  else if(G.ent.nom&&G.ent.nom!=="Mon entreprise"){const svg=b.querySelector("svg");b.innerHTML="";if(svg)b.appendChild(svg);b.append(" "+G.ent.nom)}
}

/* ---------- navigation de l'espace administrateur ---------- */
function showAdmin(){
  const role=STATE.profile.role, canEnquete=role==="admin"||role==="administrateur";
  const home=$("#gHome"), nav=$("#adminNav");

  // Page d'accueil : deux boutons principaux « Enquête » / « Gestion commerciale et financière ».
  // Seul le super admin a accès aux deux mondes et choisit ici ; les gestionnaires entrent directement dans le leur.
  if(canEnquete&&!G.module){
    $("#vDash").hidden=true;$("#vGestion").hidden=true;nav.hidden=true;
    home.hidden=false;home.className="spaces";
    home.innerHTML=`
      <button class="space" data-gm="enquete"><h2>Enquête</h2><span>Prospection terrain, carte des fermes recensées, suivi des enquêteurs et superviseurs.</span><span class="who">Collecte et qualité des données</span></button>
      <button class="space" data-gm="gestion"><h2>Gestion commerciale et financière</h2><span>Clients, devis &amp; factures, stock, paiements et comptabilité.</span><span class="who">Pilotage commercial et financier</span></button>`;
    home.querySelectorAll("[data-gm]").forEach(b=>b.onclick=()=>{G.module=b.dataset.gm;G.tab="";showAdmin()});
    return;
  }
  home.hidden=true;
  if(!G.module)G.module="gestion"; // gestionnaires : pas de choix, un seul monde les concerne

  const gestionTabs=G_TABS_GESTION.filter(([k])=>(GESTION_TABS_BY_ROLE[role]||GESTION_TABS_BY_ROLE.admin).includes(k));
  const enqueteTabs=G_TABS_ENQUETE.filter(([k])=>(ENQUETE_TABS_BY_ROLE[role]||ENQUETE_TABS_BY_ROLE.admin).includes(k));
  const tabs=G.module==="enquete"?enqueteTabs:gestionTabs;
  if(!tabs.some(([k])=>k===G.tab))G.tab=tabs[0][0];

  nav.hidden=false;
  nav.innerHTML=(canEnquete?`<button class="gback" data-gm="home" title="Changer de module">← Accueil</button>`:"")
    +tabs.map(([k,l])=>`<button role="tab" aria-selected="${k===G.tab}" data-gt="${k}">${l}</button>`).join("");
  if(canEnquete)nav.querySelector("[data-gm]").onclick=()=>{G.module="";showAdmin()};
  nav.querySelectorAll("[data-gt]").forEach(b=>b.onclick=()=>{G.tab=b.dataset.gt;showAdmin()});
  if(!G.ent)loadEnt().catch(()=>{});
  if(G.tab==="prospection"){$("#vGestion").hidden=true;$("#vDash").hidden=false;watchFiches();watchPositions();renderDash();return}
  $("#vDash").hidden=true;$("#vGestion").hidden=false;gRender();
}
async function gRender(){
  const box=$("#vGestion");box.innerHTML=`<div class="muted" style="padding:20px 0">Chargement…</div>`;
  try{
    if(G.tab==="clients"){await Promise.all([loadClients(),loadDocs()]);renderClients()}
    if(G.tab==="ventes"){await Promise.all([loadClients(),loadProduits(),loadDocs(),loadEnt()]);renderVentes()}
    if(G.tab==="stock"){await Promise.all([loadProduits(),loadMvts()]);renderStock()}
    if(G.tab==="compta"){await Promise.all([loadEcr(),loadDocs(),loadPaiements()]);renderCompta()}
    if(G.tab==="params"){await loadEnt();renderParams()}
    if(G.tab==="questionnaire"){await Promise.all([loadQ(),loadEnt()]);renderQEditor()}
  }catch(e){box.innerHTML=`<div class="panel lock"><h2>Chargement impossible</h2><p class="muted">Vérifiez la connexion puis réessayez.</p><button class="btn" onclick="gRender()">Réessayer</button></div>`}
}
function openD(html,wide){const d=$("#drawer");d.classList.toggle("wide",!!wide);d.innerHTML=html;$("#scrim").hidden=false;d.hidden=false;d.scrollTop=0;const c=d.querySelector("[data-close]");if(c)c.onclick=closeDrawer}
const head=(t,sub)=>`<div class="row" style="justify-content:space-between;align-items:start"><div><h2 id="drTitle">${t}</h2>${sub?`<div class="muted">${sub}</div>`:""}</div><button class="btn small" data-close>Fermer</button></div>`;

/* =====================================================================
   CLIENTS
   ===================================================================== */
function clientStats(id){const d=G.docs.filter(x=>x.client_id===id&&x.type==="facture"&&!["brouillon","annulee"].includes(x.statut));
  return {ca:d.reduce((s,x)=>s+ +x.total_ttc,0),du:d.reduce((s,x)=>s+(+x.total_ttc- +x.paye),0),last:d.map(x=>x.date).sort().pop()}}
function renderClients(){
  const q=G.f.cq.toLowerCase();
  const L=G.clients.filter(c=>!q||[c.nom,c.contact,c.telephone,c.commune].join(" ").toLowerCase().includes(q));
  const tot=G.clients.map(c=>clientStats(c.id));
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Clients</h1><div class="muted">${G.clients.length} client${G.clients.length>1?"s":""} · ${money(tot.reduce((s,x)=>s+x.du,0))} à encaisser</div></div>
     <div class="row"><button class="btn small" id="cImport">Importer des prospects</button><button class="btn small primary" id="cNew">Nouveau client</button></div></div>
   <input type="search" id="cQ" placeholder="Rechercher un client, un contact, une commune…" value="${esc(G.f.cq)}" style="margin-bottom:12px" aria-label="Rechercher un client">
   <div class="panel"><div class="scroll"><table><thead><tr><th>Client</th><th>Contact</th><th>Téléphone</th><th>Commune</th><th class="right">Facturé</th><th class="right">Reste dû</th><th>Dernière facture</th></tr></thead>
   <tbody>${L.map(c=>{const s=clientStats(c.id);return `<tr data-c="${c.id}" tabindex="0"><td><b>${esc(c.nom)}</b>${c.statut==="inactif"?' <span class="pill bad">Inactif</span>':""}${c.fiche_id?' <span class="pill okp">Prospection</span>':""}</td><td>${esc(c.contact||"—")}</td><td>${esc(c.telephone||"—")}</td><td>${esc(c.commune||"—")}</td><td class="right">${fmt(s.ca)}</td><td class="right">${s.du>0?`<b style="color:var(--hot)">${fmt(s.du)}</b>`:"0"}</td><td>${dfr(s.last)}</td></tr>`}).join("")||`<tr><td colspan="7" class="muted">Aucun client. Créez-en un ou importez vos meilleurs prospects.</td></tr>`}</tbody></table></div></div>`;
  $("#cQ").oninput=e=>{G.f.cq=e.target.value;const p=e.target.selectionStart;renderClients();const i=$("#cQ");i.focus();i.setSelectionRange(p,p)};
  $("#cNew").onclick=()=>clientForm(null);
  $("#cImport").onclick=importProspects;
  document.querySelectorAll("[data-c]").forEach(r=>{r.onclick=()=>clientForm(clientOf(r.dataset.c));r.onkeydown=e=>{if(e.key==="Enter")r.click()}});
}
function clientForm(c){
  const v=c||{statut:"actif"};const docs=c?G.docs.filter(d=>d.client_id===c.id):[];
  const fld=(k,l,t="text",full)=>`<label class="${full?"full":""}">${l}<input type="${t}" data-k="${k}" value="${esc(v[k])}"></label>`;
  openD(`${head(c?esc(c.nom):"Nouveau client",c&&c.fiche_id?"Issu de la prospection terrain":"")}
    <div class="formgrid" style="margin-top:12px">
      ${fld("nom","Nom de l'entreprise ou de la ferme *","text",true)}${fld("contact","Personne à contacter")}${fld("telephone","Téléphone","tel")}
      ${fld("whatsapp","WhatsApp","tel")}${fld("email","E-mail","email")}${fld("adresse","Adresse","text",true)}
      <label>Région<select data-k="region"><option value=""></option>${Object.keys(REGIONS).map(r=>`<option ${r===v.region?"selected":""}>${r}</option>`).join("")}</select></label>
      ${fld("commune","Commune")}${fld("ninea","NINEA")}
      <label>Statut<select data-k="statut"><option value="actif" ${v.statut!=="inactif"?"selected":""}>Actif</option><option value="inactif" ${v.statut==="inactif"?"selected":""}>Inactif</option></select></label>
      <label class="full">Notes<textarea data-k="notes" style="min-height:80px">${esc(v.notes)}</textarea></label>
    </div>
    <div class="row" style="margin-top:12px"><button class="btn primary" id="cSave">Enregistrer</button>
      ${c?`<button class="btn" data-newdoc="devis">Nouveau devis</button><button class="btn" data-newdoc="facture">Nouvelle facture</button>${c.whatsapp||c.telephone?`<a class="btn wa" target="_blank" rel="noopener" href="${waLink(c.whatsapp||c.telephone,`Bonjour ${c.contact||c.nom}, `)}">WhatsApp</a>`:""}`:""}</div>
    ${c?`<h3>Historique</h3>${docs.length?`<div class="scroll"><table><thead><tr><th>Document</th><th>Date</th><th class="right">TTC</th><th>Statut</th></tr></thead><tbody>${docs.map(d=>`<tr data-doc="${d.id}"><td>${d.type==="devis"?"Devis":"Facture"} ${esc(d.numero||"(brouillon)")}</td><td>${dfr(d.date)}</td><td class="right">${fmt(d.total_ttc)}</td><td><span class="pill ${ST[d.statut][1]}">${ST[d.statut][0]}</span></td></tr>`).join("")}</tbody></table></div>`:`<p class="muted">Aucun devis ni facture.</p>`}`:""}`);
  $("#cSave").onclick=async()=>{
    const o={};document.querySelectorAll("#drawer [data-k]").forEach(i=>o[i.dataset.k]=i.value.trim()||null);
    if(!o.nom)return toast("Le nom du client est obligatoire.");o.statut=o.statut||"actif";
    ["telephone","whatsapp"].forEach(k=>{if(o[k])o[k]=normPhone(o[k])});
    try{if(c)await gq(SB.from("clients").update(o).eq("id",c.id));else await gq(SB.from("clients").insert(o));toast("Client enregistré.");closeDrawer();await loadClients();renderClients()}catch(e){}
  };
  document.querySelectorAll("#drawer [data-newdoc]").forEach(b=>b.onclick=()=>{G.tab="ventes";showAdmin();setTimeout(()=>docEditor(null,b.dataset.newdoc,c.id),400)});
  document.querySelectorAll("#drawer [data-doc]").forEach(r=>r.onclick=()=>{G.tab="ventes";showAdmin();setTimeout(()=>{const d=G.docs.find(x=>x.id===r.dataset.doc);if(d)docEditor(d)},400)});
}
function clientFromFiche(f){
  const tel=f.dec_tel||f.interviewe_tel||f.tel_expl||null;
  return {nom:f.nom_expl,contact:f.dec_nom||f.interviewe_nom||null,telephone:tel,whatsapp:f.whatsapp||tel,email:f.email||null,
    adresse:[f.localite,f.repere].filter(Boolean).join(", ")||null,region:f.region||null,departement:f.departement||null,
    commune:f.commune==="Autre"?(f.commune_autre||null):(f.commune||null),fiche_id:f.id,statut:"actif",
    notes:[`Prospect ${f.classe||""} (score ${f.score??"—"}/100)`,f.alv_mois?`${f.alv_mois} alvéoles/mois`:"",f.fournisseur?`Fournisseur actuel : ${f.fournisseur}`:"",f.prix?`Prix payé : ${f.prix} FCFA`:""].filter(Boolean).join(" · ")};
}
async function gFromFiche(f){
  try{await loadClients();const ex=G.clients.find(c=>c.fiche_id===f.id);if(ex){toast("Ce prospect est déjà client.");return}
    await gq(SB.from("clients").insert(clientFromFiche(f)));toast(`${f.nom_expl} ajouté aux clients.`);closeDrawer()}catch(e){}
}
async function importProspects(){
  if(!STATE.fiches.length){watchFiches();toast("Chargement des fiches de prospection…");setTimeout(importProspects,1500);return}
  const done=new Set(G.clients.map(c=>c.fiche_id).filter(Boolean));
  const L=STATE.fiches.filter(f=>!done.has(f.id)).sort((a,b)=>(b.score||0)-(a.score||0));
  openD(`${head("Importer des prospects","Les fiches cochées deviennent des clients, avec leurs coordonnées et un résumé de l'entretien.")}
    <div class="row" style="margin:10px 0"><button class="btn small" id="iHot">Cocher les prospects chauds</button><button class="btn small primary" id="iGo">Importer la sélection</button></div>
    ${L.length?L.map(f=>`<label class="item" style="cursor:pointer"><span class="row" style="gap:10px"><input type="checkbox" value="${esc(f.id)}" data-cl="${f.classe}" style="width:20px;height:20px"><span><b>${esc(f.nom_expl)}</b><span class="muted" style="display:block;font-size:.85rem">${esc([f.commune,f.region].filter(Boolean).join(", "))} · ${fmt(num(f.alv_mois))} alvéoles/mois</span></span></span><span class="pill ${classeCss(f.classe)}">${f.score}</span></label>`).join(""):`<p class="muted">Toutes les fiches sont déjà importées.</p>`}`);
  if(!L.length)return;
  $("#iHot").onclick=()=>document.querySelectorAll('#drawer input[data-cl="Chaud"]').forEach(i=>i.checked=true);
  $("#iGo").onclick=async()=>{const ids=[...document.querySelectorAll("#drawer input:checked")].map(i=>i.value);if(!ids.length)return toast("Cochez au moins une fiche.");
    try{await gq(SB.from("clients").insert(ids.map(id=>clientFromFiche(STATE.fiches.find(f=>f.id===id)))));toast(`${ids.length} client(s) importé(s).`);closeDrawer();await loadClients();renderClients()}catch(e){}};
}

/* =====================================================================
   DEVIS & FACTURES
   ===================================================================== */
function totals(lignes){const tva=+(G.ent?.tva??18);let ht=0,tv=0;lignes.forEach(l=>{const q=num(l.quantite)||0,p=num(l.prix_ht)||0,x=Math.round(q*p);ht+=x;if(l.soumis_tva!==false)tv+=Math.round(x*tva/100)});return {ht,tv,ttc:ht+tv}}
function renderVentes(){
  const q=G.f.q.toLowerCase(),today0=today();
  const L=G.docs.filter(d=>(!G.f.type||d.type===G.f.type)&&(!G.f.statut||d.statut===G.f.statut)&&(!q||[(d.numero||""),clientOf(d.client_id)?.nom||""].join(" ").toLowerCase().includes(q)));
  const mois=today0.slice(0,7),F=G.docs.filter(d=>d.type==="facture"&&!["brouillon","annulee"].includes(d.statut));
  const factMois=F.filter(d=>d.date.slice(0,7)===mois).reduce((s,d)=>s+ +d.total_ttc,0);
  const reste=F.reduce((s,d)=>s+(+d.total_ttc- +d.paye),0);
  const retard=F.filter(d=>+d.paye< +d.total_ttc&&d.echeance&&d.echeance<today0);
  const devisOuverts=G.docs.filter(d=>d.type==="devis"&&d.statut==="emise");
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Devis & factures</h1><div class="muted">TVA ${G.ent?.tva??18} % · numérotation automatique</div></div>
     <div class="row"><button class="btn small" id="vDevis">Nouveau devis</button><button class="btn small primary" id="vFact">Nouvelle facture</button></div></div>
   <div class="kpis">
     <div class="kpi lead"><div class="l">Facturé ce mois (TTC)</div><div class="v">${fmt(factMois)}</div><div class="l">FCFA</div></div>
     <div class="kpi"><div class="l">Reste à encaisser</div><div class="v">${fmt(reste)}</div><div class="l">FCFA</div></div>
     <div class="kpi"><div class="l">Factures en retard</div><div class="v" style="${retard.length?"color:var(--hot)":""}">${retard.length}</div><div class="l">${fmt(retard.reduce((s,d)=>s+(+d.total_ttc- +d.paye),0))} FCFA</div></div>
     <div class="kpi"><div class="l">Devis en attente</div><div class="v">${devisOuverts.length}</div><div class="l">${fmt(devisOuverts.reduce((s,d)=>s+ +d.total_ttc,0))} FCFA</div></div>
     <div class="kpi"><div class="l">Brouillons</div><div class="v">${G.docs.filter(d=>d.statut==="brouillon").length}</div></div>
   </div>
   <div class="filters" style="grid-template-columns:2fr 1fr 1fr">
     <input type="search" id="vQ" placeholder="Numéro ou client…" value="${esc(G.f.q)}" aria-label="Rechercher">
     <select id="vType" aria-label="Type"><option value="">Devis et factures</option><option value="devis" ${G.f.type==="devis"?"selected":""}>Devis</option><option value="facture" ${G.f.type==="facture"?"selected":""}>Factures</option></select>
     <select id="vSt" aria-label="Statut"><option value="">Tous les statuts</option>${Object.entries(ST).map(([k,[l]])=>`<option value="${k}" ${G.f.statut===k?"selected":""}>${l}</option>`).join("")}</select>
   </div>
   <div class="panel"><div class="scroll"><table><thead><tr><th>Numéro</th><th>Client</th><th>Date</th><th>Échéance</th><th class="right">TTC</th><th class="right">Reste</th><th>Statut</th></tr></thead>
   <tbody>${L.map(d=>{const late=d.type==="facture"&&d.echeance&&d.echeance<today0&&["emise","partielle"].includes(d.statut);
     return `<tr data-d="${d.id}" tabindex="0"><td><b>${d.type==="devis"?"Devis":"Facture"} ${esc(d.numero||"—")}</b></td><td>${esc(clientOf(d.client_id)?.nom||"—")}</td><td>${dfr(d.date)}</td><td class="${late?"late":""}">${dfr(d.echeance)}</td><td class="right">${fmt(d.total_ttc)}</td><td class="right">${d.type==="facture"&&!["brouillon","annulee"].includes(d.statut)?fmt(d.total_ttc-d.paye):"—"}</td><td><span class="pill ${ST[d.statut][1]}">${ST[d.statut][0]}</span></td></tr>`}).join("")||`<tr><td colspan="7" class="muted">Aucun document.</td></tr>`}</tbody></table></div></div>`;
  $("#vQ").oninput=e=>{G.f.q=e.target.value;const p=e.target.selectionStart;renderVentes();const i=$("#vQ");i.focus();i.setSelectionRange(p,p)};
  $("#vType").onchange=e=>{G.f.type=e.target.value;renderVentes()};$("#vSt").onchange=e=>{G.f.statut=e.target.value;renderVentes()};
  $("#vDevis").onclick=()=>docEditor(null,"devis");$("#vFact").onclick=()=>docEditor(null,"facture");
  document.querySelectorAll("[data-d]").forEach(r=>{r.onclick=()=>docEditor(G.docs.find(d=>d.id===r.dataset.d));r.onkeydown=e=>{if(e.key==="Enter")r.click()}});
}
function docEditor(doc,type,clientId){
  if(doc&&doc.statut!=="brouillon")return docView(doc);
  const D=doc?{...doc,lignes:JSON.parse(JSON.stringify(doc.lignes||[]))}:{type,client_id:clientId||"",date:today(),echeance:addDays(30),lignes:[],notes:""};
  if(!D.lignes.length)D.lignes.push({produit_id:"",designation:"",unite:"unité",quantite:1,prix_ht:0,soumis_tva:true});
  const T=D.type==="devis"?"devis":"facture";
  const draw=()=>{const t=totals(D.lignes);
    openD(`${head(`${D.type==="devis"?"Devis":"Facture"} — brouillon`,"Modifiable jusqu'à l'émission. Le numéro définitif est attribué à l'émission.")}
    <div class="formgrid" style="margin-top:12px">
      <label class="full">Client *<select id="eCli"><option value="">Choisir un client…</option>${G.clients.filter(c=>c.statut!=="inactif"||c.id===D.client_id).map(c=>`<option value="${c.id}" ${c.id===D.client_id?"selected":""}>${esc(c.nom)}</option>`).join("")}</select></label>
      <label>Date<input type="date" id="eDate" value="${esc(D.date)}"></label>
      <label>${D.type==="devis"?"Valable jusqu'au":"Échéance de paiement"}<input type="date" id="eEch" value="${esc(D.echeance||"")}"></label>
    </div>
    <h3>Lignes</h3>
    <div class="scroll"><table class="lines"><thead><tr><th>Article</th><th>Désignation</th><th>Qté</th><th>Prix unitaire HT</th><th>TVA</th><th class="right">Total HT</th><th></th></tr></thead><tbody>
    ${D.lignes.map((l,i)=>`<tr><td><select data-i="${i}" data-f="produit_id" aria-label="Article"><option value="">Ligne libre</option>${G.produits.filter(p=>p.actif||p.id===l.produit_id).map(p=>`<option value="${p.id}" ${p.id===l.produit_id?"selected":""}>${esc(p.reference?p.reference+" · ":"")}${esc(p.designation)}</option>`).join("")}</select></td>
      <td><input data-i="${i}" data-f="designation" value="${esc(l.designation)}" aria-label="Désignation"></td>
      <td><input class="num" type="number" min="0" data-i="${i}" data-f="quantite" value="${esc(l.quantite)}" aria-label="Quantité"></td>
      <td><input class="num" type="number" min="0" data-i="${i}" data-f="prix_ht" value="${esc(l.prix_ht)}" aria-label="Prix HT"></td>
      <td><input type="checkbox" data-i="${i}" data-f="soumis_tva" ${l.soumis_tva!==false?"checked":""} aria-label="Soumis à TVA" style="width:20px;height:20px"></td>
      <td class="right" data-lt="${i}">${fmt(Math.round((num(l.quantite)||0)*(num(l.prix_ht)||0)))}</td>
      <td><button class="btn small ghost" data-rm="${i}" aria-label="Supprimer la ligne">✕</button></td></tr>`).join("")}</tbody></table></div>
    <button class="btn small" id="eAdd" style="margin-top:8px">Ajouter une ligne</button>
    <div class="tot" id="eTot"><span>Total HT</span><b>${money(t.ht)}</b><span>TVA ${G.ent?.tva??18} %</span><b>${money(t.tv)}</b><span class="big">Total TTC</span><b class="big">${money(t.ttc)}</b></div>
    <label style="display:block;margin-top:12px;font-weight:700">Notes (visibles sur le document)<textarea id="eNotes" style="min-height:70px">${esc(D.notes)}</textarea></label>
    <div class="row" style="margin-top:14px"><button class="btn" id="eSave">Enregistrer le brouillon</button><button class="btn yolk" id="eEmit">Émettre ${T==="devis"?"le devis":"la facture"}</button>
      <button class="btn ghost" id="ePrev">Aperçu</button>${doc?`<button class="btn ghost" id="eDel" style="margin-left:auto;color:var(--hot)">Supprimer le brouillon</button>`:""}</div>`,true);
    const sync=()=>{D.client_id=$("#eCli").value;D.date=$("#eDate").value;D.echeance=$("#eEch").value||null;D.notes=$("#eNotes").value};
    document.querySelectorAll("#drawer [data-f]").forEach(el=>{
      const i=+el.dataset.i,f=el.dataset.f;
      el.oninput=el.onchange=()=>{
        const l=D.lignes[i];
        if(f==="soumis_tva")l.soumis_tva=el.checked;else l[f]=el.value;
        if(f==="produit_id"&&el.type!=="checkbox"&&el.tagName==="SELECT"){const p=G.produits.find(x=>x.id===el.value);if(p){l.designation=p.designation;l.prix_ht=p.prix_ht;l.unite=p.unite;l.soumis_tva=p.soumis_tva}sync();draw();return}
        const t=totals(D.lignes);$(`[data-lt="${i}"]`).textContent=fmt(Math.round((num(l.quantite)||0)*(num(l.prix_ht)||0)));
        $("#eTot").innerHTML=`<span>Total HT</span><b>${money(t.ht)}</b><span>TVA ${G.ent?.tva??18} %</span><b>${money(t.tv)}</b><span class="big">Total TTC</span><b class="big">${money(t.ttc)}</b>`;
      }});
    document.querySelectorAll("#drawer [data-rm]").forEach(b=>b.onclick=()=>{sync();D.lignes.splice(+b.dataset.rm,1);if(!D.lignes.length)D.lignes.push({produit_id:"",designation:"",unite:"unité",quantite:1,prix_ht:0,soumis_tva:true});draw()});
    $("#eAdd").onclick=()=>{sync();D.lignes.push({produit_id:"",designation:"",unite:"unité",quantite:1,prix_ht:0,soumis_tva:true});draw()};
    const clean=()=>D.lignes.filter(l=>(l.designation||"").trim()).map(l=>({produit_id:l.produit_id||"",designation:l.designation.trim(),unite:l.unite||"unité",quantite:num(l.quantite)||0,prix_ht:num(l.prix_ht)||0,soumis_tva:l.soumis_tva!==false}));
    const save=async()=>{sync();const L=clean();const t=totals(L);
      const row={type:D.type,client_id:D.client_id||null,date:D.date,echeance:D.echeance,lignes:L,notes:D.notes||null,total_ht:t.ht,total_tva:t.tv,total_ttc:t.ttc,updated_at:new Date().toISOString()};
      if(D.id)await gq(SB.from("factures").update(row).eq("id",D.id));else{const r=await gq(SB.from("factures").insert(row).select("id").single());D.id=r.id}
      return L};
    $("#eSave").onclick=async()=>{try{await save();toast("Brouillon enregistré.");closeDrawer();await loadDocs();renderVentes()}catch(e){}};
    $("#ePrev").onclick=()=>{sync();printDoc({...D,lignes:clean(),numero:"APERÇU",statut:"brouillon",...(()=>{const t=totals(clean());return {total_ht:t.ht,total_tva:t.tv,total_ttc:t.ttc,paye:0}})()})};
    $("#eEmit").onclick=async()=>{sync();const L=clean();
      if(!D.client_id)return toast("Choisissez un client.");
      if(!L.length||L.some(l=>l.quantite<=0))return toast("Chaque ligne doit avoir une désignation et une quantité.");
      if(!confirm(`Émettre ${T==="devis"?"ce devis":"cette facture"} ? Le numéro sera définitif et le document ne pourra plus être modifié${T==="facture"?" (le stock sera mis à jour et les écritures comptables créées)":""}.`))return;
      try{await save();const {data,error}=await SB.rpc("emettre_document",{p_id:D.id});if(error)return toast("Échec : "+error.message);
        toast(`${T==="devis"?"Devis":"Facture"} ${data} émis${T==="facture"?"e":""}.`);await loadDocs();renderVentes();const d=G.docs.find(x=>x.id===D.id);if(d)docView(d)}catch(e){}};
    if($("#eDel"))$("#eDel").onclick=async()=>{if(!confirm("Supprimer ce brouillon ?"))return;try{await gq(SB.from("factures").delete().eq("id",D.id));closeDrawer();await loadDocs();renderVentes()}catch(e){}};
  };
  if(!G.clients.length)toast("Créez d'abord un client dans l'onglet Clients.");
  draw();
}
async function docView(d){
  const c=clientOf(d.client_id)||{},isF=d.type==="facture",reste=+d.total_ttc- +d.paye;
  let pays=[];if(isF){try{pays=await gq(SB.from("paiements").select("*").eq("facture_id",d.id).order("date"))}catch(e){}}
  const tel=c.whatsapp||c.telephone;
  openD(`${head(`${isF?"Facture":"Devis"} ${esc(d.numero)}`,`${esc(c.nom||"")} · ${dfr(d.date)} · <span class="pill ${ST[d.statut][1]}">${ST[d.statut][0]}</span>`)}
    <div class="kpis" style="grid-template-columns:repeat(3,1fr);margin-top:12px">
      <div class="kpi"><div class="l">Total TTC</div><div class="v" style="font-size:1.4rem">${fmt(d.total_ttc)}</div></div>
      ${isF?`<div class="kpi"><div class="l">Payé</div><div class="v" style="font-size:1.4rem">${fmt(d.paye)}</div></div><div class="kpi"><div class="l">Reste à payer</div><div class="v" style="font-size:1.4rem;${reste>0?"color:var(--hot)":""}">${fmt(reste)}</div></div>`
       :`<div class="kpi"><div class="l">Valable jusqu'au</div><div class="v" style="font-size:1.2rem">${dfr(d.echeance)}</div></div><div class="kpi"><div class="l">Lignes</div><div class="v" style="font-size:1.4rem">${d.lignes.length}</div></div>`}
    </div>
    <div class="row" style="margin:12px 0"><button class="btn primary" id="dPdf">Télécharger PDF</button><button class="btn" id="dDocx">Télécharger Word</button><button class="btn" id="dPrint">Imprimer</button>
      ${tel?`<a class="btn wa" id="dWa" target="_blank" rel="noopener" href="${waLink(tel,docMessage(d,c))}">Envoyer par WhatsApp</a>`:""}
      ${isF&&["emise","partielle"].includes(d.statut)?`<button class="btn yolk" id="dPay">Enregistrer un paiement</button>`:""}
      ${!isF&&["emise","acceptee"].includes(d.statut)?`<button class="btn yolk" id="dConv">Transformer en facture</button>`:""}
      ${!isF&&d.statut==="emise"?`<button class="btn" id="dRef">Marquer refusé</button>`:""}
      ${(["emise","acceptee","refusee"].includes(d.statut)&&+d.paye===0)?`<button class="btn ghost" id="dAnn" style="color:var(--hot)">Annuler</button>`:""}</div>
    ${tel?`<p class="muted" style="font-size:.85rem;margin-top:0">WhatsApp ne permet pas de joindre un fichier automatiquement : téléchargez le PDF, puis joignez-le dans la conversation.</p>`:""}
    <div id="payForm"></div>
    <h3>Détail</h3>
    <div class="scroll"><table><thead><tr><th>Désignation</th><th class="right">Qté</th><th class="right">PU HT</th><th class="right">Total HT</th></tr></thead><tbody>
    ${d.lignes.map(l=>`<tr style="cursor:default"><td>${esc(l.designation)}${l.soumis_tva===false?' <span class="muted">(sans TVA)</span>':""}</td><td class="right">${fmt(l.quantite)}</td><td class="right">${fmt(l.prix_ht)}</td><td class="right">${fmt(Math.round(l.quantite*l.prix_ht))}</td></tr>`).join("")}</tbody></table></div>
    <div class="tot"><span>Total HT</span><b>${money(d.total_ht)}</b><span>TVA</span><b>${money(d.total_tva)}</b><span class="big">Total TTC</span><b class="big">${money(d.total_ttc)}</b></div>
    ${isF?`<h3>Paiements</h3>${pays.length?pays.map(p=>`<div class="relance"><div><b>${money(p.montant)}</b><div class="muted" style="font-size:.85rem">${dfr(p.date)} · ${MODES[p.mode]}${p.reference?" · réf. "+esc(p.reference):""}</div></div></div>`).join(""):`<p class="muted">Aucun paiement enregistré.</p>`}`:""}
    ${d.notes?`<h3>Notes</h3><p style="white-space:pre-wrap">${esc(d.notes)}</p>`:""}`,true);
  $("#dPrint").onclick=()=>printDoc(d);
  const dl=async(id,act)=>{const b=$(id),t=b.textContent;b.disabled=true;b.textContent="Préparation…";try{await printDoc(d,act)}catch(e){toast("Échec du téléchargement : "+(e.message||e))}b.disabled=false;b.textContent=t};
  $("#dPdf").onclick=()=>dl("#dPdf","pdf");$("#dDocx").onclick=()=>dl("#dDocx","docx");
  if($("#dPay"))$("#dPay").onclick=()=>{$("#payForm").innerHTML=`<div class="panel" style="background:var(--bg)"><div class="formgrid">
      <label>Montant (FCFA)<input type="number" id="pM" value="${reste}" min="1" max="${reste}"></label>
      <label>Mode de paiement<select id="pMode">${Object.entries(MODES).map(([k,l])=>`<option value="${k}" ${k==="wave"?"selected":""}>${l}</option>`).join("")}</select></label>
      <label>Référence de la transaction<input type="text" id="pRef" placeholder="ex. identifiant Wave ou Orange Money"></label>
      <label>Date<input type="date" id="pDate" value="${today()}"></label></div>
      <div class="row" style="margin-top:10px"><button class="btn primary" id="pGo">Valider le paiement</button></div></div>`;
    $("#pGo").onclick=async()=>{const m=num($("#pM").value);if(!m||m<=0)return toast("Montant invalide.");
      const {error}=await SB.rpc("enregistrer_paiement",{p_facture:d.id,p_montant:m,p_mode:$("#pMode").value,p_reference:$("#pRef").value.trim()||null,p_date:$("#pDate").value||today()});
      if(error)return toast("Échec : "+error.message);toast("Paiement enregistré.");await loadDocs();renderVentes();docView(G.docs.find(x=>x.id===d.id))}};
  if($("#dConv"))$("#dConv").onclick=async()=>{const {data,error}=await SB.rpc("devis_en_facture",{p_devis:d.id});if(error)return toast("Échec : "+error.message);
    toast("Facture brouillon créée à partir du devis.");await loadDocs();renderVentes();docEditor(G.docs.find(x=>x.id===data))};
  if($("#dRef"))$("#dRef").onclick=async()=>{const {error}=await SB.rpc("statut_devis",{p_devis:d.id,p_statut:"refusee"});if(error)return toast("Échec : "+error.message);await loadDocs();renderVentes();closeDrawer()};
  if($("#dAnn"))$("#dAnn").onclick=async()=>{const m=prompt("Motif de l'annulation :");if(!m)return;
    const {error}=await SB.rpc("annuler_facture",{p_facture:d.id,p_motif:m});if(error)return toast("Échec : "+error.message);
    toast("Document annulé"+(isF?" : écritures contre-passées et stock rétabli.":"."));await loadDocs();renderVentes();closeDrawer()};
}
function docMessage(d,c){
  const e=G.ent||{},isF=d.type==="facture",reste=+d.total_ttc- +d.paye;
  let m=`Bonjour ${c.contact||c.nom},\n\n${isF?"Voici votre facture":"Voici notre devis"} N° ${d.numero} du ${dfr(d.date)}, d'un montant de ${money(d.total_ttc)}${isF&&+d.paye>0?` (reste à payer : ${money(reste)})`:""}.`;
  if(isF&&reste>0){const p=[];if(e.wave_lien)p.push(`• Wave : ${e.wave_lien}`);if(e.om_numero)p.push(`• Orange Money : ${e.om_numero}`);
    if(p.length)m+=`\n\nPaiement par mobile money :\n${p.join("\n")}\nMerci d'indiquer « ${d.numero} » en référence.`;
    if(d.echeance)m+=`\nÉchéance : ${dfr(d.echeance)}.`}
  if(!isF&&d.echeance)m+=`\nCe devis est valable jusqu'au ${dfr(d.echeance)}.`;
  return m+`\n\n${e.nom||""}${e.telephone?" · "+e.telephone:""}`;
}

/* ---------- montant en lettres ---------- */
function enLettres(n){
  n=Math.round(Math.abs(n));if(n===0)return "zéro";
  const U=["","un","deux","trois","quatre","cinq","six","sept","huit","neuf","dix","onze","douze","treize","quatorze","quinze","seize","dix-sept","dix-huit","dix-neuf"];
  const D=["","dix","vingt","trente","quarante","cinquante","soixante","soixante","quatre-vingt","quatre-vingt"];
  const cent=x=>{let s="";const c=Math.floor(x/100),r=x%100;
    if(c)s=(c>1?U[c]+" cent":"cent")+(r===0&&c>1?"s":"");
    if(r){let t;if(r<20)t=U[r];else{const d=Math.floor(r/10),u=r%10;
      if(d===7||d===9)t=D[d]+(d===7&&u===1?" et ":"-")+U[10+u];
      else t=D[d]+(u===1&&d<8?" et un":u?"-"+U[u]:d===8?"s":"")}
      s+=(s?" ":"")+t}
    return s};
  const parts=[[1e9,"milliard"],[1e6,"million"],[1e3,"mille"]];let s="",r=n;
  for(const [v,l] of parts){const q=Math.floor(r/v);if(q){s+=(s?" ":"")+(l==="mille"?(q===1?"mille":cent(q)+" mille"):cent(q)+" "+l+(q>1?"s":""));r%=v}}
  if(r)s+=(s?" ":"")+cent(r);
  return s.replace(/cents (mille)/,"cent $1");
}

/* ---------- impression / PDF ---------- */
function qrSvg(text){try{const q=qrcode(0,"M");q.addData(text);q.make();return q.createSvgTag({cellSize:3,margin:2,scalable:true})}catch(e){return ""}}
function printDoc(d,action){
  const e=G.ent||{},c=clientOf(d.client_id)||{},isF=d.type==="facture",reste=+d.total_ttc- +(d.paye||0);
  const html=`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${isF?"Facture":"Devis"} ${esc(d.numero)}</title><style>
    @page{size:A4;margin:14mm}*{box-sizing:border-box}body{font-family:"Segoe UI",Arial,sans-serif;color:#1B1F1D;font-size:12px;margin:0}
    .top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;border-bottom:3px solid #1F4D3A;padding-bottom:14px}
    .top img{max-height:70px;max-width:200px;object-fit:contain}.ent b{font-size:16px}.muted{color:#5E625C}
    h1{font-size:26px;margin:0;color:#1F4D3A;letter-spacing:-.01em;text-align:right}
    .meta{text-align:right;margin-top:4px}.blocks{display:flex;justify-content:space-between;gap:20px;margin:18px 0}
    .box{border:1px solid #E3DFD4;border-radius:8px;padding:10px 12px;min-width:46%}
    table{width:100%;border-collapse:collapse;margin-top:6px;font-size:12px}th{background:#1F4D3A;color:#fff;text-align:left;padding:8px;font-size:11px}
    td{padding:8px;border-bottom:1px solid #E3DFD4}.r{text-align:right}
    .tot{width:280px;margin-left:auto;margin-top:10px}.tot div{display:flex;justify-content:space-between;padding:4px 0}
    .tot .g{border-top:2px solid #1F4D3A;font-size:15px;font-weight:700;margin-top:4px;padding-top:8px}
    .lettres{margin-top:14px;font-style:italic}.pay{display:flex;gap:16px;align-items:center;border:1px dashed #F2B01E;background:#FFF8E6;border-radius:8px;padding:10px 12px;margin-top:16px}
    .pay svg{width:92px;height:92px}.foot{position:fixed;bottom:0;left:0;right:0;text-align:center;font-size:10px;color:#5E625C;border-top:1px solid #E3DFD4;padding-top:6px}
    .stamp{display:inline-block;border:2px solid #2E7D4F;color:#2E7D4F;font-weight:800;padding:4px 10px;border-radius:6px;transform:rotate(-4deg);margin-top:8px}
    .draft{position:fixed;top:40%;left:0;right:0;text-align:center;font-size:90px;color:rgba(200,65,43,.12);transform:rotate(-20deg);font-weight:800}
  </style></head><body>
  ${d.statut==="brouillon"?`<div class="draft">APERÇU</div>`:""}${d.statut==="annulee"?`<div class="draft">ANNULÉE</div>`:""}
  <div class="top"><div class="ent">${e.logo_url?`<img src="${esc(e.logo_url)}" alt=""><br>`:""}<b>${esc(e.nom||"")}</b><br><span class="muted">${esc(e.adresse||"")}${e.telephone?"<br>Tél. "+esc(e.telephone):""}${e.email?"<br>"+esc(e.email):""}</span></div>
    <div><h1>${isF?"FACTURE":"DEVIS"}</h1><div class="meta"><b>N° ${esc(d.numero)}</b><br>Date : ${dfr(d.date)}<br>${d.echeance?(isF?"Échéance : ":"Valable jusqu'au : ")+dfr(d.echeance):""}</div>
    ${isF&&d.statut==="payee"?`<div style="text-align:right"><span class="stamp">PAYÉE</span></div>`:""}</div></div>
  <div class="blocks"><div class="box"><span class="muted">${isF?"Facturé à":"Destinataire"}</span><br><b>${esc(c.nom||"")}</b>${c.contact?"<br>À l'attention de "+esc(c.contact):""}${c.adresse?"<br>"+esc(c.adresse):""}${c.commune?"<br>"+esc(c.commune)+(c.region?", "+esc(c.region):""):""}${c.telephone?"<br>Tél. "+esc(c.telephone):""}${c.ninea?"<br>NINEA : "+esc(c.ninea):""}</div></div>
  <table><thead><tr><th>Désignation</th><th class="r">Quantité</th><th class="r">Prix unitaire HT</th><th class="r">Montant HT</th></tr></thead><tbody>
  ${d.lignes.map(l=>`<tr><td>${esc(l.designation)}${l.soumis_tva===false?" <span class='muted'>(exonéré)</span>":""}</td><td class="r">${fmt(l.quantite)} ${esc(l.unite&&l.unite!=="unité"?l.unite:"")}</td><td class="r">${fmt(l.prix_ht)}</td><td class="r">${fmt(Math.round(l.quantite*l.prix_ht))}</td></tr>`).join("")}</tbody></table>
  <div class="tot"><div><span>Total HT</span><b>${money(d.total_ht)}</b></div><div><span>TVA ${e.tva??18} %</span><b>${money(d.total_tva)}</b></div><div class="g"><span>Total TTC</span><span>${money(d.total_ttc)}</span></div>
  ${isF&&+d.paye>0?`<div><span>Déjà payé</span><b>${money(d.paye)}</b></div><div><span>Reste à payer</span><b>${money(reste)}</b></div>`:""}</div>
  <div class="lettres">Arrêté${isF?"e la présente facture":" le présent devis"} à la somme de <b>${enLettres(d.total_ttc)} francs CFA</b> TTC.</div>
  ${isF&&reste>0&&(e.wave_lien||e.om_numero)?`<div class="pay">${e.wave_lien?qrSvg(e.wave_lien):""}<div><b>Payer par mobile money</b><br>${e.wave_lien?"Wave : scannez le code ou ouvrez "+esc(e.wave_lien)+"<br>":""}${e.om_numero?"Orange Money : "+esc(e.om_numero)+"<br>":""}<span class="muted">Référence à indiquer : ${esc(d.numero)}</span></div></div>`:""}
  ${d.notes?`<p style="white-space:pre-wrap;margin-top:14px">${esc(d.notes)}</p>`:""}
  <p style="margin-top:14px">${esc(e.mentions||"")}</p>
  <div class="foot">${esc(e.nom||"")}${e.ninea?" · NINEA "+esc(e.ninea):""}${e.rccm?" · RCCM "+esc(e.rccm):""}${e.adresse?" · "+esc(e.adresse):""}</div>
  </body></html>`;
  const fname=`${isF?"Facture":"Devis"}-${String(d.numero).replace(/[^A-Za-z0-9-]/g,"")}`;
  if(action==="pdf")return exportHtmlToPdf(html.replace('<div class="foot">','<div class="foot" style="position:static;margin-top:30px">'),fname+".pdf");
  if(action==="docx")return exportHtmlToDocx(html,fname+".docx",`${isF?"Facture":"Devis"} ${d.numero}`);
  const f=document.createElement("iframe");f.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";document.body.appendChild(f);
  const w=f.contentWindow;w.document.open();w.document.write(html);w.document.close();
  const go=()=>{w.focus();w.print();setTimeout(()=>f.remove(),60000)};
  const img=w.document.querySelector("img");if(img&&!img.complete){img.onload=img.onerror=go}else setTimeout(go,250);
}

/* =====================================================================
   STOCK
   ===================================================================== */
function renderStock(){
  const P=G.produits,val=P.reduce((s,p)=>s+ +p.stock* +p.prix_ht,0),low=P.filter(p=>p.actif&&+p.stock<= +p.seuil);
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Stock</h1><div class="muted">Les factures émises retirent automatiquement les quantités vendues.</div></div>
     <button class="btn small primary" id="sNew">Nouvel article</button></div>
   <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
     <div class="kpi lead"><div class="l">Articles actifs</div><div class="v">${P.filter(p=>p.actif).length}</div></div>
     <div class="kpi"><div class="l">Valeur du stock (prix de vente HT)</div><div class="v">${fmt(val)}</div><div class="l">FCFA</div></div>
     <div class="kpi"><div class="l">Sous le seuil d'alerte</div><div class="v" style="${low.length?"color:var(--hot)":""}">${low.length}</div><div class="l">${low.map(p=>esc(p.designation)).slice(0,3).join(", ")}</div></div>
   </div>
   <div class="panel"><div class="scroll"><table><thead><tr><th>Référence</th><th>Désignation</th><th class="right">Prix HT</th><th class="right">Stock</th><th class="right">Seuil</th><th>État</th></tr></thead>
   <tbody>${P.map(p=>`<tr data-p="${p.id}" tabindex="0"><td>${esc(p.reference||"—")}</td><td><b>${esc(p.designation)}</b> <span class="muted">${esc(p.unite)}</span></td><td class="right">${fmt(p.prix_ht)}</td><td class="right"><b>${fmt(p.stock)}</b></td><td class="right">${fmt(p.seuil)}</td>
     <td>${!p.actif?'<span class="pill">Archivé</span>':+p.stock<=0?'<span class="pill bad">Rupture</span>':+p.stock<= +p.seuil?'<span class="pill warm">À réapprovisionner</span>':'<span class="pill okp">OK</span>'}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Aucun article. Ajoutez par exemple « Alvéole 30 œufs ».</td></tr>`}</tbody></table></div></div>
   <div class="panel" style="margin-top:12px"><h3>Derniers mouvements</h3>${G.mvts.slice(0,15).map(m=>{const p=G.produits.find(x=>x.id===m.produit_id);return `<div class="relance"><div><b>${esc(p?.designation||"?")}</b><div class="muted" style="font-size:.85rem">${dfr(m.date)} · ${esc(m.motif||"")}</div></div><b style="color:${+m.quantite<0||m.type==="sortie"?"var(--hot)":"var(--ok)"}">${m.type==="sortie"?"−":+m.quantite>=0?"+":""}${fmt(Math.abs(m.quantite))}</b></div>`}).join("")||`<p class="muted">Aucun mouvement.</p>`}</div>`;
  $("#sNew").onclick=()=>produitForm(null);
  document.querySelectorAll("[data-p]").forEach(r=>{r.onclick=()=>produitForm(G.produits.find(p=>p.id===r.dataset.p));r.onkeydown=e=>{if(e.key==="Enter")r.click()}});
}
function produitForm(p){
  const v=p||{unite:"unité",soumis_tva:true,actif:true,prix_ht:"",seuil:0};const M=p?G.mvts.filter(m=>m.produit_id===p.id):[];
  openD(`${head(p?esc(p.designation):"Nouvel article",p?`Stock actuel : <b>${fmt(p.stock)}</b> ${esc(p.unite)}`:"")}
    <div class="formgrid" style="margin-top:12px">
      <label>Référence<input data-k="reference" value="${esc(v.reference)}" placeholder="ex. ALV-30"></label>
      <label>Unité<input data-k="unite" value="${esc(v.unite)}" placeholder="unité, paquet, carton…"></label>
      <label class="full">Désignation *<input data-k="designation" value="${esc(v.designation)}" placeholder="ex. Alvéole 30 œufs"></label>
      <label>Prix de vente HT (FCFA)<input type="number" min="0" data-k="prix_ht" value="${esc(v.prix_ht)}"></label>
      <label>Seuil d'alerte<input type="number" min="0" data-k="seuil" value="${esc(v.seuil)}"></label>
      ${p?"":`<label>Stock initial<input type="number" min="0" id="pInit" value="0"></label>`}
      <label class="row" style="gap:8px;align-self:end"><input type="checkbox" data-k="soumis_tva" ${v.soumis_tva?"checked":""} style="width:20px;height:20px"> Soumis à TVA</label>
      ${p?`<label class="row" style="gap:8px;align-self:end"><input type="checkbox" data-k="actif" ${v.actif?"checked":""} style="width:20px;height:20px"> Article actif</label>`:""}
    </div>
    <div class="row" style="margin-top:12px"><button class="btn primary" id="pSave">Enregistrer</button></div>
    ${p?`<h3>Mouvement de stock</h3><div class="formgrid">
      <label>Type<select id="mT"><option value="entree">Entrée (réception, production)</option><option value="sortie">Sortie (perte, casse, don)</option><option value="ajustement">Inventaire (stock réel compté)</option></select></label>
      <label>Quantité<input type="number" min="0" id="mQ"></label>
      <label class="full">Motif<input id="mMotif" placeholder="ex. Réception fournisseur, casse, inventaire du mois"></label></div>
      <div class="row" style="margin-top:10px"><button class="btn yolk" id="mGo">Enregistrer le mouvement</button></div>
      <h3>Historique</h3>${M.length?M.map(m=>`<div class="relance"><div>${dfr(m.date)} · ${esc(m.motif||m.type)}</div><b>${m.type==="sortie"?"−":+m.quantite>=0?"+":""}${fmt(Math.abs(m.quantite))}</b></div>`).join(""):`<p class="muted">Aucun mouvement.</p>`}`:""}`);
  $("#pSave").onclick=async()=>{const o={};document.querySelectorAll("#drawer [data-k]").forEach(i=>o[i.dataset.k]=i.type==="checkbox"?i.checked:i.value.trim());
    if(!o.designation)return toast("La désignation est obligatoire.");o.prix_ht=num(o.prix_ht)||0;o.seuil=num(o.seuil)||0;o.reference=o.reference||null;
    try{if(p)await gq(SB.from("produits").update(o).eq("id",p.id));
      else{const r=await gq(SB.from("produits").insert(o).select("id").single());const init=num($("#pInit").value);
        if(init>0){const {error}=await SB.rpc("mouvement_stock",{p_produit:r.id,p_type:"entree",p_quantite:init,p_motif:"Stock initial"});if(error)toast("Stock initial non enregistré : "+error.message)}}
      toast("Article enregistré.");closeDrawer();await Promise.all([loadProduits(),loadMvts()]);renderStock()}catch(e){}};
  if($("#mGo"))$("#mGo").onclick=async()=>{const q=num($("#mQ").value);if(q==null||q<0||($("#mT").value!=="ajustement"&&q<=0))return toast("Quantité invalide.");
    const {error}=await SB.rpc("mouvement_stock",{p_produit:p.id,p_type:$("#mT").value,p_quantite:q,p_motif:$("#mMotif").value.trim()||null});
    if(error)return toast("Échec : "+error.message);toast("Stock mis à jour.");await Promise.all([loadProduits(),loadMvts()]);renderStock();produitForm(G.produits.find(x=>x.id===p.id))};
}

/* =====================================================================
   COMPTABILITÉ
   ===================================================================== */
function renderCompta(){
  const E=G.ecr.filter(x=>!G.journal||x.journal===G.journal);
  const solde=(pre,sens)=>G.ecr.filter(x=>x.compte.startsWith(pre)).reduce((s,x)=>s+(sens==="C"?x.credit-x.debit:x.debit-x.credit),0);
  const ca=solde("70","C"),tva=solde("4431","C"),enc=G.ecr.filter(x=>/^(571|521|552)/.test(x.compte)).reduce((s,x)=>s+ +x.debit,0);
  const creances=G.docs.filter(d=>d.type==="facture"&&["emise","partielle"].includes(d.statut)).reduce((s,d)=>s+(+d.total_ttc- +d.paye),0);
  const bal={};G.ecr.forEach(x=>{bal[x.compte]=bal[x.compte]||{d:0,c:0};bal[x.compte].d+= +x.debit;bal[x.compte].c+= +x.credit});
  const td=E.reduce((s,x)=>s+ +x.debit,0),tc=E.reduce((s,x)=>s+ +x.credit,0);
  const byMode={};G.paiements.filter(p=>p.date.slice(0,7)===G.periode).forEach(p=>byMode[p.mode]=(byMode[p.mode]||0)+ +p.montant);
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Comptabilité</h1><div class="muted">Écritures générées automatiquement à partir des factures et des paiements (plan SYSCOHADA révisé). À faire valider par votre expert-comptable.</div></div>
     <div class="row"><input type="month" id="cPer" value="${G.periode}" aria-label="Période" style="min-height:40px;width:auto"><button class="btn small primary" id="cCsv">Exporter pour le comptable</button></div></div>
   <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
     <div class="kpi lead"><div class="l">Chiffre d'affaires HT du mois</div><div class="v">${fmt(ca)}</div><div class="l">FCFA</div></div>
     <div class="kpi"><div class="l">TVA facturée du mois</div><div class="v">${fmt(tva)}</div><div class="l">à déclarer</div></div>
     <div class="kpi"><div class="l">Encaissé dans le mois</div><div class="v">${fmt(enc)}</div><div class="l">${Object.entries(byMode).map(([k,v])=>MODES[k]+" "+fmt(v)).join(" · ")||"FCFA"}</div></div>
     <div class="kpi"><div class="l">Créances clients (total)</div><div class="v">${fmt(creances)}</div><div class="l">FCFA restant dû</div></div>
   </div>
   <div class="row" style="margin-bottom:10px"><button class="btn small ${G.comptaVue==="journal"?"primary":""}" data-cv="journal">Journal</button><button class="btn small ${G.comptaVue==="balance"?"primary":""}" data-cv="balance">Balance du mois</button>
     ${G.comptaVue==="journal"?`<select id="cJr" style="width:auto;min-height:36px;margin-left:auto" aria-label="Journal"><option value="">Tous les journaux</option>${[["VT","Ventes"],["CA","Caisse"],["BQ","Banque"],["MM","Mobile money"]].map(([k,l])=>`<option value="${k}" ${G.journal===k?"selected":""}>${k} · ${l}</option>`).join("")}</select>`:""}</div>
   <div class="panel"><div class="scroll">${G.comptaVue==="journal"?`<table><thead><tr><th>Date</th><th>Journal</th><th>Pièce</th><th>Compte</th><th>Libellé</th><th class="right">Débit</th><th class="right">Crédit</th></tr></thead><tbody>
     ${E.map(x=>`<tr style="cursor:default"><td>${dfr(x.date)}</td><td>${x.journal}</td><td>${esc(x.piece||"")}</td><td title="${esc(COMPTES[x.compte]||"")}">${x.compte}</td><td style="white-space:normal">${esc(x.libelle||"")}</td><td class="right">${+x.debit?fmt(x.debit):""}</td><td class="right">${+x.credit?fmt(x.credit):""}</td></tr>`).join("")||`<tr><td colspan="7" class="muted">Aucune écriture sur la période.</td></tr>`}
     ${E.length?`<tr style="cursor:default"><td colspan="5"><b>Totaux</b> ${Math.round(td)===Math.round(tc)?'<span class="pill okp">Équilibré</span>':'<span class="pill bad">Déséquilibre</span>'}</td><td class="right"><b>${fmt(td)}</b></td><td class="right"><b>${fmt(tc)}</b></td></tr>`:""}</tbody></table>`
   :`<table><thead><tr><th>Compte</th><th>Intitulé</th><th class="right">Débit</th><th class="right">Crédit</th><th class="right">Solde</th></tr></thead><tbody>
     ${Object.keys(bal).sort().map(k=>{const s=bal[k].d-bal[k].c;return `<tr style="cursor:default"><td><b>${k}</b></td><td>${esc(COMPTES[k]||"")}</td><td class="right">${fmt(bal[k].d)}</td><td class="right">${fmt(bal[k].c)}</td><td class="right">${fmt(Math.abs(s))} ${s>=0?"D":"C"}</td></tr>`}).join("")||`<tr><td colspan="5" class="muted">Aucune écriture sur la période.</td></tr>`}</tbody></table>`}</div></div>`;
  $("#cPer").onchange=async e=>{G.periode=e.target.value;await loadEcr();renderCompta()};
  document.querySelectorAll("[data-cv]").forEach(b=>b.onclick=()=>{G.comptaVue=b.dataset.cv;renderCompta()});
  if($("#cJr"))$("#cJr").onchange=e=>{G.journal=e.target.value;renderCompta()};
  $("#cCsv").onclick=()=>{
    const cell=v=>{v=String(v??"");return /[";\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v};
    const rows=[["Date","Journal","Piece","Compte","Intitule compte","Libelle","Debit","Credit"],...G.ecr.map(x=>[x.date,x.journal,x.piece,x.compte,COMPTES[x.compte]||"",x.libelle,String(x.debit).replace(".",","),String(x.credit).replace(".",",")])];
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(";")).join("\n")],{type:"text/csv"}));
    a.download=`journal-${G.periode}.csv`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)};
}

/* =====================================================================
   FICHE ENTREPRISE & LOGO
   ===================================================================== */
function renderParams(){
  const e=G.ent||{};
  const fld=(k,l,ph="",t="text",full)=>`<label class="${full?"full":""}">${l}<input type="${t}" data-k="${k}" value="${esc(e[k])}" placeholder="${esc(ph)}"></label>`;
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Entreprise</h1><div class="muted">Ces informations et le logo apparaissent sur les devis, les factures et dans l'application.</div></div></div>
   <div class="grid">
    <div class="panel g8"><div class="formgrid">
      ${fld("nom","Raison sociale *","","text",true)}${fld("adresse","Adresse","","text",true)}
      ${fld("telephone","Téléphone","+221 …","tel")}${fld("email","E-mail","","email")}
      ${fld("ninea","NINEA")}${fld("rccm","RCCM","SN-DKR-…")}
      <label>Taux de TVA (%)<input type="number" min="0" max="100" data-k="tva" value="${esc(e.tva??18)}"></label>
      <label>Compte de ventes<select data-k="compte_vente"><option value="701" ${e.compte_vente!=="702"?"selected":""}>701 · Ventes de marchandises (achat-revente)</option><option value="702" ${e.compte_vente==="702"?"selected":""}>702 · Ventes de produits finis (fabrication)</option></select></label>
      <label class="full">Mentions en bas de facture<textarea data-k="mentions" style="min-height:70px" placeholder="Conditions de paiement, pénalités de retard…">${esc(e.mentions)}</textarea></label>
    </div></div>
    <div class="panel g4"><h3>Logo</h3>
      ${e.logo_url?`<img class="logo-prev" src="${esc(e.logo_url)}" alt="Logo actuel">`:`<div class="empty" style="padding:18px">Aucun logo</div>`}
      <input type="file" id="lFile" accept="image/png,image/jpeg,image/webp" style="margin-top:10px" aria-label="Choisir un logo">
      <p class="muted" style="font-size:.85rem">PNG, JPG ou WebP. L'image est redimensionnée automatiquement.</p>
      ${e.logo_url?`<button class="btn small" id="lDel">Retirer le logo</button>`:""}</div>
    <div class="panel g12"><h3>Régions ouvertes à la collecte</h3>
      <p class="muted" style="margin-top:0">Seules les régions cochées apparaissent dans le questionnaire des enquêteurs.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px">${Object.keys(REGIONS).map(r=>`<label class="row" style="gap:8px;font-weight:600"><input type="checkbox" data-reg="${esc(r)}" ${activeRegions().includes(r)?"checked":""} style="width:20px;height:20px">${esc(r)}</label>`).join("")}</div></div>
    <div class="panel g12"><h3>Site de production des alvéoles</h3>
      <p class="muted" style="margin-top:0">Point de départ du calcul des distances vers les fermes (rayons de 20 à 100 km). Par défaut : centre de Nguékhokh ; saisissez si possible les coordonnées GPS exactes de l'usine.</p>
      <div class="formgrid"><label>Nom du site<input type="text" id="siteNom" value="${esc(e.site_nom||"Nguékhokh")}"></label><span></span>
        <label>Latitude<input type="text" inputmode="decimal" id="siteLat" value="${esc(e.site_lat??14.51255)}"></label><label>Longitude<input type="text" inputmode="decimal" id="siteLon" value="${esc(e.site_lon??-17.00447)}"></label></div>
      <div class="row" style="margin-top:8px"><button class="btn small" id="siteHere">Utiliser ma position actuelle (si je suis sur le site)</button></div></div>
    <div class="panel g12"><h3>Paiement mobile money</h3>
      <p class="muted" style="margin-top:0">Ces moyens apparaissent sur les factures (avec un QR code pour Wave) et dans le message WhatsApp envoyé au client.</p>
      <div class="formgrid">${fld("wave_lien","Lien de paiement Wave Business","https://pay.wave.com/m/…","url")}${fld("om_numero","Numéro Orange Money marchand","ex. code marchand ou numéro")}</div></div>
   </div>
   <div class="row" style="margin-top:12px"><button class="btn primary" id="eSaveEnt">Enregistrer</button></div>`;
  $("#eSaveEnt").onclick=async()=>{const o={};document.querySelectorAll("#vGestion [data-k]").forEach(i=>o[i.dataset.k]=i.value.trim()||null);
    if(!o.nom)return toast("La raison sociale est obligatoire.");o.tva=num(o.tva)??18;o.compte_vente=o.compte_vente||"701";o.updated_at=new Date().toISOString();
    if(o.wave_lien&&!/^https:\/\//.test(o.wave_lien))return toast("Le lien Wave doit commencer par https://");
    o.regions_actives=[...document.querySelectorAll("#vGestion [data-reg]:checked")].map(i=>i.dataset.reg);
    if(!o.regions_actives.length)return toast("Cochez au moins une région.");
    const la=num($("#siteLat").value),lo=num($("#siteLon").value);
    if(la==null||lo==null||la<12||la>17||lo<-18||lo>-11)return toast("Coordonnées du site de production invalides (hors du Sénégal).");
    o.site_nom=$("#siteNom").value.trim()||"Site de production";o.site_lat=la;o.site_lon=lo;
    try{await gq(SB.from("entreprise").update(o).eq("id",1));toast("Informations enregistrées.");await loadEnt();renderParams()}catch(e){}};
  $("#siteHere").onclick=()=>{if(!navigator.geolocation)return toast("GPS indisponible.");toast("Recherche de la position…");
    navigator.geolocation.getCurrentPosition(p=>{$("#siteLat").value=p.coords.latitude.toFixed(6);$("#siteLon").value=p.coords.longitude.toFixed(6);toast(`Position relevée (± ${Math.round(p.coords.accuracy)} m). Cliquez sur Enregistrer.`)},()=>toast("Position introuvable."),{enableHighAccuracy:true,timeout:20000})};
  $("#lFile").onchange=ev=>{const file=ev.target.files[0];if(!file)return;
    const img=new Image(),url=URL.createObjectURL(file);
    img.onload=async()=>{const max=600,sc=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
      c.getContext("2d").drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
      c.toBlob(async blob=>{const path=`logo-${Date.now()}.png`;
        const {error}=await SB.storage.from("logos").upload(path,blob,{contentType:"image/png",upsert:true});if(error)return toast("Envoi du logo impossible : "+error.message);
        const pub=SB.storage.from("logos").getPublicUrl(path).data.publicUrl;
        try{await gq(SB.from("entreprise").update({logo_url:pub,updated_at:new Date().toISOString()}).eq("id",1));toast("Logo enregistré.");await loadEnt();renderParams()}catch(e){}},"image/png")};
    img.onerror=()=>toast("Image illisible.");img.src=url};
  if($("#lDel"))$("#lDel").onclick=async()=>{try{await gq(SB.from("entreprise").update({logo_url:null}).eq("id",1));await loadEnt();location.reload()}catch(e){}};
}
