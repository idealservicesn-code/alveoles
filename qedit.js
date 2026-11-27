/* =====================================================================
   PARAMÉTRAGE DU QUESTIONNAIRE (administrateur)
   L'administrateur modifie une copie de travail, puis publie une nouvelle version.
   Les enquêteurs la reçoivent à leur prochaine ouverture avec du réseau.
   ===================================================================== */
const QTYPES={text:"Texte court",textarea:"Texte long",number:"Nombre",tel:"Téléphone",email:"E-mail",date:"Date",radio:"Choix unique",multi:"Choix multiples",select:"Liste déroulante",photo:"Photo",gps:"Position GPS",certify:"Validation enquêteur"};
const QCHOICE=["radio","multi","select"];
const QE={cfg:null,pub:null,dirty:false};

async function loadQ(){
  const {data,error}=await SB.from("questionnaire").select("version,config,updated_at,updated_by").eq("id",1).maybeSingle();
  if(error)throw error;
  QE.pub=data||{version:0};
  if(!QE.dirty)QE.cfg=JSON.parse(JSON.stringify(data&&data.config?data.config:defaultConfig()));
}
const qIsBase=k=>!!BASE_BY_KEY[k];
const qAllFields=()=>QE.cfg.sections.flatMap((s,si)=>s.f.map((f,fi)=>({...f,si,fi})));
function qMark(){QE.dirty=true;renderQEditor()}

function renderQEditor(){
  const c=QE.cfg,pub=QE.pub||{version:0};
  const nQ=qAllFields().filter(f=>f.actif!==false).length,nAdd=qAllFields().filter(f=>!qIsBase(f.k)).length;
  $("#vGestion").innerHTML=`
   <div class="dhead"><div><h1>Questionnaire</h1><div class="muted">Version publiée : ${pub.version?`<b>${pub.version}</b> du ${new Date(pub.updated_at).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"})}${pub.updated_by?" par "+esc(pub.updated_by):""}`:"<b>questionnaire d'origine</b>"} · ${nQ} question(s) affichée(s), dont ${nAdd} ajoutée(s)${QE.dirty?` · <b style="color:var(--hot)">modifications non publiées</b>`:""}</div></div>
     <div class="row"><button class="btn small" id="qHist">Historique</button><button class="btn small" id="qReset">Rétablir l'origine</button>${QE.dirty?`<button class="btn small" id="qCancel">Annuler les modifications</button>`:""}<button class="btn small yolk" id="qPub" ${QE.dirty?"":"disabled"}>Publier la version ${pub.version+1}</button></div></div>
   <div class="panel" style="margin-bottom:12px">
     <div class="row" style="justify-content:space-between"><h3 style="margin:0">Régions couvertes par l'enquête</h3><span class="muted" style="font-size:.85rem">Seules les régions cochées sont proposées aux enquêteurs.</span></div>
     <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:6px;margin-top:10px">${Object.keys(REGIONS).map(r=>`<label class="row" style="gap:8px;font-weight:600"><input type="checkbox" data-qreg="${esc(r)}" ${activeRegions().includes(r)?"checked":""} style="width:20px;height:20px">${esc(r)}</label>`).join("")}</div>
     <div class="row" style="margin-top:10px"><button class="btn small primary" id="qRegSave">Enregistrer les régions</button><span class="muted" style="font-size:.85rem">Actuellement : ${activeRegions().map(esc).join(", ")}. Effet immédiat, sans publication.</span></div>
   </div>
   <div class="panel" style="background:var(--yolk-soft);border:0;margin-bottom:12px;font-size:.92rem">
     <b>Règles :</b> les questions d'origine servent aux calculs (score, contrôles de cohérence, distances, rapports). Vous pouvez modifier leur intitulé, leur ordre, leur caractère obligatoire, ou les masquer, mais pas leur type ni leurs réponses. Les questions ajoutées sont entièrement libres. Les fiches déjà saisies ne sont jamais modifiées ; une question masquée garde ses réponses passées.
   </div>
   ${c.sections.map((s,si)=>`<div class="panel" style="margin-bottom:12px">
     <div class="row" style="gap:8px;margin-bottom:8px"><span class="pill">Rubrique ${si+1}</span><input type="text" data-st="${si}" value="${esc(s.t)}" aria-label="Titre de la rubrique" style="flex:1;min-width:200px;min-height:40px;font-weight:700">
       <button class="btn small" data-sup="${si}" ${si?"":"disabled"} aria-label="Monter la rubrique">↑</button><button class="btn small" data-sdown="${si}" ${si<c.sections.length-1?"":"disabled"} aria-label="Descendre la rubrique">↓</button>
       <button class="btn small" data-sdel="${si}" ${s.f.some(f=>qIsBase(f.k))?"disabled title=\"Contient des questions d'origine\"":""}>Supprimer</button></div>
     <div class="scroll"><table><thead><tr><th>#</th><th>Question</th><th>Type</th><th>État</th><th></th></tr></thead><tbody>
     ${s.f.map((f,fi)=>{const base=qIsBase(f.k),hidden=f.actif===false,b=BASE_BY_KEY[f.k];
       return `<tr style="cursor:default;${hidden?"opacity:.5":""}"><td>${fi+1}</td><td style="white-space:normal;min-width:220px"><b>${esc(f.q)}</b>${f.rule&&f.rule.k?`<div class="muted" style="font-size:.8rem">Affichée si « ${esc(qLabel(f.rule.k))} » ${f.rule.op==="eq"?"= "+esc(f.rule.v):f.rule.op==="neq"?"≠ "+esc(f.rule.v):"est renseignée"}</div>`:b&&b.when&&!b.rule?`<div class="muted" style="font-size:.8rem">Condition intégrée</div>`:""}</td>
         <td>${QTYPES[f.type]||f.type}</td>
         <td>${base?'<span class="pill">Origine</span>':'<span class="pill okp">Ajoutée</span>'} ${(f.req||LOCKED_ACTIVE.has(f.k)||(b&&b.reqIf))?'<span class="pill warm">'+(b&&b.reqIf?"Obligatoire si incohérence":"Obligatoire")+'</span>':""} ${hidden?'<span class="pill bad">Masquée</span>':""}</td>
         <td><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="btn small" data-up="${si},${fi}" aria-label="Monter">↑</button><button class="btn small" data-down="${si},${fi}" aria-label="Descendre">↓</button><button class="btn small" data-edit="${si},${fi}">Modifier</button>
           ${LOCKED_ACTIVE.has(f.k)?"":`<button class="btn small" data-hide="${si},${fi}">${hidden?"Afficher":"Masquer"}</button>`}${base?"":`<button class="btn small" data-del="${si},${fi}" style="color:var(--hot)">Supprimer</button>`}</div></td></tr>`}).join("")||`<tr><td colspan="5" class="muted">Rubrique vide.</td></tr>`}
     </tbody></table></div>
     <button class="btn small primary" data-add="${si}" style="margin-top:8px">Ajouter une question</button></div>`).join("")}
   <button class="btn" id="qAddSec">Ajouter une rubrique</button>`;
  const at=v=>v.split(",").map(Number);
  document.querySelectorAll("[data-st]").forEach(i=>i.onchange=()=>{c.sections[+i.dataset.st].t=i.value.trim()||"Rubrique";qMark()});
  document.querySelectorAll("[data-sup],[data-sdown]").forEach(b=>b.onclick=()=>{const i=+(b.dataset.sup??b.dataset.sdown),j=b.dataset.sup!=null?i-1:i+1;[c.sections[i],c.sections[j]]=[c.sections[j],c.sections[i]];qMark()});
  document.querySelectorAll("[data-sdel]").forEach(b=>b.onclick=()=>{const i=+b.dataset.sdel;if(c.sections[i].f.length&&!confirm("Supprimer cette rubrique et ses questions ajoutées ? Les réponses déjà saisies restent dans les fiches."))return;c.sections.splice(i,1);qMark()});
  document.querySelectorAll("[data-up],[data-down]").forEach(b=>b.onclick=()=>{const [si,fi]=at(b.dataset.up||b.dataset.down),up=!!b.dataset.up,L=c.sections[si].f;
    if(up&&fi>0)[L[fi-1],L[fi]]=[L[fi],L[fi-1]];else if(!up&&fi<L.length-1)[L[fi+1],L[fi]]=[L[fi],L[fi+1]];
    else if(up&&si>0)c.sections[si-1].f.push(L.splice(fi,1)[0]);else if(!up&&si<c.sections.length-1)c.sections[si+1].f.unshift(L.splice(fi,1)[0]);else return;qMark()});
  document.querySelectorAll("[data-hide]").forEach(b=>b.onclick=()=>{const [si,fi]=at(b.dataset.hide),f=c.sections[si].f[fi];f.actif=f.actif===false?true:false;qMark()});
  document.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{const [si,fi]=at(b.dataset.del);if(!confirm("Supprimer cette question ? Les réponses déjà saisies restent dans les fiches."))return;const k=c.sections[si].f[fi].k;c.sections[si].f.splice(fi,1);qAllFields().forEach(f=>{if(f.rule&&f.rule.k===k)delete c.sections[f.si].f[f.fi].rule});qMark()});
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{const [si,fi]=at(b.dataset.edit);qFieldForm(si,fi)});
  document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>qFieldForm(+b.dataset.add,null));
  $("#qRegSave").onclick=async()=>{const regs=[...document.querySelectorAll("[data-qreg]:checked")].map(i=>i.dataset.qreg);
    if(!regs.length)return toast("Cochez au moins une région.");
    const {error}=await SB.from("entreprise").update({regions_actives:regs,updated_at:new Date().toISOString()}).eq("id",1);
    if(error)return toast("Enregistrement impossible : "+error.message);
    await loadEnt();renderQEditor();toast("Régions enregistrées : "+regs.join(", ")+".")};
  $("#qAddSec").onclick=()=>{c.sections.push({t:"Nouvelle rubrique",f:[]});qMark()};
  if($("#qCancel"))$("#qCancel").onclick=async()=>{if(!confirm("Abandonner les modifications non publiées ?"))return;QE.dirty=false;await loadQ();renderQEditor()};
  $("#qReset").onclick=()=>{if(!confirm("Remplacer la copie de travail par le questionnaire d'origine ? Les questions ajoutées seront retirées de la copie (rien n'est publié tant que vous ne cliquez pas sur Publier)."))return;QE.cfg=defaultConfig();qMark()};
  $("#qPub").onclick=qPublish;
  $("#qHist").onclick=qHistory;
}
function qLabel(k){const f=qAllFields().find(x=>x.k===k);return f?f.q:k}

function qFieldForm(si,fi){
  const c=QE.cfg,isNew=fi==null,f=isNew?{k:"c_"+Date.now().toString(36),q:"",type:"radio",req:false,actif:true,opts:[]}:JSON.parse(JSON.stringify(c.sections[si].f[fi]));
  const base=qIsBase(f.k),b=BASE_BY_KEY[f.k];
  const before=qAllFields().filter(x=>x.k!==f.k&&QCHOICE.includes(x.type));
  const draw=()=>{const choice=QCHOICE.includes(f.type),rk=f.rule&&f.rule.k,src=before.find(x=>x.k===rk);
    $("#drawer").classList.add("wide");
    $("#drawer").innerHTML=`<div class="row" style="justify-content:space-between"><h2 id="drTitle">${isNew?"Nouvelle question":"Modifier la question"}</h2><button class="btn small" id="qfClose">Fermer</button></div>
    ${base?`<p class="muted">Question d'origine, utilisée dans les calculs : son type et ses réponses ne sont pas modifiables.</p>`:""}
    <div class="formgrid" style="margin-top:10px">
      <label class="full">Intitulé de la question *<input type="text" id="qfQ" value="${esc(f.q)}"></label>
      <label>Type de réponse<select id="qfType" ${base?"disabled":""}>${Object.entries(QTYPES).filter(([k])=>base||!["photo","gps","certify"].includes(k)).map(([k,l])=>`<option value="${k}" ${k===f.type?"selected":""}>${l}</option>`).join("")}</select></label>
      <label class="row" style="gap:8px;align-self:end"><input type="checkbox" id="qfReq" ${f.req||LOCKED_ACTIVE.has(f.k)?"checked":""} ${LOCKED_ACTIVE.has(f.k)||(b&&b.reqIf)||f.type==="certify"?"disabled":""} style="width:20px;height:20px"> Réponse obligatoire${b&&b.reqIf?" (automatique en cas d'incohérence)":""}</label>
      ${choice?`<label class="full">Réponses possibles (une par ligne)<textarea id="qfOpts" style="min-height:120px" ${base?"disabled":""}>${esc((f.opts||[]).filter(o=>o!=="Autre").join("\n"))}</textarea></label>
        <label class="row full" style="gap:8px"><input type="checkbox" id="qfOther" ${f.other||(f.opts||[]).includes("Autre")?"checked":""} ${base?"disabled":""} style="width:20px;height:20px"> Ajouter le choix « Autre » avec précision à saisir</label>`:""}
      ${f.type==="number"?`<label>Unité affichée<input type="text" id="qfUnit" value="${esc(f.unit||"")}" placeholder="ex. poules, FCFA, semaines"></label><span></span>`:""}
      ${["text","textarea","number","tel","email"].includes(f.type)?`<label class="full">Exemple affiché dans le champ<input type="text" id="qfPh" value="${esc(f.ph||"")}"></label>`:""}
      ${f.type==="textarea"?`<label>Longueur minimale (caractères)<input type="number" min="0" id="qfMin" value="${esc(f.min||"")}"></label><span></span>`:""}
      ${b&&typeof b.hint==="function"?"":`<label class="full">Consigne pour l'enquêteur (facultatif)<input type="text" id="qfHint" value="${esc(f.hint||"")}"></label>`}
    </div>
    <h3>Condition d'affichage</h3>
    ${b&&b.when&&!b.rule?`<p class="muted">Cette question a une condition intégrée qui ne se modifie pas.</p>`:`
    <div class="formgrid">
      <label class="full">Afficher cette question<select id="qfRk"><option value="">Toujours</option>${before.map(x=>`<option value="${esc(x.k)}" ${x.k===rk?"selected":""}>Seulement si « ${esc(x.q)} »…</option>`).join("")}</select></label>
      ${rk?`<label>Condition<select id="qfOp"><option value="eq" ${f.rule.op==="eq"?"selected":""}>est égale à</option><option value="neq" ${f.rule.op==="neq"?"selected":""}>est différente de</option><option value="filled" ${f.rule.op==="filled"?"selected":""}>a reçu une réponse</option></select></label>
        ${f.rule.op!=="filled"?`<label>Réponse<select id="qfRv">${(src?.opts||[]).map(o=>`<option ${o===f.rule.v?"selected":""}>${esc(o)}</option>`).join("")}</select></label>`:"<span></span>"}`:""}
    </div>`}
    <div class="row" style="margin-top:16px"><button class="btn primary" id="qfSave">${isNew?"Ajouter la question":"Enregistrer"}</button><span class="muted" style="font-size:.88rem">La modification sera visible des enquêteurs après publication.</span></div>`;
    $("#scrim").hidden=false;$("#drawer").hidden=false;
    $("#qfClose").onclick=closeDrawer;
    const grab=()=>{f.q=$("#qfQ").value.trim();if(!base)f.type=$("#qfType").value;if(!$("#qfReq").disabled)f.req=$("#qfReq").checked;
      if($("#qfOpts")&&!base){f.opts=$("#qfOpts").value.split("\n").map(x=>x.trim()).filter(Boolean);const oth=$("#qfOther").checked;f.opts=f.opts.filter(o=>o!=="Autre");if(oth){f.opts.push("Autre");f.other=1}else delete f.other}
      if($("#qfUnit"))f.unit=$("#qfUnit").value.trim();if($("#qfPh"))f.ph=$("#qfPh").value.trim();if($("#qfMin"))f.min=num($("#qfMin").value)||undefined;if($("#qfHint"))f.hint=$("#qfHint").value.trim();
      if($("#qfRk")){const k=$("#qfRk").value;if(!k)delete f.rule;else{f.rule=f.rule&&f.rule.k===k?f.rule:{k,op:"eq",v:""};if($("#qfOp"))f.rule.op=$("#qfOp").value;if($("#qfRv"))f.rule.v=$("#qfRv").value;
        if(f.rule.op!=="filled"&&!f.rule.v){const sx=before.find(x=>x.k===k);f.rule.v=(sx?.opts||[])[0]||""}}}};
    $("#qfType").onchange=()=>{grab();if(QCHOICE.includes(f.type)&&!f.opts)f.opts=[];draw()};
    if($("#qfRk"))$("#qfRk").onchange=()=>{grab();draw()};
    if($("#qfOp"))$("#qfOp").onchange=()=>{grab();draw()};
    $("#qfSave").onclick=()=>{grab();
      if(f.q.length<3)return toast("Saisissez l'intitulé de la question.");
      if(QCHOICE.includes(f.type)&&(f.opts||[]).filter(o=>o!=="Autre").length<2)return toast("Indiquez au moins deux réponses possibles.");
      if(!QCHOICE.includes(f.type)){delete f.opts;delete f.other}
      if(isNew)c.sections[si].f.push(f);else c.sections[si].f[fi]=f;
      closeDrawer();qMark()};
  };
  draw();
}

async function qPublish(){
  const c=QE.cfg;
  if(!c.sections.length)return toast("Le questionnaire doit contenir au moins une rubrique.");
  const empty=c.sections.findIndex(s=>!s.f.length);if(empty>=0)return toast(`La rubrique ${empty+1} est vide : ajoutez une question ou supprimez-la.`);
  if(!confirm(`Publier la version ${(QE.pub?.version||0)+1} du questionnaire ?\n\nLes enquêteurs la recevront à leur prochaine ouverture de l'application avec du réseau. Les fiches déjà saisies ne sont pas modifiées.`))return;
  const {data,error}=await SB.rpc("publier_questionnaire",{p_config:c});
  if(error)return toast("Publication impossible : "+error.message);
  const cfg={...c,version:data};LS.set("qcfg",cfg);applyQuestionnaire(cfg);
  QE.dirty=false;await loadQ();renderQEditor();toast(`Version ${data} publiée.`);
}

async function qHistory(){
  const {data,error}=await SB.from("questionnaire_versions").select("version,published_at,published_by,config").order("version",{ascending:false}).limit(50);
  if(error)return toast("Historique indisponible : "+error.message);
  $("#drawer").classList.add("wide");
  $("#drawer").innerHTML=`<div class="row" style="justify-content:space-between"><h2 id="drTitle">Historique des versions</h2><button class="btn small" id="qhClose">Fermer</button></div>
    <p class="muted">Chaque fiche enregistre le numéro de version du questionnaire utilisé. Restaurer une version la recharge dans la copie de travail ; elle n'est publiée qu'après confirmation.</p>
    ${(data||[]).map(v=>`<div class="relance"><div><b>Version ${v.version}</b><div class="muted" style="font-size:.85rem">${new Date(v.published_at).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"})}${v.published_by?" · "+esc(v.published_by):""} · ${v.config.sections.reduce((s,x)=>s+x.f.filter(f=>f.actif!==false).length,0)} question(s)</div></div><button class="btn small" data-rest="${v.version}">Restaurer dans l'éditeur</button></div>`).join("")||`<p class="muted">Aucune version publiée : le questionnaire d'origine est en service.</p>`}`;
  $("#scrim").hidden=false;$("#drawer").hidden=false;$("#qhClose").onclick=closeDrawer;
  document.querySelectorAll("[data-rest]").forEach(b=>b.onclick=()=>{const v=data.find(x=>x.version==b.dataset.rest);QE.cfg=JSON.parse(JSON.stringify(v.config));closeDrawer();qMark();toast(`Version ${v.version} chargée dans l'éditeur : publiez pour la remettre en service.`)});
}
