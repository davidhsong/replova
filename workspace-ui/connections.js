const appDescriptions = {
  Slack: "Read shift handoffs and send approved instructions to a channel.",
  "Microsoft Teams": "Bring operations channels into an issue and send team updates.",
  Discord: "Read shift discussions and post approved follow-ups.",
  Homebase: "Check the manager-approved roster for the people on shift.",
  "Google Drive": "Find the policy or procedure that applies to a customer report.",
  Gmail: "Read service correspondence and prepare vendor quote requests.",
  "Google Calendar": "Check service windows and confirm approved appointments.",
  Outlook: "Review operations email and prepare replies for your team.",
  iMessage: "Private Messages conversations have no supported connection."
};
const appFilters = ["All apps","Connected","Available"];
function appMark(name) {
  const src=APP_LOGOS[name];
  return src?'<span class="appMark realMark"><img src="'+src+'" alt=""></span>':icon("blocks",20);
}
function connectionDirectory() {
  const filter=ui.appFilter||"All apps", query=(ui.appQuery||"").trim().toLowerCase();
  const rows=connectorDefs.filter(([name,cat])=>{
    const status=B().cons[name].status;
    return (filter==="All apps" || (filter==="Connected"?(status==="Connected"||(status==="Syncing"&&B().cons[name].refreshing)):["Disconnected","Error"].includes(status))) &&
      (name+" "+cat+" "+appDescriptions[name]).toLowerCase().includes(query);
  }).sort((a,b)=>a[0].localeCompare(b[0]));
  if(!rows.length)return empty("No matching apps","Try another name or choose All apps.","search");
  return '<div class="appGrid">'+rows.map(([name,category])=>{
    const c=B().cons[name], connected=c.status==="Connected";
    return '<button class="appCard"'+a("integration",name)+'><div class="appCardTop">'+appMark(name)+
      '<span class="appStatus'+(c.status==="Syncing"?" is-syncing":"")+'">'+(connected?icon("check",13):"")+esc(c.status==="Syncing"?syncProgress(c):c.status==="Disconnected"?"Available":c.status)+'</span></div><h3>'+
      esc(name)+'</h3><p>'+esc(appDescriptions[name])+'</p><div class="appCardFoot"><small>'+esc(category)+'</small>'+icon("arrow-up-right",15)+'</div></button>';
  }).join("")+'</div>';
}
function integrationsPage(){
  return '<section class="connectionsPage">'+pageHead("Connections","Choose the apps Replova can use to investigate issues and carry out approved work.")+
    '<div class="directoryTools">'+tabs(appFilters.map(n=>[n,n]),"app-filter",ui.appFilter||"All apps")+
    '<label class="appSearch">'+icon("search",16)+'<input id="appQuery" type="search" aria-label="Search apps" placeholder="Search apps" value="'+esc(ui.appQuery||"")+'"></label></div>'+
    '<div id="appResults">'+connectionDirectory()+'</div><p class="directoryNote">'+icon("lock-keyhole",14)+' Connections and actions are authorized in this workspace.</p></section>';
}
