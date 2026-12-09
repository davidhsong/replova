const appDescriptions = {
  Slack: "Read shift handoffs and send approved instructions to a channel.",
  "Microsoft Teams": "Bring operations channels into an issue and send team updates.",
  Discord: "Read shift discussions and post approved follow-ups.",
  Homebase: "Check the manager-approved roster for the people on shift.",
  Toast: "Check order counts around customer feedback.",
  "Google Drive": "Share selected Google Docs with your workspace.",
  Gmail: "Share individual messages from the Replova add-on in Gmail.",
  "Google Calendar": "Check service windows and confirm approved appointments.",
  "Google Business Profile": "Connect a business profile to manage customer reviews.",
  Outlook: "Review operations email and prepare replies for your team.",
  iMessage: "Private Messages conversations have no supported connection."
};
const appFilters = ["All apps","Connected","Available"];
const appCategories = {
  Toast:"Point of sale",
  "Google Business Profile":"Reviews"
};
const developingApps = ["Toast","Homebase","Google Business Profile"];
const limitedConnectors = {
  "Google Drive": "Google Drive is currently available to approved Google test accounts.",
  Gmail: "The Gmail add-on is currently available to test accounts. Public installation is pending Google Marketplace review.",
  "Google Calendar": "Google Calendar is currently available in the production pilot workspace.",
  Slack: "Slack is currently available in the production pilot workspace."
};
function connectionAvailability(name) {
  return info("Limited availability",limitedConnectors[name]);
}
const usableAppStatuses = ["Connected","Disconnected","Syncing","Error","Manage"];
function appMark(name) {
  const src=APP_LOGOS[name];
  return src?'<span class="appMark realMark"><img src="'+src+'" alt=""></span>':icon("blocks",20);
}
function connectionDirectory() {
  const filter=ui.appFilter||"All apps", query=(ui.appQuery||"").trim().toLowerCase();
  const catalog=B().cons;
  const categoryOf=(name,label)=>connectorDefs.find(([app])=>app===name)?.[1]||appCategories[name]||label;
  const matchesQuery=(name,label,category)=>[name,label,category,appDescriptions[name]].join(" ").toLowerCase().includes(query);
  const sections=connectorGroups.map(([id,label,names])=>{
    const cards=names.map(name=>{
      const connector=catalog[name];
      const limited=Object.hasOwn(limitedConnectors,name)&&!usableAppStatuses.includes(connector?.status);
      if(!limited&&!usableAppStatuses.includes(connector?.status))return "";
      const category=categoryOf(name,label);
      const {status}=connector, connected=status==="Connected";
      const matches=filter==="All apps" || (filter==="Connected"
        ? connected||(status==="Syncing"&&connector.refreshing)
        : ["Disconnected","Error","Manage"].includes(status));
      if(!matches||!matchesQuery(name,label,category))return "";
      const href=connector.href;
      const tag=href?"a":"button";
      return '<'+tag+' class="appCard"'+(href?' href="'+esc(href)+'"':a("integration",name))+'><div class="appCardTop">'+appMark(name)+
        '<span class="appStatus'+(status==="Syncing"?" is-syncing":"")+'">'+(connected?icon("check",13):"")+esc(limited?"Limited availability":status==="Syncing"?syncProgress(connector):status==="Disconnected"?"Available":status)+'</span></div><h3>'+
        esc(name)+'</h3><p>'+esc(appDescriptions[name])+'</p><div class="appCardFoot"><small>'+esc(category)+'</small>'+icon("arrow-up-right",15)+'</div></'+tag+'>';
    }).join("");
    return cards?'<section class="appGroup" aria-labelledby="connectors-'+id+'"><h2 id="connectors-'+id+'">'+esc(label)+'</h2><div class="appGrid">'+cards+'</div></section>':"";
  }).join("");
  const roadmap=filter==="All apps"?developingApps.filter(name=>!usableAppStatuses.includes(catalog[name]?.status))
    .map(name=>{
      const label=connectorGroups.find(([, ,apps])=>apps.includes(name))?.[1]||"";
      const category=categoryOf(name,label);
      if(!matchesQuery(name,label,category))return "";
      return '<article class="appCard futureApp">'+appMark(name)+'<h3>'+esc(name)+'</h3><p>'+esc(appDescriptions[name])+
        '</p><div class="appCardFoot"><small>'+esc(category)+'</small></div></article>';
    }).join(""):"";
  const available=sections?'<section class="appDirectory" aria-label="Available integrations">'+sections+'</section>':"";
  const future=roadmap?'<section class="appGroup futureApps" aria-labelledby="connectors-future"><h2 id="connectors-future">Future integrations</h2>'+
    '<div class="appGrid">'+roadmap+'</div></section>':"";
  return available+future||empty("No matching apps","Try another name or choose All apps.","search");
}
function integrationsPage(){
  return '<section class="connectionsPage">'+pageHead("Connections","Choose the apps Replova can use to investigate issues and carry out approved work.")+
    workspaceDocuments()+
    '<div class="directoryTools">'+tabs(appFilters.map(n=>[n,n]),"app-filter",ui.appFilter||"All apps")+
    '<label class="appSearch">'+icon("search",16)+'<input id="appQuery" type="search" aria-label="Search apps" placeholder="Search apps" value="'+esc(ui.appQuery||"")+'"></label></div>'+
    '<div id="appResults">'+connectionDirectory()+'</div><p class="directoryNote">'+icon("lock-keyhole",14)+' Connections and actions are authorized in this workspace.</p></section>';
}

let documentBusy=false, documentNotice="";
const documentEndpoint="/api/dashboard/connections/documents";
function workspaceDocuments(){
  const rows=(B().documents||[]).map(row=>'<li class="plainRow contextRecord"><div><a href="'+esc(row.href)+'" target="_blank" rel="noopener noreferrer">'+
    esc(row.title)+'</a><small>Added '+esc(stamp(Date.parse(row.syncedAt),true))+'</small></div>'+
    (membershipEnded()?"":btn("Remove","document-remove-review",row.id,"trash-2","btn"))+'</li>').join("");
  const control=membershipEnded()?"":'<div class="documentDrop" id="workspaceDocumentDrop">'+icon("folder-plus",22)+
    '<div><strong>Drop PDFs or text files here</strong><p>Up to 3.5 MB per file. PDFs need selectable text.</p></div>'+
    '<button type="button" class="btn primary" data-act="document-browse"'+(documentBusy?' disabled':'')+'>Choose files</button>'+
    '<input hidden type="file" id="workspaceDocumentInput" accept=".pdf,.txt,application/pdf,text/plain" multiple></div>';
  return '<section class="workspaceDocuments" aria-labelledby="workspaceDocumentsTitle"><h2 id="workspaceDocumentsTitle">Uploaded documents</h2>'+
    '<p>Use files from this device as private context for Ask Replova and action planning. Replova stores the extracted text and sends relevant excerpts to OpenAI when drafting answers.</p>'+
    control+'<p role="status" class="documentNotice">'+esc(documentNotice)+'</p>'+
    (rows?'<ul class="contextSelection">'+rows+'</ul>':'<p class="muted">No uploaded documents yet.</p>')+'</section>';
}
async function uploadWorkspaceDocuments(files){
  if(documentBusy||membershipEnded()||!files.length)return;
  documentBusy=true;
  documentNotice="Reading selected files…";
  render();
  const failures=[];
  let added=0;
  try {
    for (const file of files){
      try{
        if(!/\.(pdf|txt)$/i.test(file.name))throw Error("Choose a PDF or .txt file.");
        if(file.size>3500000)throw Error("This file is larger than 3.5 MB.");
        const data=new FormData();
        data.append("document",file);
        const response=await fetch(documentEndpoint+"?workspace="+encodeURIComponent(HOSTED.workspace),{method:"POST",body:data,redirect:"error"});
        const result=await response.json();
        if(!response.ok)throw Error(result.error||"The file could not be saved.");
        added++;
      }catch(error){failures.push(file.name+": "+error.message);}
    }
    if(added)await refreshWorkspace();
    documentNotice=[added?countLabel(added,"document")+" ready to use.":"",...failures].filter(Boolean).join(" ");
  }catch{documentNotice="Refresh Connections to see which documents were saved."}
  finally{documentBusy=false;render()}
}
async function removeWorkspaceDocument(id){
  if(documentBusy||membershipEnded())return;
  documentBusy=true;
  try{
    const response=await fetch(documentEndpoint+"?"+new URLSearchParams({workspace:HOSTED.workspace,source:id}),{method:"DELETE",redirect:"error"});
    if(!response.ok)throw Error("Unable to remove the document.");
    await refreshWorkspace();
    documentNotice="Document removed.";
    closeDialog(true);
    render();
  }catch(error){toast(error.message)}
  finally{documentBusy=false}
}
document.addEventListener("change",event=>{
  if(event.target?.id==="workspaceDocumentInput")uploadWorkspaceDocuments(Array.from(event.target.files||[]));
});
document.addEventListener("dragover",event=>{
  const target=event.target?.closest?.("#workspaceDocumentDrop");
  if(target&&event.dataTransfer?.types.includes("Files")){event.preventDefault();target.classList.add("dragging")}
});
document.addEventListener("dragleave",event=>{
  const target=event.target?.closest?.("#workspaceDocumentDrop");
  if(target&&(!(event.relatedTarget instanceof Node)||!target.contains(event.relatedTarget)))target.classList.remove("dragging");
});
document.addEventListener("drop",event=>{
  const target=event.target?.closest?.("#workspaceDocumentDrop");
  if(!target)return;
  event.preventDefault();
  target.classList.remove("dragging");
  uploadWorkspaceDocuments(Array.from(event.dataTransfer?.files||[]));
});

let homebaseChoices=[];
function homebaseDetail(){
  const c=B().cons.Homebase;
  if(!c.configured)return info("Setup pending","Homebase must approve read-only API access for this pilot.");
  return line("Location",c.location||"No location selected")+line("Last successful sync",c.sync?stamp(c.sync):"None")+
    '<div class="actionbar">'+btn(c.location?"Change location":"Choose Homebase location","homebase-choices","","map-pin","btn primary")+
    (c.location?btn("Sync now","homebase-sync","","refresh-cw","btn"):"")+'</div>';
}
async function chooseHomebase(){
  try{
    const result=await requestWorkspace("homebase-locations");
    homebaseChoices=result.locations;
    modal("homebase-choices","Homebase",false);
  }catch(e){toast(e.message)}
}
function homebaseLocationForm(){
  if(!homebaseChoices.length)return info("No locations available","Verify that the Homebase API key has location access.");
  return form("homebase-select",
    field("Replova location",select("loc",B().locs,db.location))+
    field("Homebase location",'<select name="remote">'+homebaseChoices.map(location=>
      '<option value="'+esc(location.id)+'">'+esc(location.name+' · '+location.timezone)+'</option>').join("")+'</select>')+
    field("Scheduled lead role",inp("leadRole","Shift lead","required maxlength=100")),
    "Save location and sync");
}

const contextEndpoint="/api/dashboard/connections/context";
const contextStatus={ready:"Ready",syncing:"Syncing",failed:"Sync failed",unsupported:"Unsupported",unavailable:"Unavailable"};
let selectionPreview, driveNotice, contextBusy=false;

function contextDetail(name){
  const c=B().cons[name], drive=name==="Google Drive";
  const intro=line("Workspace",B().name)+info("Who can use these sources","The owner of this workspace can use selected sources in Ask Replova and action planning.");
  if(!c.configured&&!c.records?.length)return connectionAvailability(name);
  const rows=c.records?.map(row=>{
    const date=drive?row.synced_at:row.original_date;
    const source=drive?"Google Docs":[row.sender,row.origin].filter(Boolean).join(" · ");
    return '<div class="plainRow contextRecord"><div><strong>'+esc(row.title)+'</strong><small>'+
      esc([source,date?stamp(Date.parse(date)):"",contextStatus[row.status]].filter(Boolean).join(" · "))+
      '</small></div>'+btn("Remove","context-remove",row.id,"trash-2","btn")+'</div>';
  }).join("");
  if(!drive)return intro+info("Share from Gmail","Open a message and select Replova in the Gmail sidebar. Choose Add to Replova and confirm. Share later replies individually.")+
    '<div class="actionbar"><a class="btn primary" href="https://mail.google.com/mail/" target="_blank" rel="noopener noreferrer">Open Gmail '+icon("arrow-up-right",15)+'</a></div>'+
    '<h3>Selected messages</h3>'+(rows||'<p>No messages shared yet.</p>');
  const controls=c.configured?(c.status==="Connected"?
    btn("Choose Google Docs","context-pick","","folder-plus","btn primary")+
    (c.records?.length?btn("Sync now","context-sync","","refresh-cw","btn"):""):
    btn(c.email?"Reconnect Google Drive":"Connect Google Drive","context-connect","","link","btn primary")):"";
  const notice=driveNotice?info(driveNotice.title,driveNotice.message)+
    (driveNotice.retry==="connect"&&c.status==="Connected"?btn("Retry connection","context-connect","","link","btn"):""):"";
  return intro+(c.email?line("Google account",c.email):"")+notice+
    info("Choose what to share","Select Google Docs in Google, then review and share them here.")+
    line("Last successful sync",c.sync?stamp(c.sync):"None")+
    '<div class="actionbar">'+controls+(c.email?btn("Disconnect","context-disconnect-review","","unlink","btn"):"")+
    '</div><h3>Selected documents</h3>'+(rows||'<p>No documents selected yet.</p>');
}
async function contextRequest(action, fields={}){
  const res=await fetch(contextEndpoint,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,workspace:HOSTED.workspace,...fields}),redirect:"error"});
  const result=await res.json();
  if(!res.ok)throw Error(result.error||"Unable to update selected sources.");
  return result;
}
async function resumeDriveSelection(){
  contextBusy=true;
  try{
    selectionPreview=await contextRequest("selection");
    driveNotice=null;
    modal("context-preview","Google Drive",false);
  }catch(error){
    driveNotice={title:"Selection unavailable",message:error.message};
    modal("integration","Google Drive",false);
  }finally{contextBusy=false}
}
function contextPreview(){
  return info("Share with "+B().name,"The workspace owner can use these documents in Ask Replova and action planning. Replova sends relevant excerpts to OpenAI when drafting an answer or instruction.")+
    '<ul class="contextSelection">'+selectionPreview.files.map(file=>'<li class="plainRow">'+appMark("Google Drive")+'<strong>'+esc(file.title)+'</strong></li>').join("")+'</ul>'+
    '<div class="actionbar">'+btn("Add to workspace","context-confirm","","plus","btn primary")+
    btn("Cancel","integration","Google Drive","","btn")+'</div>';
}
async function reloadContext(){
  await refreshWorkspace();
  render();
}
async function pollContext(){
  for(let attempt=0;attempt<15;attempt++){
    await new Promise(resolve=>setTimeout(resolve,2000));
    if(ui.page!=="Integrations"&&ui.page!=="Connections")return;
    const res=await fetch(contextEndpoint+"?workspace="+encodeURIComponent(HOSTED.workspace),{cache:"no-store"});
    if(!res.ok||res.redirected)return;
    const context=await res.json();
    B().cons["Google Drive"]=context.drive;
    B().cons.Gmail=context.gmail;
    render();
    if(!context.drive.records.some(row=>row.status==="syncing"))return;
  }
}
async function contextAction(action,ref){
  if(contextBusy)return;
  contextBusy=true;
  try{
    if(action==="context-connect"||action==="context-pick"){
      const result=await contextRequest(action==="context-connect"?"connect":"pick");
      location.assign(result.url);
      return;
    }
    if(action==="context-disconnect-review"){modal("context-disconnect","Google Drive");return}
    const provider=ui.modal?.ref==="Gmail"?"Gmail":"Google Drive";
    const operation=action.slice("context-".length);
    const values=operation==="remove"?{id:ref}:operation==="confirm"?{consent:selectionPreview.consent}:{};
    const saved=await contextRequest(operation,values);
    if(provider==="Google Drive")driveNotice=null;
    await reloadContext();
    modal("integration",provider,false);
    selectionPreview=null;
    const status=operation==="confirm"?(saved.added?"Documents queued for sync.":"No new documents were added."):
      operation==="sync"?"Selected documents queued for sync.":operation==="remove"?"Source removed.":"Google Drive disconnected.";
    toast(status);
    if(operation==="confirm"||operation==="sync")pollContext().catch(()=>undefined);
  }catch(error){toast(error.message||"Unable to update selected sources.")}
  finally{contextBusy=false}
}


let calendarBusy = false;
let calendarChoices = null;
function calendarDetail() {
  const c = B().cons["Google Calendar"], selected = c.selected;
  if (!c.configured) return connectionAvailability("Google Calendar");
  const scope = info("Authorized scope","Only the chosen calendar is used. Ask Replova can cite event titles and times. Event creation requires owner approval.");
  const choices = calendarChoices === null ? "" : calendarChoices.length ?
    form("calendar-select",field("Calendar",'<select name="id" required>'+calendarChoices.map(item=>
      '<option value="'+esc(item.id)+'">'+esc(item.title+" ("+item.timezone+")")+'</option>').join("")+'</select>'),"Share and sync") :
    info("No eligible calendar","The connected Google account must own the dedicated test calendar.");
  return line("Workspace",B().name)+(c.email ? line("Google account",c.email) : "")+scope+
    (selected ? line("Selected calendar",selected.title)+line("Calendar time zone",selected.timezone)+line("Last successful sync",c.sync?stamp(c.sync):"None") : "")+
    '<div class="actionbar">'+(!c.email ? btn("Connect Google Calendar","calendar-connect","","link","btn primary") :
      (calendarChoices===null?btn(selected?"Change calendar":"Choose calendar","calendar-choices","","folder-plus","btn primary"):"")+
      (selected?btn("Sync now","calendar-sync","","refresh-cw")+btn("Remove selection","calendar-remove","","trash-2"):"")+
      btn("Disconnect","calendar-disconnect","","unlink"))+'</div>'+choices;
}
async function calendarAction(action, fields={}) {
  if (calendarBusy) return;
  calendarBusy=true;
  try {
    const response=await fetch("/api/dashboard/connections/calendar",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({workspace:HOSTED.workspace,action:action.slice("calendar-".length),...fields}),redirect:"error"});
    const result=await response.json();
    if (!response.ok) throw Error(result.error||"Google Calendar could not be updated.");
    if(result.url){location.assign(result.url);return}
    calendarChoices=result.calendars||null;
    await refreshWorkspace();
    render();modal("integration","Google Calendar",false);
    if(action==="calendar-select")toast(result.synced?"Calendar authorized and synced.":"Calendar authorized. Use Sync now to try the first sync again.");
  }catch(error){toast(error.message)}finally{calendarBusy=false}
}

function showDriveOutcome(outcome){
  if(outcome==="review"){
    resumeDriveSelection();
    return;
  }
  const connected=B().cons["Google Drive"].status==="Connected";
  const errors={
    error:{title:"Connection attempt failed",retry:"connect",
      message:connected?"This connection attempt did not complete. Your connected account is still available.":"Google Drive could not be connected. Try again."},
    account:{title:"Different Google account",retry:"connect",message:"Reconnect with the Google account shown here."},
    "picker-account":{title:"Different Google account",message:"Choose documents with the connected Google account shown here."},
    "picker-error":{title:"Selection could not be verified",message:"Choose Google Docs again to retry."},
    "picker-unavailable":{title:"Selected document unavailable",message:"Check that the connected Google account can open the document, then choose it again."},
    "picker-unsupported":{title:"Unsupported file type",message:"Choose a native Google Doc."},
    "picker-empty":{title:"No documents selected",message:"Choose a Google Doc and confirm the selection in Google."}
  };
  driveNotice=errors[outcome]||null;
  modal("integration","Google Drive",false);
  const message={connected:"Google Drive connected.",cancelled:"Google Drive connection cancelled.",
    "picker-cancelled":"Document selection cancelled."}[outcome];
  if(message)toast(message);
  if(outcome==="connected")pollContext().catch(()=>undefined);
}
