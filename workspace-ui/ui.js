
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const a=(id,ref="")=>' data-act="'+esc(id)+'" data-ref="'+esc(ref)+'"';
const icon=(name,size=18)=>'<svg class="icon" aria-hidden="true" width="'+size+'" height="'+size+
'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[name]||ICONS.circle)+'</svg>';
const btn=(txt,id,ref="",ico="",cl="btn")=>'<button type="button" class="'+cl+'"'+a(id,ref)+'>'+(ico?icon(ico,16):"")+esc(txt)+'</button>';
const ib=(name,id,ref,ico,cl="iconbtn")=>'<button type="button" title="'+esc(name)+'" aria-label="'+esc(name)+'" class="'+cl+'"'+a(id,ref)+'>'+icon(ico)+'</button>';
const pill=(label,tone="muted",ico="")=>'<span class="pill '+tone+(label==="Syncing"?" is-syncing":"")+'">'+(ico?icon(ico,13):'<i></i>')+esc(label)+'</span>';
const opt=(v,sel,label=v)=>'<option value="'+esc(v)+'" '+(v===sel?"selected":"")+'>'+esc(label)+'</option>';
const select=(name,values,sel)=>'<select name="'+esc(name)+'">'+values.map(v=>opt(v,sel)).join("")+'</select>';
const field=(label,input,hint="")=>'<label class="field"><span>'+esc(label)+'</span>'+input+(hint?'<small>'+esc(hint)+'</small>':"")+'</label>';
const inp=(name,value="",re="required",type="text")=>'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+re+'>';
const textArea=(name,value)=>'<textarea name="'+name+'" required rows="4">'+esc(value)+'</textarea>';
const form=(name,content,label,ref="")=>'<form data-form="'+name+'" data-ref="'+esc(ref)+'">'+content+'<div class="formFoot"><button class="btn primary" type="submit">'+esc(label)+'</button></div></form>';
const empty=(name,txt,ico="inbox")=>'<div class="empty">'+icon(ico,26)+'<h3>'+esc(name)+'</h3><p>'+esc(txt)+'</p></div>';
const info=(title,body)=>'<div class="notice">'+icon("info",18)+'<div><strong>'+esc(title)+'</strong><p>'+esc(body)+'</p></div></div>';
const statTile=(x)=>'<span class="tile '+esc(x.tone)+'">'+icon(x.icon,20)+'</span>';
const meta=(ico,txt)=>'<span class="meta">'+icon(ico,14)+esc(txt)+'</span>';
const line=(k,v)=>'<div class="kv"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>';
const tabs=(items,id,active)=>'<div class="tabs">'+items.map(([key,label,n])=>'<button class="'+(active===key?"active":"")+'" aria-pressed="'+(active===key)+'"'+a(id,key)+'>'+esc(label)+(n===undefined?"":'<small>'+n+'</small>')+'</button>').join("")+'</div>';
const navIcons={Overview:"panels-top-left",Issues:"layers-3",Feedback:"message-square-text",Savings:"clock",Devices:"nfc",Integrations:"blocks",Settings:"settings-2"};
let ui={
  page:"Overview",
  overviewPeriod:"7",
  issue:"",
  tab:"Overview",
  group:"attention",
  selectedCase:"",
  pinnedCase:"",
  reading:false,
  q:"",
  sev:"All priorities",
  sort:"Priority",
  fQ:"",
  rating:"Any rating",
  cat:"All categories",
  dev:"All devices",
  date:"All dates",
  sentiment:"All feedback",
  settings:"Business",
  mobile:false,
  chat:false,
  expanded:false,
  focusIssue:"",
  feedbackLimit:15,
  modal:null
};
let modalStack=[],returnFocus=null;
const searchShortcut=typeof navigator!=="undefined" && /Mac|iPad|iPhone/.test(navigator.platform||"")?"⌘ K":"Ctrl K";
let tToast;
function toast(msg){
  const el=$("#toast");
  el.textContent=msg;
  el.classList.add("show");
  clearTimeout(tToast);
  tToast=setTimeout(()=>el.classList.remove("show"),2800);
  const ds=$("#dialogStatus");
  if(ds)ds.textContent=msg;
  $("#announcer").textContent=msg
}
function closeDialog(all=false){
  const d=$("#dialog");
  openPicker?.close();

  paintedDialog="";
  if(modalStack.length&&!all){
    ui.modal=modalStack.pop();
    drawDialog();
    return
  }
  modalStack=[];
  ui.modal=null;
  if(d.open)d.close();
  if(returnFocus&&returnFocus.isConnected)returnFocus.focus();else $("main h1")?.focus({preventScroll:true})
}
function modal(type,ref="",nested=true){
  if(ui.modal&&nested)modalStack.push(ui.modal);else if(!nested)modalStack=[];
  if(!$("#dialog").open)returnFocus=document.activeElement;
  ui.modal={type,ref};
  drawDialog()
}
function drawDialog(){
  const d=$("#dialog");
  let [title,sub,body,wide]=dialogContent(ui.modal.type,ui.modal.ref);
  d.className=wide?"wide":"";
  const html='<div class="dialogHead"><div>'+(sub?'<div class="eyebrow">'+esc(sub)+'</div>':"")+'<h2 id="dlgTitle">'+esc(title)+'</h2></div>'+ib("Close dialog","close","","x")+
  '</div><div class="dialogBody">'+body+
  '</div><div id="dialogStatus" class="dialogStatus" role="status"></div>';
  const key=[db.business,ui.modal.type,ui.modal.ref,ui.modal.type==="signup"?signup?.step:""].join("|");
  const entering=!d.open||paintedDialog!==key;
  if(entering)presented.delete(d);
  const changed=patchContent(d,html,key,!entering);
  paintedDialog=key;
  if(!d.open)d.showModal();
  if(changed)enterMotion(d.querySelector(".dialogBody"));
  prepareControls();
  if(!entering)return;
  const input=d.querySelector("[autofocus]");
  if(input)input.focus();else d.querySelector("button")?.focus()
}
function nav(page,issue="",tab="Overview"){
  if(ui.modal)closeDialog(true);
  let path=encodeURIComponent(page)+(issue?"/"+encodeURIComponent(issue)+"/"+encodeURIComponent(tab):"");
  if(location.hash.slice(1)!==path){
    location.hash=path
  } else{
    readRoute();
    render()
  }
  ui.mobile=false
}
function readRoute(){
  if(HOSTED.preview)return;
  let [p,i,t]=(location.hash.slice(1)||"Overview").split("/").map(s=>{
    try{
      return decodeURIComponent(s)
    }catch{
      return ""
    }
  });
  ui.page=p==="Connections"?"Integrations":navIcons[p]?p:"Issues";
  ui.settingsQuery="";
  ui.settingAnchor="";
  if(ui.page==="Settings"){
    const section=settingsSections.find(s=>s.slug===i)||settingsSections[0];
    ui.settings=section.name;
    if(settingsIndex.some(row=>row[0]===section.slug&&row[1]===t))ui.settingAnchor=t;
  }
  ui.issue=ui.page==="Issues"&&getIssue(i)?i:"";
  ui.tab=["Overview","Evidence","Plan","Activity","Outcome"].includes(t)?t:"Overview";
  if(ui.issue){
    ui.selectedCase=ui.issue;
    ui.focusIssue=ui.issue;
    const x=getIssue(ui.issue);
    if(db.location!=="All locations"&&x.loc!==db.location)db.location=x.loc
  }
}
function side(){
  const list=(title,pages)=>'<div class="navgroup"><div class="navlabel">'+title+'</div>'+pages.map(p=>'<button class="navitem '+(ui.page===p?"chosen":"")+'" title="'+(p==="Integrations"?"Connections":p)+'" '+(HOSTED.preview&&p!=="Overview"?'aria-disabled="true" ':'')+a("nav",p)+'>'+icon(navIcons[p],18)+'<span>'+(p==='Issues'?'Issue inbox':p==='Integrations'?'Connections':p)+'</span>'+(p==="Issues"&&ui.page!=="Issues"?'<small>'+scoped(B().issues).filter(x=>stageGroup(x.stage)==="attention").length+'</small>':"")+'</button>').join("")+'</div>';
  const navHidden=(HOSTED.preview&&["waiting","console"].includes(document.documentElement.dataset.sampleStage))||
    (typeof matchMedia==="function"&&matchMedia("(max-width:820px)").matches&&!ui.mobile);
  return '<aside id="workspace-sidebar" class="sidebar" '+(navHidden?"inert":"")+' ><div class="brand"><img src="'+LOGO+
  '" alt="Replova"><strong>Replova</strong></div><button class="searchLink" aria-label="Search workspace" title="Search workspace"'+a("modal","search")+'>'+icon("search",17)+
  '<span>Search</span><kbd>'+searchShortcut+'</kbd></button>'+list("Workspace",["Overview","Issues","Feedback","Savings"])+list("Management",["Devices","Integrations","Settings"])+
  '<div class="sidebottom"><button class="navitem"'+a("modal","help")+' title="Help & shortcuts">'+icon("circle-help",18)+
  '<span>Help & shortcuts</span></button><button class="account"'+a("modal","account")+'>' +businessAvatar(B())+'<span><b>'+esc(B().profile.name)+
  '</b><small>Workspace owner</small></span>'+icon("chevrons-up-down",14)+'</button></div></aside>'
}
function header(){
  return '<header class="top"><div class="crumb">'+ib("Open navigation","mobile","","menu","mobilemenu iconbtn")+'<button class="workspaceSwitch"'+a("modal","business")+'>'+icon("building-2",15)+'<span>'+esc(B().name)+'</span>'+icon("chevrons-up-down",12)+'</button><i>/</i><b>'+esc(ui.page==="Issues"?"Issue inbox":ui.page==="Integrations"?"Connections":ui.page)+'</b>'+(ui.issue?'<i>/</i><b>'+esc(ui.issue)+'</b>':"")+
  '</div><div class="topactions"><button class="locbtn"'+a("modal","location")+'>'+icon("map-pin",15)+'<span>'+esc(db.location)+'</span>'+icon("chevron-down",13)+
  '</button>'+themeControl()+'<button class="bell iconbtn" title="Notifications" aria-label="Notifications"'+a("modal","notifications")+'>'+icon("bell",18)+(B().notices.some(n=>!n.read&&scoped(B().issues).some(i=>i.id===n.issue))?'<i></i>':"")+
  '</button><button class="askbtn" aria-label="Ask Replova" aria-expanded="'+ui.chat+'"'+a("chat")+'>'+appLogo(15)+
  '<span>Ask<span class="askName"> Replova</span></span></button></div></header>'
}
function pageHead(title,sub,action=""){
  return '<div class="page-head"><div><h1 tabindex="-1">'+esc(title)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':"")+'</div>'+action+'</div>'
}
let lastExpanded=false;
function render(){
  if(membershipEnded()&&ui.page!=="Integrations"&&(ui.page!=="Settings"||ui.settings!=="Billing")){
    ui.page="Settings";ui.settings="Billing";ui.issue="";ui.settingAnchor="";ui.chat=false;ui.expanded=false;
    if(typeof history!=="undefined")history.replaceState(null,"","#Settings/billing");
  }
  const mount=$("#app");
  const rect=$(".assistant")?.getBoundingClientRect();
  document.documentElement.dataset.theme=db.theme;
  document.documentElement.dataset.workspaceView=ui.page;
  document.body.className=[membershipEnded()?"billing-only":"",db.collapsed?"collapsed":"",ui.mobile?"nav-open":"",ui.chat?"chat-open":"",ui.expanded?"chat-expanded":""].join(" ");
  document.title=(ui.issue&&getIssue(ui.issue)?getIssue(ui.issue).title:ui.page==="Integrations"?"Connections":ui.page==="Settings"?ui.settings+" settings":ui.page)+" | Replova";
  if(ui.page==="tap"){
    if(drawerExit){drawerExit.cancel();drawerExit=null}
    let publicForm=mount.querySelector(".publicform");
    if(!publicForm){mount.innerHTML='<main class="publicform"></main>';publicForm=mount.firstElementChild}
    if(patchContent(publicForm,customerPage(ui.issue),"tap/"+ui.issue,true))enterMotion(publicForm.querySelector(".customer")||publicForm);
    lastSurface="";prepareControls();return;
  }
  if(!mount.querySelector("#main")){
    mount.innerHTML='<aside class="sidebar"></aside><button type="button" class="sidebarEdge" aria-controls="workspace-sidebar"'+a("collapse")+'>'+icon("chevron-left",15)+'</button><button aria-label="Close navigation" class="navshade"'+a("mobile")+'></button><div class="frame"><header class="top"></header><div class="work"><main id="main"></main></div></div>';
  }
  const renderers={Overview:overviewPage,Issues:()=>ui.issue?issuePage(getIssue(ui.issue)):issuesPage(),Savings:savingsPage,Feedback:feedbackPage,Devices:devicesPage,Integrations:integrationsPage,Settings:settingsPage};
  const main=$("#main"),surface=[db.business,db.location,ui.page,ui.issue].join("|");
  const context=surface+"|"+(ui.issue?ui.tab:ui.page==="Settings"?ui.settings:ui.page==="Issues"?ui.group+"/"+ui.selectedCase:"");
  const changed=patchContent(main,renderers[ui.page](),context,true);
  shellPiece($(".sidebar"),side());shellPiece($(".top"),header());
  const sidebarToggle=$(".sidebarEdge"), sidebarLabel=db.collapsed?"Expand sidebar":"Collapse sidebar";
  sidebarToggle.setAttribute("aria-label",sidebarLabel);sidebarToggle.title=sidebarLabel;
  sidebarToggle.setAttribute("aria-expanded",String(!db.collapsed));
  const themeToggle=$(".modeSwitch"), dark=db.theme==="dark";
  themeToggle.setAttribute("aria-checked",String(dark));themeToggle.title=dark?"Switch to light mode":"Switch to dark mode";
  if(changed){
    const target=surface===lastSurface&&main.querySelector(".detailContent,.settingscontent,.caseReader,.appGrid,.savingsPage,.briefMetrics,#feedbackList");
    const visible=target&&target.getClientRects().length?target:null;
    enterMotion(visible||main);
  }
  if(!changed&&lastExpanded&&!ui.expanded)enterMotion(main);
  lastSurface=surface;
  displayDrawer($(".work"),lastExpanded,rect);lastExpanded=ui.expanded;
  if(ui.modal)drawDialog();
  prepareControls();
}

function sync(msg){
  save();
  render();
  if(msg)toast(msg)
}
if(typeof matchMedia==="function")matchMedia("(max-width:820px)").addEventListener("change",()=>{
  ui.mobile=false;
  render()
});
window.addEventListener("hashchange",()=>{
  if(ui.modal)closeDialog(true);
  readRoute();
  render();
  window.scrollTo(0,0);
  if(ui.page==="Settings"){
    if(ui.settingAnchor)focusSetting();
    else (document.querySelector(".settingIntro h2")||$("main h1"))?.focus({preventScroll:true});
  }else $("main h1")?.focus({preventScroll:true})
});
document.addEventListener("keydown",e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){
    e.preventDefault();
    if(!HOSTED.preview&&!membershipEnded())modal("search","",false)
  }
  if(e.key==="Escape"&&!$("#dialog").open){
    ui.mobile=false;
    ui.chat=false;
    ui.expanded=false;
    render()
  }
});
document.addEventListener("cancel",e=>{
  if(e.target.id==="dialog"){
    e.preventDefault();
    closeDialog()
  }
},true);
