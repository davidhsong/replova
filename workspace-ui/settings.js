const settingsSections = [
  {name:"Business", slug:"business", icon:"building-2", group:"Workspace", description:"Business identity and locations."},
  {name:"Team & account", slug:"team", icon:"users", group:"Workspace", description:"Your profile and the people in this workspace."},
  {name:"Automation", slug:"automation", icon:"route", group:"Controls", description:"Choose what Replova can do and when it needs your approval."},
  {name:"Preferences", slug:"preferences", icon:"sliders-horizontal", group:"Controls", description:"Appearance and notifications."},
  {name:"Privacy & security", slug:"privacy", icon:"shield-check", group:"Controls", description:"Customer data, notification privacy and connected access."},
  {name:"Billing", slug:"billing", icon:"credit-card", group:"Purchases", description:"Subscription, payment methods and billing activity."},
  {name:"Order hardware", slug:"hardware", icon:"package", group:"Purchases", description:"Order NFC placards and stickers for your locations."}
];
const settingsIndex = [
  ["business","identity","Business identity","name logo photograph picture brand workspace time zone timezone"],
  ["business","locations","Locations","address branch site add business location"],
  ["team","account","Your account","owner personal profile email display name"],
  ["team","members","Workspace members","team role permission manage staff invite access"],
  ["automation","autonomy","Automation level","AI autonomy manual review only assisted advanced"],
  ["automation","approvals","Approval rules","employee messages tasks reminders quotes bookings schedule policy"],
  ["automation","spending","Spending limit","maximum booking amount cap budget"],
  ["preferences","appearance","Appearance","light dark theme color"],
  ["preferences","notices","Notifications","alerts failures approvals updates employee vendor responses"],
  ["privacy","retention","Data retention","policy retention period days privacy delete customer data"],
  ["privacy","excerpts","Notification privacy","hide customer feedback excerpts previews"],
  ["privacy","access","Connected access","security permissions session credentials integrations"],
  ["billing","plan","Subscription plan","tier pricing upgrade downgrade monthly subscription cancel membership refund prorate renewal end restart"],
  ["billing","primary","Primary card","default payment method change credit debit replace billing"],
  ["billing","backup","Backup card","secondary fallback payment method credit debit replace"],
  ["billing","activity","Billing activity","receipts purchase history plan changes"],
  ["hardware","products","Order Tap or Dot","NFC stickers dots placards taps tabs order supplies cart shop checkout bundle dimensions sizes specifications"],
  ["hardware","orders","Hardware order history","shipping delivery receipts purchases order tracking"]
];
function settingHits(query){
  const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if(!terms.length)return [];
  return settingsIndex.filter(row=>terms.every(term=>row.join(" ").toLowerCase().includes(term)));
}
function settingResultRows(query){
  const hits=settingHits(query);
  return hits.length?hits.map(([slug,anchor,title])=>{
    const section=settingsSections.find(s=>s.slug===slug);
    return '<button class="settingHit"'+a("open-setting",slug+"/"+anchor)+'>'+icon(section.icon,16)+'<span><b>'+esc(title)+'</b><small>'+esc(section.name)+'</small></span>'+icon("chevron-right",14)+'</button>';
  }).join(""):'<p class="settingNoMatch">No matching settings. Try “card”, “member” or “approval”.</p>';
}
function showSettingResults(value){
  const results=$("#settingsResults");
  if(!results)return;
  ui.settingsQuery=value;
  results.hidden=!value.trim();
  $("#settingsQuery").setAttribute("aria-expanded",String(!results.hidden));
  if(!results.hidden)refreshResults(results,settingResultRows(value),"text");
}
function focusSetting(){
  if(ui.page!=="Settings"||!ui.settingAnchor)return;
  const target=document.getElementById("setting-"+ui.settingAnchor);
  if(target){target.focus({preventScroll:true});target.scrollIntoView({block:"nearest"})}
}
function openSetting(ref){
  const [slug,anchor]=ref.split("/");
  if(!settingsSections.some(s=>s.slug===slug))return;
  if(ui.modal)closeDialog(true);
  ui.mobile=false;ui.settingsQuery="";
  const path="Settings/"+slug+(settingsIndex.some(r=>r[0]===slug&&r[1]===anchor)?"/"+anchor:"");
  if(location.hash.slice(1)===path){readRoute();render();focusSetting()}else location.hash=path;
}
function settingTitle(id,title){
  return '<h3 tabindex="-1" id="setting-'+id+'">'+esc(title)+'</h3>';
}
function settingBlock(anchor,name,body,action=""){
  return '<section class="settingBlock"><div class="settingHeading">'+settingTitle(anchor,name)+action+'</div>'+body+'</section>';
}
function settingsRail(active){
  let group="";
  const links=settingsSections.map(s=>{
    const label=group!==s.group?'<div class="railGroup">'+s.group+'</div>':"";
    group=s.group;
    return label+'<button type="button" class="railItem" aria-current="'+(active===s?"page":"false")+'"'+a("open-setting",s.slug)+'>'+icon(s.icon,16)+esc(s.name)+'</button>';
  }).join("");
  const query=ui.settingsQuery||"";
  return '<aside class="settingsRail" aria-label="Settings navigation"><div class="settingFind"><label>'+icon("search",15)+'<input id="settingsQuery" aria-label="Find a setting" aria-controls="settingsResults" aria-expanded="'+!!query.trim()+'" type="search" value="'+esc(query)+'" placeholder="Find a setting"></label><div id="settingsResults" class="settingHits" '+(!query.trim()?"hidden":"")+'>'+ (query.trim()?settingResultRows(query):"")+'</div></div><nav aria-label="Settings sections">'+links+'</nav><label class="mobileSetting"><span class="sr">Settings section</span><select id="settingsSection">'+settingsSections.map(s=>opt(s.slug,active.slug,s.name)).join("")+'</select></label></aside>';
}
function settingCheck(name,label,description,checked,locked=false){
  return '<label class="optionLine"><span><b>'+esc(label)+'</b>'+(description?'<small>'+esc(description)+'</small>':"")+'</span><input type="checkbox" name="'+name+'" '+(checked?"checked ":"")+(locked?"disabled":"")+'></label>';
}
function workspaceSettings(section){
  const b=B(),s=b.settings;
  switch(section.slug){
    case "business":
      return settingBlock("identity","Business identity",'<div class="brandLine">'+businessAvatar(b)+'<span><b>'+esc(b.name)+'</b><small>Workspace logo</small></span>'+btn("Change logo","modal","brand-photo","","btn")+'</div>'+form("business-profile",field("Business name",inp("name",b.name,'required maxlength="90"'))+line("Workspace time zone",s.timezone==="America/Los_Angeles"?"Pacific Time (Los Angeles)":esc(s.timezone)),"Save business name"))+
        settingBlock("locations","Locations",b.locs.map(l=>'<div class="ownerRow">'+icon("map-pin",16)+'<span>'+esc(l)+'</span></div>').join("")+(HOSTED.unassigned||[]).map(site=>'<div class="ownerRow">'+icon("map-pin",16)+'<span>'+esc(site.name)+'</span>'+btn("Confirm location","confirm-location",site.id,"check")+'</div>').join(""),btn("Add location","modal","new-location","plus"));
    case "team":
      return settingBlock("account","Your account",form("profile",'<div class="fieldPair">'+field("Display name",inp("name",b.profile.name,'required maxlength="80"'))+field("Email address",inp("email",b.profile.email,HOSTED?"readonly":"required","email"))+'</div>',"Save account"))+
        settingBlock("members","Workspace members",b.team.map(([n,role],i)=>'<div class="memberLine"><span class="memberDisc" aria-hidden="true">'+esc(n.trim().split(/\s+/).slice(0,2).map(w=>w.charAt(0)).join(""))+'</span><span class="grow"><b>'+esc(n)+'</b><small>'+esc(role)+'</small></span>'+(i?ib("Edit role for "+n,"member-role",i,"pencil"):'<span class="roleTag">You</span>')+'</div>').join("")+'<details class="roleDisclosure"><summary>What can each role do?</summary><div class="roleDescription"><p>Owners approve spending and manage access. Managers review issues and edit instructions. Shift leads acknowledge assigned actions.</p></div></details>',btn("Add member","modal","new-member","plus"));
    case "automation": {
      const levels=[["Review only","Review each external action before it is sent."],["Assisted automation","Allow approved routine actions within your rules."],["Advanced automation","Allow multi-step work within your rules and spending limit."]];
      const body=settingBlock("autonomy","Automation level",'<fieldset class="choiceList"><legend class="sr">Automation level</legend>'+levels.map(([name,desc])=>'<label class="choice"><input type="radio" name="level" value="'+esc(name)+'" '+(s.level===name?"checked":"")+'><span><b>'+name+'</b><small>'+desc+'</small></span></label>').join("")+'</fieldset>')+
        settingBlock("approvals","Require approval for",Object.entries(rules).map(([k,title])=>settingCheck(k,title,k==="booking"?"Always requires owner approval.":"",s.rules[k]||k==="booking",k==="booking")).join(""))+
        settingBlock("spending","Spending limit",field("Maximum booking amount (USD)",inp("limit",s.limit,'required min="0" max="100000" step="1"',"number"),"A booking above this amount requires you to raise the limit."));
      return form("autonomy",body,"Save automation rules");
    }
    case "preferences":
      return settingBlock("appearance","Appearance",'<div class="appearanceChoices" role="group" aria-label="Color theme">'+["light","dark"].map(t=>'<button class="themeChoice" aria-pressed="'+(db.theme===t)+'"'+a("set-theme",t)+'><span class="themeSwatch '+t+'" aria-hidden="true"><i></i><i></i></span>'+esc(t==="light"?"Light":"Dark")+(db.theme===t?icon("check",14):"")+'</button>').join("")+'</div>')+
        settingBlock("notices","Notifications",form("preferences",settingCheck("alerts","Approval requests","When an action needs your decision.",s.alerts)+settingCheck("failures","Failed actions","When an action needs a retry.",s.failures)+settingCheck("updates","Employee and vendor responses","When a reply arrives on an open issue.",s.updates),"Save notifications"));
    case "privacy":
      return form("privacy",settingBlock("retention","Data retention",field("Retention period",select("retention",["30 days","90 days","180 days"],s.retention),"Saved workspace policy preference."))+settingBlock("excerpts","Notification privacy",settingCheck("private","Hide customer excerpts","Keep customer feedback text out of notification previews.",s.private)),"Save data policy")+
        settingBlock("access","Connected access",line("Session","Verified business account")+line("External credentials",Object.values(b.cons).some(c=>c.grants?.length)?"Encrypted on server":"None stored")+btn("Review app permissions","nav","Integrations","shield-check","textbtn permissionsLink"));
    case "billing":return billingSettings();
    case "hardware":return hardwareSettings();
  }
}
function settingsPage(){
  const section=settingsSections.find(s=>s.name===ui.settings)||settingsSections[0];
  return pageHead("Settings","Manage "+B().name+" and your account.")+'<div class="settingsLayout">'+settingsRail(section)+'<div class="settingscontent ownerPanel"><header class="settingIntro"><h2 tabindex="-1">'+esc(section.name)+'</h2><p>'+esc(section.description)+'</p></header>'+workspaceSettings(section)+'</div></div>';
}
document.addEventListener("keydown",e=>{
  if(e.target.id==="settingsQuery"&&["Enter","ArrowDown"].includes(e.key)){
    const first=$("#settingsResults:not([hidden]) button");
    if(first){e.preventDefault();e.key==="Enter"?first.click():first.focus()}
  }
  if(e.key==="Escape"&&e.target.closest?.(".settingFind")){
    e.stopImmediatePropagation();const input=$("#settingsQuery");input.value="";showSettingResults("");input.focus()
  }
},true);
document.addEventListener("click",e=>{
  if(ui.settingsQuery&&!e.target.closest(".settingFind")&&$("#settingsQuery")){$("#settingsQuery").value="";showSettingResults("")}
});
