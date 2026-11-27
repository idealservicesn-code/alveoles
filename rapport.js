/* =====================================================================
   GÉNÉRATEUR DE RAPPORT — réservé aux superviseurs et administrateurs.
   Construit un rapport complet (synthèse, graphiques, recommandations, annexes)
   à partir des fiches visibles par l'utilisateur, prêt à imprimer en PDF.
   ===================================================================== */
const R_COL=["#1F4D3A","#F2B01E","#2E6B52","#C8412B","#5B7FA3","#E08A1E","#8C8676","#7A9E7E","#B5651D","#4A6FA5"];
const R_SECTIONS=[["synthese","Synthèse et chiffres clés"],["collecte","Avancement et qualité de la collecte"],["marche","Marché : taille et consommation"],["territoire","Analyse territoriale : région, département, commune, quartier"],["distance","Distance au site de production (rayons 20 à 100 km)"],["segments","Taille des exploitations et classement par intervalles"],["concurrence","Concurrence et prix"],["attentes","Problèmes et leviers de changement"],["pipeline","Pipeline commercial"],["perso","Questions ajoutées au questionnaire"],["reco","Recommandations"],["annexes","Annexes : prospects prioritaires et anomalies"]];

function canReport(){return STATE.profile&&["admin","superviseur"].includes(STATE.profile.role)}
function reportSource(){
  let F=STATE.fiches.slice();
  if(STATE.profile?.role==="superviseur"){const team=supTeam().map(n=>n.toLowerCase()),me=STATE.profile.nom.toLowerCase();
    F=F.filter(f=>(f.superviseur||"").toLowerCase()===me||team.includes((f.enqueteur||"").toLowerCase()))}
  return F;
}
function openReport(){
  if(!canReport())return toast("Le générateur de rapport est réservé aux superviseurs et administrateurs.");
  if(!STATE.fiches.length){watchFiches();toast("Chargement des fiches…");setTimeout(()=>{if(STATE.fiches.length)openReport();else toast("Aucune fiche disponible pour le moment.")},1500);return}
  const F=reportSource(),dates=F.map(f=>f.createdAt.slice(0,10)).sort();
  const regs=[...new Set(F.map(f=>f.region).filter(Boolean))].sort(),enqs=[...new Set(F.map(f=>f.enqueteur).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr",{numeric:true}));
  const d=$("#drawer");d.classList.add("wide");
  d.innerHTML=`<div class="row" style="justify-content:space-between;align-items:start"><div><h2 id="drTitle">Générer un rapport</h2><div class="muted">${F.length} fiche${F.length>1?"s":""} disponibles${STATE.profile.role==="superviseur"?" pour votre équipe":""}</div></div><button class="btn small" id="rpClose">Fermer</button></div>
    <div class="formgrid" style="margin-top:14px">
      <label>Du<input type="date" id="rpFrom" value="${dates[0]||today()}"></label>
      <label>Au<input type="date" id="rpTo" value="${today()}"></label>
      <label>Région<select id="rpReg"><option value="">Toutes les régions</option>${regs.map(r=>`<option>${esc(r)}</option>`).join("")}</select></label>
      <label>Département<select id="rpDep"><option value="">Tous les départements</option></select></label>
      <label>Commune<select id="rpCom"><option value="">Toutes les communes</option></select></label>
      <label>Niveau de détail territorial<select id="rpLvl"><option value="2">Jusqu'au département</option><option value="3" selected>Jusqu'à la commune</option><option value="4">Jusqu'au quartier / village</option></select></label>
      <label>Enquêteur<select id="rpEnq"><option value="">Tous les enquêteurs</option>${enqs.map(r=>`<option>${esc(r)}</option>`).join("")}</select></label>
      <div class="full panel" style="background:var(--yolk-soft);border:0;padding:10px 12px"><b>Base du rapport : fiches validées par le superviseur uniquement.</b> Les fiches nouvelles, corrigées ou à corriger sont exclues des analyses ; elles n'apparaissent que dans le suivi de la collecte. Aucune valeur n'est estimée ni complétée : une réponse manquante reste manquante.</div>
      <label class="full">Intervalles de taille (bornes en nombre de poules, séparées par des virgules)<input type="text" id="rpBornes" value="1000, 5000, 10000" inputmode="numeric"></label>
      <label class="full">Titre du rapport<input type="text" id="rpTitle" value="Rapport de recensement et de qualification des producteurs d’œufs"></label>
    </div>
    <h3>Sections</h3>
    <div style="display:grid;gap:6px">${R_SECTIONS.map(([k,l])=>`<label class="row" style="gap:8px"><input type="checkbox" data-sec="${k}" checked style="width:20px;height:20px">${l}</label>`).join("")}</div>
    <div class="row" style="margin-top:16px"><button class="btn yolk" id="rpGo">Générer le rapport</button></div>`;
  $("#scrim").hidden=false;d.hidden=false;d.scrollTop=0;
  $("#rpClose").onclick=closeDrawer;
  const fill=()=>{const r=$("#rpReg").value,dsel=$("#rpDep"),csel=$("#rpCom"),dv=dsel.value,cv=csel.value;
    const deps=[...new Set(F.filter(f=>!r||f.region===r).map(f=>locOf(f).d))].sort((a,b)=>a.localeCompare(b,"fr"));
    dsel.innerHTML=`<option value="">Tous les départements</option>`+deps.map(x=>`<option ${x===dv?"selected":""}>${esc(x)}</option>`).join("");
    const d=dsel.value,coms=[...new Set(F.filter(f=>(!r||f.region===r)&&(!d||locOf(f).d===d)).map(f=>locOf(f).c))].sort((a,b)=>a.localeCompare(b,"fr"));
    csel.innerHTML=`<option value="">Toutes les communes</option>`+coms.map(x=>`<option ${x===cv?"selected":""}>${esc(x)}</option>`).join("")};
  fill();$("#rpReg").onchange=()=>{$("#rpDep").value="";$("#rpCom").value="";fill()};$("#rpDep").onchange=()=>{$("#rpCom").value="";fill()};
  $("#rpGo").onclick=()=>{
    const bornes=[...new Set($("#rpBornes").value.split(/[,;\s]+/).map(x=>parseInt(x,10)).filter(x=>x>0))].sort((a,b)=>a-b);
    if(!bornes.length)return toast("Indiquez au moins une borne de taille, par exemple : 1000, 5000, 10000.");
    const o={bornes,from:$("#rpFrom").value,to:$("#rpTo").value,reg:$("#rpReg").value,dep:$("#rpDep").value,com:$("#rpCom").value,lvl:+$("#rpLvl").value,enq:$("#rpEnq").value,title:$("#rpTitle").value.trim()||"Rapport",
      secs:[...document.querySelectorAll("[data-sec]:checked")].map(i=>i.dataset.sec)};
    if(o.from>o.to)return toast("La date de début est après la date de fin.");
    const all=F.filter(f=>{const d=f.createdAt.slice(0,10);return d>=o.from&&d<=o.to&&(!o.reg||f.region===o.reg)&&(!o.dep||locOf(f).d===o.dep)&&(!o.com||locOf(f).c===o.com)&&(!o.enq||f.enqueteur===o.enq)});
    const sel=all.filter(f=>f.statut==="Validée");o.all=all;
    if(!all.length)return toast("Aucune fiche ne correspond à ces critères.");
    if(!sel.length)return toast(`Aucune fiche validée sur ce périmètre (${all.length} reçue(s), en attente de validation par le superviseur).`);
    closeDrawer();showReport(buildReport(sel,o),sel,o);
  };
}

/* ---------- statistiques ---------- */
const n_=v=>num(v);
const sum=a=>a.reduce((s,x)=>s+x,0);
const median=a=>{if(!a.length)return null;const s=a.slice().sort((x,y)=>x-y),m=Math.floor(s.length/2);return s.length%2?s[m]:(s[m-1]+s[m])/2};
const pct=(a,b)=>b?Math.round(a/b*100):0;
function cnt(F,k,multi){const m={};F.forEach(f=>{let v=f[k];if(v==null||v==="")return;(multi&&Array.isArray(v)?v:[v]).forEach(x=>{if(x==="Autre"&&f[k+"_autre"])x="Autre : "+f[k+"_autre"];m[x]=(m[x]||0)+1})});return Object.entries(m).sort((a,b)=>b[1]-a[1])}
let STATS_BORNES=null;
function stats(F){
  const vol=F.map(f=>n_(f.alv_mois)||0),prices=F.map(f=>n_(f.prix)).filter(x=>x!=null&&x>0);
  const sup={};F.forEach(f=>{const k=(f.fournisseur||"").trim();if(!k)return;const id=k.toLowerCase();sup[id]=sup[id]||{nom:k,n:0,vol:0,sat:[],prix:[]};const s=sup[id];s.n++;s.vol+=n_(f.alv_mois)||0;
    const sv={"Très satisfait":5,"Satisfait":4,"Moyennement satisfait":3,"Peu satisfait":2,"Pas satisfait":1}[f.satisfaction];if(sv)s.sat.push(sv);if(n_(f.prix))s.prix.push(n_(f.prix))});
  const volReg={},hotReg={};F.forEach(f=>{if(!f.region)return;volReg[f.region]=(volReg[f.region]||0)+(n_(f.alv_mois)||0);if(f.classe==="Chaud")hotReg[f.region]=(hotReg[f.region]||0)+1});
  const sizes=sizeClasses(STATS_BORNES).map(([l,a,b])=>[l,F.filter(f=>{const p=n_(f.poules);return p!=null&&p>=a&&p<=b}).length]).filter(x=>x[1]);
  const hot=F.filter(f=>f.classe==="Chaud"),warm=F.filter(f=>f.classe==="Tiède"),cold=F.filter(f=>f.classe==="Froid");
  const soon=F.filter(f=>["Immédiatement","Dans le mois"].includes(f.delai));
  return {n:F.length,vol:sum(vol),volMed:median(vol.filter(Boolean)),prices,pMed:median(prices),pMin:prices.length?Math.min(...prices):null,pMax:prices.length?Math.max(...prices):null,
    pMoy:prices.length?sum(prices)/prices.length:null,sup:Object.values(sup).sort((a,b)=>b.vol-a.vol),volReg:Object.entries(volReg).sort((a,b)=>b[1]-a[1]),hotReg,sizes,hot,warm,cold,soon,
    open:F.filter(f=>["Oui","Peut-être"].includes(f.tester)).length,ech:F.filter(f=>f.echantillon==="Oui").length,qteTest:sum(F.map(f=>n_(f.qte_test)||0)),
    grow:F.filter(f=>f.augmentation==="Oui").length,growPoules:sum(F.map(f=>f.augmentation==="Oui"?(n_(f.augm_poules)||0):0)),
    livr:cnt(F,"livraison"),valid:F.filter(f=>f.statut==="Validée").length,corr:F.filter(f=>f.statut==="À corriger").length,
    flagged:F.filter(f=>flagsOf(f).length),gps:F.filter(f=>f.lat).length,photo:F.filter(f=>f.hasPhoto).length,
    dur:median(F.map(f=>f.dureeMin).filter(x=>x!=null&&x>0))};
}

/* ---------- classes de taille ---------- */
function sizeClasses(bornes){const b=bornes&&bornes.length?bornes:[1000,5000,10000],out=[[`Moins de ${fmt(b[0])} poules`,0,b[0]-1]];
  for(let i=0;i<b.length-1;i++)out.push([`${fmt(b[i])} à ${fmt(b[i+1]-1)} poules`,b[i],b[i+1]-1]);
  out.push([`${fmt(b[b.length-1])} poules et plus`,b[b.length-1],1e12]);return out}
function classOf(f,cls){const p=n_(f.poules);if(p==null)return "Taille non renseignée";const c=cls.find(([l,a,b])=>p>=a&&p<=b);return c?c[0]:"Taille non renseignée"}

/* ---------- distance au site de production ---------- */
function distanceHTML(F,H){
  const si=siteInfo(),tot=sum(F.map(f=>n_(f.alv_mois)||0))||1,n=F.length||1,T=rayonsTable(F);
  const band=[[0,20],[20,30],[30,40],[40,50],[50,100]].map(([a,b])=>[`${a}–${b} km`,F.filter(f=>{const d=siteKm(f);return d!=null&&d>a&&d<=b||(a===0&&d===0)}).length]);
  band.push(["> 100 km",T.out.length]);
  const row=(l,g)=>`<tr><td><b>${l}</b></td><td class="r">${g.length}</td><td class="r">${pct(g.length,n)} %</td><td class="r">${fmt(sum(g.map(f=>n_(f.alv_mois)||0)))}</td><td class="r">${pct(sum(g.map(f=>n_(f.alv_mois)||0)),tot)} %</td><td class="r">${g.filter(f=>f.classe==="Chaud").length}</td><td class="r">${g.filter(f=>["Immédiatement","Dans le mois"].includes(f.delai)).length}</td></tr>`;
  const r30=T.rows.find(x=>x[0]===30)[1];
  return `<h2>${H("Distance au site de production")}</h2>
  <p>Distances calculées à vol d'oiseau entre le site de <b>${esc(si.nom)}</b> (${si.lat.toFixed(5)}, ${si.lon.toFixed(5)}) et les coordonnées GPS de chaque ferme. La distance réelle par la route est plus longue. ${r30.length?`<b>${r30.length}</b> ferme(s), soit ${pct(sum(r30.map(f=>n_(f.alv_mois)||0)),tot)} % du volume d'alvéoles, se trouvent à 30 km ou moins.`:""}</p>
  <table><thead><tr><th>Rayon (cumulé)</th><th class="r">Fermes</th><th class="r">Part des fermes</th><th class="r">Alvéoles/mois</th><th class="r">Part du volume</th><th class="r">Chauds</th><th class="r">Prêts à commander</th></tr></thead><tbody>
  ${T.rows.map(([r,g])=>row(`Jusqu'à ${r} km`,g)).join("")}${row("Au-delà de 100 km",T.out)}
  <tr><td class="muted">Sans coordonnées GPS</td><td class="r">${T.nogps.length}</td><td class="r">${pct(T.nogps.length,n)} %</td><td class="r" colspan="4">distance non calculable</td></tr></tbody></table>
  <div class="block"><h3>Nombre de fermes par tranche de distance</h3>${svgH(band.filter(x=>x[1]),{full:1,color:"#1F4D3A",fmt:v=>v+" ferme(s)"})}</div>`;
}

/* ---------- analyse territoriale ---------- */
function locOf(f){return {r:f.region||"Non renseignée",d:f.departement||"Non renseigné",c:(f.commune==="Autre"?f.commune_autre:f.commune)||"Non renseignée",q:(f.localite||"").trim()||"Non renseigné"}}
function metrics(F){
  const pr=F.map(f=>n_(f.prix)).filter(x=>x!=null&&x>0),sup={};
  F.forEach(f=>{const k=(f.fournisseur||"").trim();if(k)sup[k]=(sup[k]||0)+(n_(f.alv_mois)||0)});
  const top=Object.entries(sup).sort((a,b)=>b[1]-a[1])[0];
  return {n:F.length,vol:sum(F.map(f=>n_(f.alv_mois)||0)),poules:sum(F.map(f=>n_(f.poules)||0)),pmed:median(pr),
    hot:F.filter(f=>f.classe==="Chaud").length,open:F.filter(f=>["Oui","Peut-être"].includes(f.tester)).length,
    soon:F.filter(f=>["Immédiatement","Dans le mois"].includes(f.delai)).length,top:top?top[0]:"—"};
}
function groupBy(F,fn){const m=new Map();F.forEach(f=>{const k=fn(f);if(!m.has(k))m.set(k,[]);m.get(k).push(f)});return [...m.entries()]}
function terrRows(F,level){
  const keys=["r","d","c","q"],rows=[];
  const rec=(sub,depth)=>{groupBy(sub,f=>locOf(f)[keys[depth]]).map(([k,g])=>[k,g,metrics(g)]).sort((a,b)=>b[2].vol-a[2].vol||b[2].n-a[2].n)
    .forEach(([k,g,m])=>{rows.push({depth,label:k,m});if(depth+1<level)rec(g,depth+1)})};
  rec(F,0);return rows;
}
function territoireHTML(F,o,H){
  const lvl=o.lvl||3,tot=sum(F.map(f=>n_(f.alv_mois)||0))||1,rows=terrRows(F,lvl);
  const names=["Région","Département","Commune","Quartier / village"],keys=["r","d","c","q"],k=keys[lvl-1];
  const units=groupBy(F,f=>{const l=locOf(f);return lvl===2?`${l.d} (${l.r})`:lvl===3?`${l.c} (${l.d})`:`${l.q}, ${l.c}`}).map(([u,g])=>[u,metrics(g)]);
  const nb=i=>new Set(F.map(f=>keys.slice(0,i+1).map(x=>locOf(f)[x]).join("|"))).size;
  const byVol=units.slice().sort((a,b)=>b[1].vol-a[1].vol),byHot=units.filter(u=>u[1].hot).sort((a,b)=>b[1].hot-a[1].hot);
  const lead=byVol[0];
  const conc=byVol.slice(0,Math.min(5,byVol.length)).reduce((s,u)=>s+u[1].vol,0);
  const cell=(m)=>`<td class="r">${m.n}</td><td class="r">${fmt(m.vol)}</td><td class="r">${pct(m.vol,tot)} %</td><td class="r">${fmt(m.poules)}</td><td class="r">${m.pmed!=null?fmt(m.pmed):"—"}</td><td class="r">${m.hot}</td><td class="r">${pct(m.open,m.n)} %</td><td>${esc(m.top)}</td>`;
  return `<h2>${H("Analyse territoriale")}</h2>
  <p>Couverture : <b>${nb(0)}</b> région(s), <b>${nb(1)}</b> département(s), <b>${nb(2)}</b> commune(s) et <b>${nb(3)}</b> quartier(s) ou village(s) enquêtés.
  ${lead?` Au niveau « ${names[lvl-1].toLowerCase()} », <b>${esc(lead[0])}</b> arrive en tête avec ${pct(lead[1].vol,tot)} % du volume identifié ; les ${Math.min(5,byVol.length)} premiers concentrent ${pct(conc,tot)} % du volume.`:""}</p>
  <div class="block"><h3>Volume mensuel d'alvéoles par ${names[lvl-1].toLowerCase()} (15 premiers)</h3>${svgH(byVol.map(u=>[u[0],u[1].vol]),{max:15,full:1,label:"Volume par territoire"})}</div>
  <div class="two"><div class="block"><h3>Prospects chauds par ${names[lvl-1].toLowerCase()}</h3>${svgH(byHot.map(u=>[u[0],u[1].hot]),{max:12,color:"#C8412B",fmt:v=>v+" chaud(s)"})}</div>
  <div class="block"><h3>Exploitations enquêtées par ${names[lvl-1].toLowerCase()}</h3>${svgH(units.slice().sort((a,b)=>b[1].n-a[1].n).map(u=>[u[0],u[1].n]),{max:12,color:"#5B7FA3",fmt:v=>v+" fiche(s)"})}</div></div>
  <h3>Tableau détaillé ${names.slice(0,lvl).join(" › ")}</h3>
  <table class="terr"><thead><tr><th>Territoire</th><th class="r">Fiches</th><th class="r">Alv./mois</th><th class="r">Part</th><th class="r">Poules</th><th class="r">Prix médian</th><th class="r">Chauds</th><th class="r">Ouverts test</th><th>Fournisseur principal</th></tr></thead><tbody>
  ${rows.map(r=>`<tr class="lv${r.depth}"><td style="padding-left:${6+r.depth*14}px">${r.depth?"› ":""}${esc(r.label)}</td>${cell(r.m)}</tr>`).join("")}
  <tr class="lv0"><td>Total</td>${cell(metrics(F))}</tr></tbody></table>
  <p class="cap">Lecture : chaque niveau est trié par volume décroissant ; « Ouverts test » = part des exploitations prêtes à tester un nouveau fournisseur. Les quartiers et villages proviennent de la saisie des enquêteurs.</p>`;
}
function segmentsHTML(F,H,bornes){
  const seg=sizeClasses(bornes);
  const tot=sum(F.map(f=>n_(f.alv_mois)||0))||1;
  const rows=seg.map(([l,a,b])=>{const g=F.filter(f=>{const p=n_(f.poules);return p!=null&&p>=a&&p<=b});return [l,metrics(g)]}).filter(x=>x[1].n);
  const nr=F.filter(f=>n_(f.poules)==null);if(nr.length)rows.push(["Taille non renseignée",metrics(nr)]);
  const best=rows.slice().sort((a,b)=>b[1].vol-a[1].vol)[0];
  return `<h2>${H("Segmentation par taille d'élevage")}</h2>
  <table><thead><tr><th>Segment</th><th class="r">Fiches</th><th class="r">Alv./mois</th><th class="r">Part du volume</th><th class="r">Volume moyen</th><th class="r">Prix médian</th><th class="r">Chauds</th><th class="r">Ouverts test</th><th class="r">Prêts à commander</th></tr></thead><tbody>
  ${rows.map(([l,m])=>`<tr><td><b>${esc(l)}</b></td><td class="r">${m.n}</td><td class="r">${fmt(m.vol)}</td><td class="r">${pct(m.vol,tot)} %</td><td class="r">${fmt(m.n?m.vol/m.n:0)}</td><td class="r">${m.pmed!=null?fmt(m.pmed):"—"}</td><td class="r">${m.hot}</td><td class="r">${pct(m.open,m.n)} %</td><td class="r">${m.soon}</td></tr>`).join("")}</tbody></table>
  ${best?`<p>Le segment <b>${esc(best[0])}</b> pèse le plus lourd (${pct(best[1].vol,tot)} % du volume) : c'est là que chaque client gagné rapporte le plus.</p>`:""}
  <div class="block">${svgH(rows.map(([l,m])=>[l,m.vol]),{full:1,color:"#2E6B52",label:"Volume par segment"})}</div>`;
}

/* ---------- questions ajoutées par l'administrateur ---------- */
function persoHTML(F,H,bs){
  const Q=ALL_FIELDS.filter(f=>f.custom);if(!Q.length)return "";
  return `<h2>${H("Questions ajoutées au questionnaire")}</h2><p class="muted">Réponses aux questions ajoutées par l'administrateur, telles que saisies. Les fiches remplies avant l'ajout d'une question n'y ont pas répondu.</p>`+Q.map(f=>{
    if(["radio","select","multi"].includes(f.type))return `<div class="block"><h3>${esc(f.q)}</h3>${svgH(cnt(F,f.k,f.type==="multi"),{full:1,color:"#2E6B52"})}${bs(f.k)}</div>`;
    if(f.type==="number"){const v=F.map(x=>n_(x[f.k])).filter(x=>x!=null);return `<div class="block"><h3>${esc(f.q)}</h3>${v.length?`<table><tbody><tr><td>Médiane</td><td class="r">${fmt(median(v))} ${esc(f.unit||"")}</td></tr><tr><td>Minimum – maximum</td><td class="r">${fmt(Math.min(...v))} – ${fmt(Math.max(...v))}</td></tr><tr><td>Total</td><td class="r">${fmt(sum(v))}</td></tr></tbody></table>`:`<p class="muted">Pas de réponse.</p>`}${bs(f.k)}</div>`}
    const t=F.filter(x=>(x[f.k]||"").toString().trim());
    return `<div class="block"><h3>${esc(f.q)}</h3>${t.length?`<table><thead><tr><th>Exploitation</th><th>Réponse</th></tr></thead><tbody>${t.slice(0,30).map(x=>`<tr><td>${esc(x.nom_expl)}</td><td style="white-space:normal">${esc(x[f.k])}</td></tr>`).join("")}</tbody></table>${t.length>30?`<p class="cap">${t.length-30} autre(s) réponse(s) dans l'export CSV.</p>`:""}`:`<p class="muted">Pas de réponse.</p>`}${bs(f.k)}</div>`}).join("");
}

/* ---------- graphiques SVG ---------- */
function svgH(entries,o={}){
  const E=entries.slice(0,o.max||10);if(!E.length)return `<p class="muted">Pas de données.</p>`;
  const full=!!o.full,W=full?680:440,rowH=26,lab=full?210:160,H=E.length*rowH+8,mx=Math.max(...E.map(e=>e[1]))||1,f=o.fmt||(v=>fmt(v));
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(o.label||"Graphique")}">${E.map(([k,v],i)=>{const y=i*rowH+4,w=Math.max(2,(W-lab-90)*v/mx);
    return `<text x="${lab-8}" y="${y+15}" text-anchor="end" font-size="12" fill="#1B1F1D">${esc(String(k).length>(full?32:24)?String(k).slice(0,full?31:23)+"…":k)}</text><rect x="${lab}" y="${y+2}" width="${w}" height="17" rx="3" fill="${o.color||R_COL[0]}"/><text x="${lab+w+6}" y="${y+15}" font-size="12" font-weight="700" fill="#1B1F1D">${f(v)}</text>`}).join("")}</svg>`;
}
function svgDonut(entries,o={}){
  const E=entries.filter(e=>e[1]>0);if(!E.length)return `<p class="muted">Pas de données.</p>`;
  const tot=sum(E.map(e=>e[1])),R=70,r=42,cx=90,cy=90;let a=-Math.PI/2;
  const arcs=E.map(([k,v],i)=>{const a2=a+2*Math.PI*v/tot,large=a2-a>Math.PI?1:0,p=(ang,rad)=>[cx+rad*Math.cos(ang),cy+rad*Math.sin(ang)];
    const [x1,y1]=p(a,R),[x2,y2]=p(a2-1e-6,R),[x3,y3]=p(a2-1e-6,r),[x4,y4]=p(a,r);
    const d=`M${x1} ${y1}A${R} ${R} 0 ${large} 1 ${x2} ${y2}L${x3} ${y3}A${r} ${r} 0 ${large} 0 ${x4} ${y4}Z`;a=a2;return `<path d="${d}" fill="${(o.colors||R_COL)[i%10]}"/>`}).join("");
  return `<div class="donut"><svg viewBox="0 0 180 180" width="170" height="170" role="img" aria-label="${esc(o.label||"Répartition")}">${arcs}<text x="90" y="88" text-anchor="middle" font-size="22" font-weight="800" fill="#1B1F1D">${fmt(tot)}</text><text x="90" y="106" text-anchor="middle" font-size="10" fill="#5E625C">${esc(o.unit||"fiches")}</text></svg>
    <div class="leg">${E.map(([k,v],i)=>`<div><b style="background:${(o.colors||R_COL)[i%10]}"></b>${esc(k)} <span>${fmt(v)} · ${pct(v,tot)} %</span></div>`).join("")}</div></div>`;
}
function svgDays(F){
  const ds=F.map(f=>f.createdAt.slice(0,10)).sort();if(!ds.length)return "";
  const start=new Date(ds[0]+"T12:00:00"),end=new Date(ds[ds.length-1]+"T12:00:00"),days=[];
  for(let d=new Date(start);d<=end&&days.length<62;d.setDate(d.getDate()+1))days.push(d.toISOString().slice(0,10));
  const v=days.map(x=>F.filter(f=>f.createdAt.slice(0,10)===x).length),mx=Math.max(1,...v),W=680,H=150,bw=(W-30)/days.length;
  let cum=0;const cumPts=v.map((x,i)=>{cum+=x;return [30+i*bw+bw/2,H-20-(cum/F.length)*(H-40)]});
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Fiches par jour">
    ${v.map((x,i)=>`<rect x="${30+i*bw+1}" y="${H-20-(x/mx)*(H-40)}" width="${Math.max(1,bw-2)}" height="${(x/mx)*(H-40)}" fill="#F2B01E" rx="2"/>`).join("")}
    <polyline points="${cumPts.map(p=>p.join(",")).join(" ")}" fill="none" stroke="#1F4D3A" stroke-width="2"/>
    <text x="30" y="${H-4}" font-size="10" fill="#5E625C">${dfrR(days[0])}</text><text x="${W}" y="${H-4}" font-size="10" fill="#5E625C" text-anchor="end">${dfrR(days[days.length-1])}</text>
    <text x="4" y="14" font-size="10" fill="#5E625C">max ${mx}/jour</text></svg>
    <p class="cap">Toutes les fiches reçues · barres jaunes : fiches par jour · ligne verte : cumul de la collecte.</p>`;
}
const dfrR=d=>new Date(d+"T12:00:00").toLocaleDateString("fr-FR");

/* ---------- recommandations automatiques ---------- */
function recos(S,F){
  const out=[];
  if(S.volReg.length){const [r,v]=S.volReg[0];out.push(["Prioriser la région "+r,`Elle concentre ${pct(v,S.vol)} % du volume identifié (${fmt(v)} alvéoles/mois)${S.hotReg[r]?` et ${S.hotReg[r]} prospect(s) chaud(s)`:""}. Y concentrer en priorité les visites commerciales et la logistique de livraison.`])}
  if(S.pMed!=null){const above=S.prices.filter(p=>p>S.pMed).length;out.push(["Positionner le prix autour de "+fmt(S.pMed)+" FCFA par alvéole",`C'est le prix médian payé (fourchette observée : ${fmt(S.pMin)} à ${fmt(S.pMax)} FCFA). ${pct(above,S.prices.length)} % des exploitations paient plus que ce niveau : une offre égale ou inférieure à la médiane, livraison comprise, est un argument direct.`])}
  const lev=cnt(F,"leviers",true);if(lev.length)out.push(["Construire l'offre sur « "+lev[0][0]+" »",`C'est le premier levier de changement cité (${pct(lev[0][1],S.n)} % des exploitations)${lev[1]?`, devant « ${lev[1][0]} » (${pct(lev[1][1],S.n)} %)`:""}. Le mettre en tête des messages commerciaux et des devis.`]);
  const pb=cnt(F,"probleme").filter(x=>!/Aucun/.test(x[0]));if(pb.length)out.push(["Répondre au problème « "+pb[0][0]+" »",`Problème le plus cité avec le fournisseur actuel (${pct(pb[0][1],S.n)} %). Démontrer la supériorité sur ce point, avec un échantillon ou une démonstration lors de la visite.`]);
  if(S.n<10)out.unshift(["Prudence : base réduite",`Le rapport repose sur ${S.n} fiche(s) validée(s) seulement. Les pourcentages et classements peuvent changer fortement avec les prochaines validations.`]);
  if(S.sup.length){const s=S.sup[0],m=s.sat.length?sum(s.sat)/s.sat.length:null;out.push(["Cibler les clients de "+s.nom,`Premier fournisseur du marché enquêté (${pct(s.vol,S.vol)} % du volume, ${s.n} exploitation(s)).${m!=null?` Satisfaction moyenne de ses clients : ${m.toFixed(1)}/5${m<3.5?", ce qui en fait une cible prioritaire de conquête":""}.`:""}`])}
  if(S.soon.length)out.push(["Contacter cette semaine les "+S.soon.length+" exploitation(s) prêtes à commander",`Elles envisagent une première commande immédiatement ou dans le mois${S.ech?` ; ${S.ech} demandent un échantillon`:""}${S.qteTest?` pour un volume de test cumulé de ${fmt(S.qteTest)} alvéoles`:""}. La liste nominative figure en annexe.`]);
  {const T=rayonsTable(F),r30=T.rows.find(x=>x[0]===30)[1],r50=T.rows.find(x=>x[0]===50)[1];if(r50.length)out.push(["Organiser les livraisons par rayon autour de "+siteInfo().nom,`${r30.length} ferme(s) à 30 km ou moins (${pct(sum(r30.map(f=>n_(f.alv_mois)||0)),S.vol)} % du volume) et ${r50.length} à 50 km ou moins (${pct(sum(r50.map(f=>n_(f.alv_mois)||0)),S.vol)} %), distances à vol d'oiseau. ${T.nogps.length?T.nogps.length+" ferme(s) sans GPS ne sont pas comptées.":""}`])}
  if(S.grow)out.push(["Anticiper la croissance des élevages",`${S.grow} exploitation(s) (${pct(S.grow,S.n)} %) prévoient d'augmenter leur cheptel${S.growPoules?`, soit environ ${fmt(S.growPoules)} poules supplémentaires`:""}. Prévoir les capacités d'approvisionnement correspondantes.`]);
  const q=pct(S.flagged.length,S.n);if(q>=15)out.push(["Vérifier la qualité des fiches validées",`${q} % des fiches validées présentent au moins une anomalie (GPS manquant, entretien trop court, chiffres incohérents). Leurs valeurs sont conservées telles que saisies ; la liste figure en annexe B pour contrôle.`]);
  const covered=new Set(F.map(f=>f.region)),missing=activeRegions().filter(r=>!covered.has(r));
  if(missing.length)out.push(["Couverture géographique",`Aucune fiche validée pour ${missing.length} région(s) : ${missing.join(", ")}. Les conclusions ne s'appliquent pas à ces régions.`]);
  return out;
}

/* ---------- construction du rapport ---------- */
function buildReport(F,o){
  STATS_BORNES=o.bornes;const S=stats(F),A=o.all||F,e=(typeof G!=="undefined"&&G.ent)||{},has=k=>o.secs.includes(k);
  const bs=(k,multi)=>{const n=F.filter(f=>{const v=f[k];return !(v==null||v===""||(Array.isArray(v)&&!v.length))}).length;return `<p class="cap">Base : ${n} fiche(s) validée(s) renseignée(s) sur ${F.length}${n<F.length?` · ${F.length-n} sans réponse`:""}.</p>`};
  let secN=0;const H=t=>`${++secN}. ${t}`;
  const kpi=(v,l,s)=>`<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div>${s?`<div class="s">${s}</div>`:""}</div>`;
  const enqRows=[...new Set(A.map(f=>f.enqueteur))].map(n=>{const m=A.filter(f=>f.enqueteur===n),obj=(STATE.team.membres||[]).find(x=>x.nom===n)?.objectif||0;
    return [n,m.length,obj,m.filter(f=>f.statut==="Validée").length,m.filter(f=>f.statut==="À corriger").length,m.filter(f=>flagsOf(f).length).length]}).sort((a,b)=>b[1]-a[1]);
  const prio=F.slice().sort((a,b)=>(b.score||0)-(a.score||0)).filter(f=>f.classe!=="Froid").slice(0,25);
  const R=recos(S,F);
  const msgs=[];
  if(S.vol)msgs.push(`${fmt(S.vol)} alvéoles par mois identifiées auprès de ${S.n} exploitations.`);
  if(S.hot.length)msgs.push(`${S.hot.length} prospect(s) chaud(s) (${pct(S.hot.length,S.n)} %), dont ${S.soon.length} prêt(s) à commander dans le mois.`);
  if(S.pMed!=null)msgs.push(`Prix médian payé : ${fmt(S.pMed)} FCFA par alvéole.`);
  if(S.sup[0])msgs.push(`Concurrent principal : ${S.sup[0].nom} (${pct(S.sup[0].vol,S.vol)} % du volume).`);
  msgs.push(`${pct(S.open,S.n)} % des exploitations sont ouvertes à tester un nouveau fournisseur.`);
  const perim=[[o.reg||"Toutes régions",o.dep,o.com].filter(Boolean).join(" › "),o.enq||"Tous enquêteurs","fiches validées uniquement"].join(" · ");
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(o.title)}</title><style>
  @page{size:A4;margin:14mm 14mm 16mm}*{box-sizing:border-box}body{font-family:"Segoe UI",Arial,sans-serif;color:#1B1F1D;font-size:11.5px;margin:0;line-height:1.45}
  h1{font-size:26px;color:#1F4D3A;margin:0 0 6px;letter-spacing:-.01em}h2{font-size:17px;color:#1F4D3A;border-bottom:2px solid #F2B01E;padding-bottom:4px;margin:22px 0 10px;break-after:avoid}
  h3{font-size:13px;margin:14px 0 6px;break-after:avoid}.cover{border-left:6px solid #1F4D3A;padding:6px 0 6px 16px;margin-bottom:16px}.cover img{max-height:60px;max-width:180px;margin-bottom:8px}
  .meta{color:#5E625C}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0}.kpi{border:1px solid #E3DFD4;border-radius:8px;padding:8px 10px;break-inside:avoid}
  .kpi .v{font-size:20px;font-weight:800;color:#1F4D3A}.kpi .l{font-weight:700}.kpi .s{color:#5E625C;font-size:10.5px}
  .msgs{background:#FCF6E6;border:1px solid #F2D27A;border-radius:8px;padding:10px 14px 10px 28px;margin:10px 0}.msgs li{margin:3px 0}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.block{break-inside:avoid;margin-bottom:8px}.cap{color:#5E625C;font-size:10px;margin:2px 0 8px}
  table{width:100%;border-collapse:collapse;font-size:10.5px;margin:6px 0}th{background:#1F4D3A;color:#fff;text-align:left;padding:5px 6px}td{padding:5px 6px;border-bottom:1px solid #E3DFD4;vertical-align:top}
  tr{break-inside:avoid}.r{text-align:right}.donut{display:flex;gap:12px;align-items:center}.leg div{margin:3px 0}.leg b{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;vertical-align:middle}.leg span{color:#5E625C}
  .reco{border-left:4px solid #F2B01E;background:#FAFAF7;padding:8px 12px;margin:8px 0;break-inside:avoid}.reco b{display:block;color:#1F4D3A;font-size:12.5px;margin-bottom:2px}
  .pill{display:inline-block;padding:1px 7px;border-radius:99px;font-weight:700;font-size:10px}.hot{background:#F7D4CC;color:#7A1F10}.warm{background:#FBE3C2;color:#6B3F00}.cold{background:#D8E3EE;color:#1F3B58}
  .foot{margin-top:24px;color:#5E625C;font-size:9.5px;border-top:1px solid #E3DFD4;padding-top:6px;text-align:center}.pb{break-before:page}
  .muted{color:#5E625C}
  .base{margin-top:8px;padding:8px 10px;background:#EEF4F0;border-radius:6px;font-size:10.5px}
  table.terr tr.lv0 td{background:#E8EFEA;font-weight:700}table.terr tr.lv1 td{background:#F6F8F6;font-weight:600}table.terr tr.lv3 td{color:#3c403b}
  body{max-width:820px;margin:0 auto}
  </style></head><body>
  <div class="cover"><h1>${esc(o.title)}</h1>
    <div class="meta">${e.nom&&e.nom!=="Mon entreprise"?esc(e.nom)+" · ":""}Période du ${dfrR(o.from)} au ${dfrR(o.to)} · ${esc(perim)}<br>Généré le ${new Date().toLocaleString("fr-FR",{dateStyle:"long",timeStyle:"short"})} par ${esc(STATE.profile.nom)}</div>
    <div class="base"><b>Base des analyses : ${S.n} fiche(s) validée(s) par le superviseur</b>, sur ${A.length} reçue(s) pour ce périmètre et cette période${A.length-S.n?` (${A.length-S.n} non validée(s), exclue(s))`:""}. Les données sont celles saisies par les enquêteurs, sans estimation ni complément : chaque graphique indique le nombre de fiches qui ont répondu à la question.</div></div>
  ${has("synthese")?`<h2>${H("Synthèse et chiffres clés")}</h2>
    <div class="kpis">${kpi(fmt(S.n),"Fiches validées",`sur ${A.length} reçue(s)`)}${kpi(fmt(S.vol),"Alvéoles par mois","total déclaré par les exploitations")}${kpi(S.pMed!=null?fmt(S.pMed):"—","Prix médian (FCFA)",S.pMin!=null?`de ${fmt(S.pMin)} à ${fmt(S.pMax)}`:"")}${kpi(S.hot.length,"Prospects chauds",`${pct(S.hot.length,S.n)} % des fiches`)}
    ${kpi(pct(S.open,S.n)+" %","Ouverts à tester",`${S.open} exploitation(s)`)}${kpi(S.soon.length,"Prêts à commander","immédiatement ou dans le mois")}${kpi(fmt(S.qteTest),"Alvéoles en test","volume cumulé proposé")}${kpi(S.sup.length,"Fournisseurs identifiés",S.sup[0]?"1er : "+esc(S.sup[0].nom):"")}</div>
    <h3>À retenir</h3><ul class="msgs">${msgs.map(m=>`<li>${esc(m)}</li>`).join("")}</ul>`:""}
  ${has("collecte")?`<h2>${H("Avancement et qualité de la collecte")}</h2>
    <div class="block">${svgDays(A)}</div>
    <h3>Production par enquêteur (fiches reçues)</h3><table><thead><tr><th>Enquêteur</th><th class="r">Fiches</th><th class="r">Objectif</th><th class="r">Réalisation</th><th class="r">Validées</th><th class="r">À corriger</th><th class="r">Avec anomalie</th></tr></thead><tbody>
    ${enqRows.map(r=>`<tr><td>${esc(r[0])}</td><td class="r">${r[1]}</td><td class="r">${r[2]||"—"}</td><td class="r">${r[2]?pct(r[1],r[2])+" %":"—"}</td><td class="r">${r[3]}</td><td class="r">${r[4]}</td><td class="r">${r[5]}</td></tr>`).join("")}</tbody></table>
    <div class="two"><div class="block"><h3>Statut des fiches</h3>${svgDonut(cnt(A.map(f=>({...f,statut:f.statut||"Nouvelle"})),"statut"),{label:"Statut des fiches reçues"})}<p class="cap">Toutes les fiches reçues sur la période (${A.length}) ; seules les validées alimentent les analyses.</p>${""}</div>
    <div class="block"><h3>Indicateurs de qualité</h3><table><tbody><tr><td>Fiches géolocalisées</td><td class="r">${pct(S.gps,S.n)} %</td></tr><tr><td>Fiches avec photo</td><td class="r">${pct(S.photo,S.n)} %</td></tr><tr><td>Fiches sans anomalie</td><td class="r">${pct(S.n-S.flagged.length,S.n)} %</td></tr><tr><td>Taux de ponte incohérent (justifié / total)</td><td class="r">${F.filter(f=>ponteIncoh(f)&&(f.commentaire_production||"").trim()).length} / ${F.filter(f=>ponteIncoh(f)).length}</td></tr><tr><td>Volume d'achat au-delà du seuil théorique (justifié / total)</td><td class="r">${F.filter(f=>volIncoh(f)&&(f.commentaire_conso||"").trim()).length} / ${F.filter(f=>volIncoh(f)).length}</td></tr><tr><td>Durée médiane d'entretien</td><td class="r">${S.dur!=null?Math.round(S.dur)+" min":"—"}</td></tr></tbody></table></div></div>`:""}
  ${has("marche")?`<h2>${H("Marché : taille et consommation")}</h2>
    <div class="block"><h3>Volume mensuel d'alvéoles par région</h3>${svgH(S.volReg,{max:14,full:1,label:"Volume par région"})}${bs("alv_mois")}</div>
    <div class="two"><div class="block"><h3>Taille des élevages</h3>${svgDonut(S.sizes,{label:"Taille des élevages",unit:"exploitations"})}${bs("poules")}</div>
    <div class="block"><h3>Évolution de la consommation</h3>${svgDonut(cnt(F,"tendance"),{label:"Tendance",unit:"réponses"})}${bs("tendance")}</div></div>
    <div class="two"><div class="block"><h3>Type d'alvéole utilisé</h3>${svgH(cnt(F,"type_alv"),{color:R_COL[2]})}${bs("type_alv")}</div><div class="block"><h3>Fréquence de commande</h3>${svgH(cnt(F,"frequence"),{color:R_COL[2]})}${bs("frequence")}</div></div>
    <p class="cap">Contrôle de cohérence : volume théorique = (production journalière + 10 %) × 30 jours ÷ 30 œufs par alvéole (24 pour les alvéoles de 24), tolérance de +5 %. Volume médian par exploitation : ${S.volMed!=null?fmt(S.volMed)+" alvéoles/mois":"—"} · ${S.grow} exploitation(s) prévoient d'augmenter leur cheptel.${(()=>{const ag=F.map(f=>n_(f.age_sujets)).filter(x=>x!=null&&x>0);return ag.length?` Âge médian des sujets : ${fmt(median(ag))} semaines (base : ${ag.length} fiche(s) renseignée(s) sur ${F.length}).`:""})()}</p>`:""}
  ${has("territoire")?territoireHTML(F,o,H):""}
  ${has("distance")?distanceHTML(F,H):""}
  ${has("segments")?segmentsHTML(F,H,o.bornes):""}
  ${has("concurrence")?`<h2>${H("Concurrence et prix")}</h2>
    <table><thead><tr><th>Fournisseur</th><th class="r">Exploitations</th><th class="r">Alvéoles/mois</th><th class="r">Part du volume</th><th class="r">Prix moyen</th><th class="r">Satisfaction</th></tr></thead><tbody>
    ${S.sup.slice(0,12).map(s=>`<tr><td>${esc(s.nom)}</td><td class="r">${s.n}</td><td class="r">${fmt(s.vol)}</td><td class="r">${pct(s.vol,S.vol)} %</td><td class="r">${s.prix.length?fmt(sum(s.prix)/s.prix.length):"—"}</td><td class="r">${s.sat.length?(sum(s.sat)/s.sat.length).toFixed(1)+" / 5":"—"}</td></tr>`).join("")||`<tr><td colspan="6" class="muted">Aucun fournisseur renseigné.</td></tr>`}</tbody></table>
    <div class="two"><div class="block"><h3>Parts de marché (volume)</h3>${svgDonut(S.sup.slice(0,7).map(s=>[s.nom,s.vol]).concat(S.sup.length>7?[["Autres",sum(S.sup.slice(7).map(s=>s.vol))]]:[]),{label:"Parts de marché",unit:"alv./mois"})}</div>
    <div class="block"><h3>Prix payé par alvéole</h3>${(()=>{const b=[["< 40",0,39.99],["40 – 49",40,49.99],["50 – 59",50,59.99],["60 – 69",60,69.99],["70 et +",70,1e9]].map(([l,a,c])=>[l+" FCFA",S.prices.filter(p=>p>=a&&p<=c).length]).filter(x=>x[1]);return svgH(b,{color:R_COL[1],fmt:v=>v+" expl."})})()}${bs("prix")}
      <p class="cap">Moyenne ${S.pMoy!=null?fmt(S.pMoy):"—"} · médiane ${S.pMed!=null?fmt(S.pMed):"—"} FCFA. Livraison comprise : ${(S.livr.find(x=>x[0]==="Oui")||[0,0])[1]} exploitation(s).</p></div></div>
    <div class="two"><div class="block"><h3>Satisfaction envers le fournisseur actuel</h3>${svgH(cnt(F,"satisfaction"),{color:R_COL[4]})}${bs("satisfaction")}</div><div class="block"><h3>Qualité perçue des alvéoles</h3>${svgH(cnt(F,"qualite"),{color:R_COL[4]})}${bs("qualite")}</div></div>`:""}
  ${has("attentes")?`<h2>${H("Problèmes et leviers de changement")}</h2>
    <div class="two"><div class="block"><h3>Principal problème rencontré</h3>${svgH(cnt(F,"probleme"),{color:R_COL[3]})}${bs("probleme")}</div><div class="block"><h3>Ce qui ferait changer de fournisseur</h3>${svgH(cnt(F,"leviers",true),{color:R_COL[0]})}${bs("leviers")}</div></div>`:""}
  ${has("pipeline")?`<h2>${H("Pipeline commercial")}</h2>
    <div class="two"><div class="block"><h3>Température des prospects</h3>${svgDonut([["Chaud",S.hot.length],["Tiède",S.warm.length],["Froid",S.cold.length]],{label:"Température",unit:"prospects",colors:["#C8412B","#E08A1E","#5B7FA3"]})}</div>
    <div class="block"><h3>Délai de première commande</h3>${svgH(cnt(F,"delai"),{color:R_COL[5]})}${bs("delai")}</div></div>
    <div class="two"><div class="block"><h3>Intérêt pour un échantillon</h3>${svgH(cnt(F,"echantillon"),{color:R_COL[2]})}${bs("echantillon")}</div><div class="block"><h3>Actions recommandées par les enquêteurs</h3>${svgH(cnt(F,"action"),{color:R_COL[2]})}${bs("action")}</div></div>
    <p class="cap">Score de 0 à 100 calculé automatiquement : volume, ouverture au test, délai, insatisfaction, accès au décideur. Chaud ≥ 60, tiède 35 à 59, froid < 35.</p>`:""}
  ${has("perso")?persoHTML(F,H,bs):""}
  ${has("reco")?`<h2>${H("Recommandations")}</h2><p class="muted">Pistes d'analyse calculées uniquement à partir des ${S.n} fiche(s) validée(s) de la période, sans donnée extérieure ni estimation. Elles décrivent ce que disent les données ; la décision revient à l'équipe.</p>
    ${R.map((r,i)=>`<div class="reco"><b>${i+1}. ${esc(r[0])}</b>${esc(r[1])}</div>`).join("")||`<p class="muted">Pas assez de données pour formuler des recommandations.</p>`}`:""}
  ${has("annexes")?`<h2 class="pb">Annexe A. Prospects prioritaires</h2><table><thead><tr><th>Score</th><th>Exploitation</th><th>Localisation</th><th>Décideur et contact</th><th class="r">Alv./mois</th><th>Délai</th><th>Action</th></tr></thead><tbody>
    ${prio.map(f=>`<tr><td><span class="pill ${classeCss(f.classe)}">${f.score}</span></td><td><b>${esc(f.nom_expl)}</b><br><span class="muted">${esc(f.fournisseur||"")}</span></td><td>${esc([f.commune==="Autre"?f.commune_autre:f.commune,f.region].filter(Boolean).join(", "))}</td><td>${esc(f.dec_nom||f.interviewe_nom||"")}<br>${esc(f.whatsapp||f.dec_tel||f.interviewe_tel||"")}</td><td class="r">${fmt(n_(f.alv_mois))}</td><td>${esc(f.delai||"—")}</td><td>${esc(f.action==="Autre"?f.action_autre:f.action||"—")}</td></tr>`).join("")||`<tr><td colspan="7" class="muted">Aucun prospect chaud ou tiède.</td></tr>`}</tbody></table>
    ${(()=>{const cls=sizeClasses(o.bornes),groups=[...cls.map(c=>c[0]),"Taille non renseignée"].map(l=>[l,F.filter(f=>classOf(f,cls)===l).sort((a,b)=>(n_(b.poules)||0)-(n_(a.poules)||0))]).filter(g=>g[1].length);
      return `<h2 class="pb">Annexe B. Fermes classées par intervalle de taille</h2>`+groups.map(([l,g])=>`<h3>${esc(l)} · ${g.length} ferme(s)</h3><table><thead><tr><th>Exploitation</th><th>Commune / quartier</th><th class="r">Poules</th><th class="r">Œufs/jour</th><th class="r">Alv./mois</th><th class="r">Distance</th><th>Température</th></tr></thead><tbody>${g.map(f=>`<tr><td>${esc(f.nom_expl)}</td><td>${esc([locOf(f).c,f.localite].filter(Boolean).join(", "))}</td><td class="r">${fmt(n_(f.poules))}</td><td class="r">${fmt(n_(f.oeufs_jour))}</td><td class="r">${fmt(n_(f.alv_mois))}</td><td class="r">${siteKm(f)!=null?siteKm(f).toFixed(1)+" km":"—"}</td><td>${esc(f.classe||"")}</td></tr>`).join("")}</tbody></table>`).join("")})()}
    <h2 class="pb">Annexe C. Fermes classées par distance au site de ${esc(siteInfo().nom)}</h2><table><thead><tr><th class="r">Distance</th><th>Exploitation</th><th>Commune / quartier</th><th class="r">Alv./mois</th><th>Délai de commande</th><th>Contact</th></tr></thead><tbody>
    ${F.map(f=>[f,siteKm(f)]).sort((a,b)=>(a[1]??1e9)-(b[1]??1e9)).map(([f,d])=>`<tr><td class="r">${d!=null?d.toFixed(1)+" km":"sans GPS"}</td><td>${esc(f.nom_expl)}</td><td>${esc([locOf(f).c,f.localite].filter(Boolean).join(", "))}</td><td class="r">${fmt(n_(f.alv_mois))}</td><td>${esc(f.delai||"—")}</td><td>${esc(f.whatsapp||f.dec_tel||f.interviewe_tel||"")}</td></tr>`).join("")}</tbody></table>
    <h2>Annexe D. Fiches présentant des anomalies</h2><table><thead><tr><th>Exploitation</th><th>Enquêteur</th><th>Date</th><th>Anomalies</th></tr></thead><tbody>
    ${S.flagged.slice(0,60).map(f=>`<tr><td>${esc(f.nom_expl)}</td><td>${esc(f.enqueteur)}</td><td>${dfrR(f.createdAt.slice(0,10))}</td><td>${esc(flagsOf(f).join(" · "))}</td></tr>`).join("")||`<tr><td colspan="4" class="muted">Aucune anomalie détectée.</td></tr>`}</tbody></table>`:""}
  <div class="foot">${esc(o.title)} · ${e.nom&&e.nom!=="Mon entreprise"?esc(e.nom)+" · ":""}Données confidentielles, usage interne · Powered by Abdoulatyr DIOP · +221 77 445 21 84</div>
  </body></html>`;
}

/* ---------- aperçu, impression, partage ---------- */
function showReport(html,F,o){
  let ov=$("#rpView");if(!ov){ov=document.createElement("div");ov.id="rpView";document.body.appendChild(ov)}
  ov.style.cssText="position:fixed;inset:0;z-index:70;background:var(--bg);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px)";
  const S=stats(F);
  const wa=`*${o.title}*\nPériode : ${dfrR(o.from)} au ${dfrR(o.to)}\n\n• Base : ${S.n} fiches validées par le superviseur (sur ${(o.all||F).length} reçues)\n• ${fmt(S.vol)} alvéoles/mois identifiées\n• Prix médian : ${S.pMed!=null?fmt(S.pMed)+" FCFA":"—"}\n• ${S.hot.length} prospects chauds, ${S.soon.length} prêts à commander dans le mois\n• ${pct(S.open,S.n)} % ouverts à tester un nouveau fournisseur${S.sup[0]?`\n• Concurrent principal : ${S.sup[0].nom}`:""}\n\nRapport complet en PDF à suivre.`;
  ov.innerHTML=`<div class="row" style="padding:10px 14px;border-bottom:1px solid var(--border);background:var(--surface)"><b style="font-family:var(--display);font-size:1.1rem">Aperçu du rapport</b>
    <button class="btn small primary" id="rvPdf" style="margin-left:auto">Télécharger PDF</button><button class="btn small primary" id="rvDoc">Télécharger Word</button><button class="btn small" id="rvPrint">Imprimer</button><a class="btn small wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(wa)}">Résumé WhatsApp</a><button class="btn small" id="rvClose">Fermer</button></div>
    <iframe id="rvFrame" title="Aperçu du rapport" style="flex:1;border:0;background:#fff;width:100%"></iframe>`;
  const fr=$("#rvFrame");fr.srcdoc=html;
  $("#rvClose").onclick=()=>ov.remove();
  const fname=(o.title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60)||"rapport")+"-"+o.from+"_"+o.to;
  const busy=(b,t)=>{const el=$(b),old=el.textContent;el.disabled=true;el.textContent=t;return()=>{el.disabled=false;el.textContent=old}};
  $("#rvPdf").onclick=async()=>{const done=busy("#rvPdf","Préparation…");try{await exportHtmlToPdf(html,fname+".pdf")}catch(e){toast("Échec du PDF : "+(e.message||e))}done()};
  $("#rvDoc").onclick=async()=>{const done=busy("#rvDoc","Préparation…");try{await exportHtmlToDocx(html,fname+".docx",o.title)}catch(e){toast("Échec du Word : "+(e.message||e))}done()};
  $("#rvPrint").onclick=()=>{try{fr.contentWindow.focus();fr.contentWindow.print()}catch(e){toast("Impression impossible : utilisez le menu du navigateur.")}};
}


/* =====================================================================
   TÉLÉCHARGEMENTS FIABLES : PDF (html2pdf) et Word .docx (docx)
   ===================================================================== */
function loadScript(src,win){win=win||window;return new Promise((ok,ko)=>{const d=win.document;if(d.querySelector(`script[data-lib="${src}"]`)){const t=setInterval(()=>{if(win.__libs&&win.__libs[src]){clearInterval(t);ok()}},50);return}
  const s=d.createElement("script");s.src=new URL(src,location.href).href;s.dataset.lib=src;s.onload=()=>{win.__libs=win.__libs||{};win.__libs[src]=1;ok()};s.onerror=()=>ko(new Error("bibliothèque introuvable (réseau ?)"));d.head.appendChild(s)})}
async function saveFile(blob,name){
  const file=new File([blob],name,{type:blob.type});
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(ios&&navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:name});return}catch(e){if(e&&e.name==="AbortError")return}}
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.rel="noopener";document.body.appendChild(a);a.click();
  setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},8000);toast("Fichier téléchargé : "+name);
}
function renderOffscreen(html){return new Promise(ok=>{const f=document.createElement("iframe");
  f.style.cssText="position:fixed;left:-12000px;top:0;width:820px;height:1400px;border:0;visibility:hidden";document.body.appendChild(f);
  const d=f.contentWindow.document;d.open();d.write(html);d.close();
  const imgs=[...d.images].filter(i=>!i.complete);let n=imgs.length;const go=()=>setTimeout(()=>ok(f),200);if(!n)return go();imgs.forEach(i=>i.onload=i.onerror=()=>{if(--n<=0)go()})})}
async function exportHtmlToPdf(html,name){
  const f=await renderOffscreen(html);
  try{const w=f.contentWindow;await loadScript("html2pdf.min.js",w);
    const bs=w.document.body.style;bs.width="718px";bs.maxWidth="718px";bs.margin="0";bs.padding="0";
    // options construites dans le contexte de l'iframe (sinon les tableaux ne sont pas reconnus)
    const opts=w.JSON.parse(JSON.stringify({margin:[10,10,12,10],image:{type:"jpeg",quality:.92},html2canvas:{scale:2,useCORS:true,windowWidth:718,backgroundColor:"#ffffff"},
      jsPDF:{unit:"mm",format:"a4",orientation:"portrait"},pagebreak:{mode:["css","legacy"],avoid:[".block",".kpi","tr",".reco",".donut",".msgs","h3"]}}));
    const out=await w.html2pdf().set(opts).from(w.document.body).outputPdf("blob");
    await saveFile(new Blob([await out.arrayBuffer()],{type:"application/pdf"}),name);
  }finally{f.remove()}
}
async function svgToPng(svg,w,h,scale=2){
  const c=svg.cloneNode(true);c.setAttribute("width",w);c.setAttribute("height",h);c.setAttribute("xmlns","http://www.w3.org/2000/svg");
  const xml=new XMLSerializer().serializeToString(c),img=new Image();
  await new Promise((ok,ko)=>{img.onload=ok;img.onerror=()=>ko(new Error("graphique illisible"));img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(xml)});
  const cv=document.createElement("canvas");cv.width=Math.round(w*scale);cv.height=Math.round(h*scale);const x=cv.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,cv.width,cv.height);x.drawImage(img,0,0,cv.width,cv.height);
  const b=await new Promise(ok=>cv.toBlob(ok,"image/png"));return new Uint8Array(await b.arrayBuffer());
}
async function exportHtmlToDocx(html,name,title){
  await loadScript("docx.min.js");
  const D=window.docx,f=await renderOffscreen(html);
  try{
    const body=f.contentWindow.document.body,out=[];
    const T=(text,o={})=>new D.TextRun({text,bold:o.b,italics:o.i,size:o.size,color:o.color,font:"Calibri"});
    const P=(text,o={})=>new D.Paragraph({children:[T(text,o)],heading:o.h,pageBreakBefore:o.pb,spacing:{after:o.after??100}});
    const clean=t=>(t||"").replace(/\s+/g," ").trim();
    const cellP=(t,o={})=>new D.Paragraph({children:[T(t,{size:o.size||17,b:o.b,color:o.color})],alignment:o.right?D.AlignmentType.RIGHT:undefined});
    const table=t=>{const rows=[...t.rows].map((r,ri)=>new D.TableRow({tableHeader:ri===0&&r.querySelector("th")!=null,children:[...r.cells].map(c=>{const th=c.tagName==="TH",lv=r.className.match(/lv(\d)/);
      return new D.TableCell({children:[cellP(clean(c.innerText),{b:th||(lv&&+lv[1]<2),color:th?"FFFFFF":undefined,right:c.classList.contains("r")})],
        shading:th?{fill:"1F4D3A"}:lv&&+lv[1]===0?{fill:"E8EFEA"}:lv&&+lv[1]===1?{fill:"F6F8F6"}:undefined,margins:{top:40,bottom:40,left:80,right:80}})})}));
      return new D.Table({rows,width:{size:100,type:D.WidthType.PERCENTAGE}})};
    const image=async(svg,maxW)=>{const vb=svg.viewBox&&svg.viewBox.baseVal;const w=vb&&vb.width?vb.width:(svg.getBoundingClientRect().width||600),h=vb&&vb.height?vb.height:(svg.getBoundingClientRect().height||300);
      const data=await svgToPng(svg,w,h),W=Math.min(maxW,w);return new D.Paragraph({children:[new D.ImageRun({type:"png",data,transformation:{width:W,height:Math.round(h*W/w)}})],spacing:{after:80}})};
    const walk=async(el,maxW)=>{for(const n of el.children){const c=n.classList,tag=n.tagName;
      if(tag==="STYLE"||tag==="SCRIPT")continue;
      if(tag==="H1"){out.push(P(clean(n.innerText),{h:D.HeadingLevel.TITLE}));continue}
      if(tag==="H2"){out.push(P(clean(n.innerText),{h:D.HeadingLevel.HEADING_1,pb:c.contains("pb")}));continue}
      if(tag==="H3"){out.push(P(clean(n.innerText),{h:D.HeadingLevel.HEADING_2}));continue}
      if(c.contains("kpis")){const k=[...n.querySelectorAll(".kpi")],rows=[];for(let i=0;i<k.length;i+=4)rows.push(new D.TableRow({children:k.slice(i,i+4).map(x=>new D.TableCell({children:[cellP(clean(x.querySelector(".v")?.innerText),{size:30,b:true,color:"1F4D3A"}),cellP(clean(x.querySelector(".l")?.innerText),{b:true}),cellP(clean(x.querySelector(".s")?.innerText||""),{size:15,color:"5E625C"})],margins:{top:60,bottom:60,left:100,right:100}}))}));
        out.push(new D.Table({rows,width:{size:100,type:D.WidthType.PERCENTAGE}}),P("",{after:60}));continue}
      if(tag==="UL"){[...n.children].forEach(li=>out.push(new D.Paragraph({children:[T(clean(li.innerText))],bullet:{level:0}})));continue}
      if(c.contains("donut")){const sv=n.querySelector("svg");if(sv)out.push(await image(sv,170));n.querySelectorAll(".leg div").forEach(d=>{const bg=(d.querySelector("b")?.getAttribute("style")||"").match(/#([0-9a-fA-F]{6})/);out.push(new D.Paragraph({children:[T("■ ",{color:bg?bg[1]:"1F4D3A",size:22}),T(clean(d.innerText),{size:18})],spacing:{after:20}}))});continue}
      if(tag==="svg"||tag==="SVG"){out.push(await image(n,maxW));continue}
      if(tag==="TABLE"){out.push(table(n),P("",{after:60}));continue}
      if(c.contains("reco")){const b=n.querySelector("b"),tt=clean(b?.innerText);out.push(new D.Paragraph({children:[T(tt,{b:true,color:"1F4D3A"})],spacing:{before:120,after:20}}),P(clean(n.innerText).replace(tt,"").trim()));continue}
      if(c.contains("two")){for(const ch of n.children)await walk(ch,320);continue}
      if(c.contains("meta")||c.contains("foot")){out.push(P(clean(n.innerText),{size:16,color:"5E625C"}));continue}
      if(tag==="P"){out.push(P(clean(n.innerText),{i:c.contains("cap"),size:c.contains("cap")?16:undefined,color:c.contains("cap")||c.contains("muted")?"5E625C":undefined}));continue}
      if(n.children.length)await walk(n,maxW);else if(clean(n.innerText))out.push(P(clean(n.innerText)));
    }};
    await walk(body,620);
    const doc=new D.Document({creator:"Enquête Alvéole",title,styles:{default:{document:{run:{font:"Calibri",size:21}}}},
      sections:[{properties:{page:{margin:{top:900,bottom:900,left:900,right:900}}},children:out}]});
    await saveFile(await D.Packer.toBlob(doc),name);
  }finally{f.remove()}
}
