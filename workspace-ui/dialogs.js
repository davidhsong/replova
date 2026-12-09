
function formDevice(d){
  return form("device",field("Device type",select("type",["Placard","Sticker"],d?.type||"Placard"))+field("Device name",inp("name",d?.name||"",'required maxlength="70" placeholder="e.g. Welcome desk placard"'))+field("Business location",select("loc",B().locs,d?.loc||(db.location==="All locations"?B().locs[0]:db.location)))+field("Physical area",inp("area",d?.area||"",'required maxlength="70" placeholder="e.g. Front entrance"')),""+(d?"Save device":"Create feedback destination"),d?.id||"")
}
function connectDetail(name){
  const defs=connectorDefs.find(c=>c[0]===name),c=B().cons[name];
  if(name==="Slack"&&c.status==="Unavailable")return connectionAvailability(name);
  if(name==="Slack"&&!B().locs.length)return info("Add a location first","Choose which business location can use the Slack channel.")+btn("Add a location","modal","new-location","plus","btn primary");
  return '<div class="integrhead">'+appMark(name)+pill(c.status,c.status==="Connected"?"green":"muted")+'</div>'+line("Can read",defs[3])+line("Can write",defs[4])+(c.workspace?line("Slack workspace",c.workspace):"")+line("Last successful sync",c.sync&&c.status!=="Unavailable"?stamp(c.sync):"None")+info(name==="Homebase"?"Manager-authorized roster snapshot":"Authorized scope",name==="Homebase"?"Roster access requires an authorized workforce connection.":name==="iMessage"?"Private iMessage conversations are unavailable for this integration.":"Only the workspace and location sources selected below contribute to investigations.")+(c.status==="Unavailable"?"":c.status==="Syncing"?'<div role="status" aria-live="polite">'+info(syncProgress(c),c.syncPhase==="records"?"Reading the selected location sources in this demo.":"Checking the selected workspace and its permissions.")+'</div>':c.grants?.length?'<h3>Authorized sources</h3>'+c.sources.map(s=>'<div class="plainRow">'+icon("folder-check",16)+esc(s)+'</div>').join("")+'<div class="actionbar">'+btn("Sync now","sync-connector",name,"refresh-cw","btn primary")+btn("Change channel","connect",name,"sliders-horizontal")+btn("Disconnect","disconnect",name)+'</div>':btn(c.status==="Error"?"Retry connection":name==="Slack"?"Connect Slack":"Review permissions","connect",name,"link","btn primary"))
}
function globalResults(q=""){
  const arr=q.trim()?settingHits(q).map(([slug,anchor,title])=>["Setting",title,"open-setting",slug+"/"+anchor,"settings-2"]):[];
  let b=B();
  scoped(b.issues).forEach(x=>arr.push(["Issue",x.title,"issue",x.id,"layers-3"]));
  scoped(b.feedback).filter(f=>!f.flag).forEach(f=>arr.push(["Feedback",f.body,"feedback",f.id,"message-square-text"]));
  scoped(b.devices).forEach(d=>arr.push(["Device",d.name,"device",d.id,"nfc"]));
  b.locs.forEach(l=>arr.push(["Location",l,"location",l,"map-pin"]));
  scoped(b.issues).forEach(x=>records(x).forEach((s,i)=>{
    if(s.available)arr.push([s.app,s.title+" · "+x.title,"source",x.id+"|"+i,"file-text"])
  }));
  b.chat.filter(m=>m.location===db.location).forEach(m=>arr.push(["Conversation",m.q,"show-chat",m.id,"messages-square"]));
  const matches=arr.filter(r=>r[2]==="open-setting"||(r[0]+" "+r[1]+" "+r[3]).toLowerCase().includes(q.toLowerCase())).slice(0,14);
  return matches.map(([l,t,id,r,ico])=>'<button class="searchresult"'+a(id,r)+'>'+icon(ico,17)+'<span>'+esc(t)+'</span><small>'+esc(l)+'</small></button>').join("")||empty("No results","Try a location, issue title or source name.","search")
}
function dialogContent(type,ref){
  const b=B(),x=getIssue(ref),d=byId(b.devices,ref),f=byId(b.feedback,ref);
  let out=(title,body,sub="",wide=false)=>[title,sub,body,wide];
  switch(type){
  case "membership-options":case "membership-review":case "plans":case "plan-review":case "wallet":return billingDialog(type,ref);
  case "shipping":case "payment":case "order-review":return storeDialog(type,ref);
  case "hardware-review":return out("Review hardware order",purchaseLines(orderTotals(commerce().basket),"standard")+btn("Continue to checkout","place-order","","","btn primary"),"Settings / Order hardware");
  case "verify-outcome":return out("Verify resolution",form("verify",field("Observed outcome",textArea("observation","")),"Verify resolution",ref));
  case "brief-app": case "brief-record": case "brief-outcomes": return overviewDialog(type,ref);
  case "chat-history": return chatHistoryDialog();
  case "delete-chat-review": return deleteChatDialog(ref);

  case "saving-entry": case "hourly-rate": return savingsDialog(type,ref);
  case "brand-photo": return out("Business profile photo",form("brand-photo",businessAvatar(b)+logoFileField(),"Save photo"));
  case "search":
  return out("Search workspace",'<label class="searchBox">'+icon("search",18)+
  '<input autofocus id="globalQuery" aria-label="Search workspace records" placeholder="Search issues, feedback, devices, sources…"></label><div class="searchresults" id="globalResults">'+globalResults()+'</div>',b.name,true);
  case "filters":
  return out("Issue queue filters",form("issue-filters",field("Priority",select("sev",["All priorities","Urgent","High","Medium","Low"],ui.sev))+field("Sort within each status",select("sort",["Priority","Most recent","Most reports"],ui.sort)),"Apply filters"));
  case "feedback-filters":
  return out("Filter feedback",form("feedback-filters",field("Location",select("location",["All locations",...b.locs],db.location))+field("Date",select("date",["All dates","Last 24 hours","Last 7 days","Last 30 days"],ui.date))+field("Device",'<select name="dev">'+opt("All devices",ui.dev)+b.devices.map(d=>opt(d.id,ui.dev,d.name)).join("")+'</select>')+field("Rating",select("rating",["Any rating","1","2","3","4","5"],ui.rating))+field("Category",select("cat",["All categories",...new Set(b.feedback.flatMap(f=>f.tags))],ui.cat)),"Apply filters"));
  case "location":
  return out("Choose location",["All locations",...b.locs].map(l=>'<button class="choose"'+a("location",l)+'>'+icon("map-pin",16)+esc(l)+(l===db.location?icon("check",16):"")+'</button>').join(""),b.name);
  case "business":
  return out(b.name,line("Verified account",HOSTED.email)+(HOSTED.workspaces||[]).filter(w=>w.id!==HOSTED.workspace).map(w=>btn(w.name,"switch-business",w.id,"building-2")).join("")+btn("Business settings","open-setting","business"));
  case "confirm-location": {
    const site=HOSTED.unassigned.find(s=>s.id===ref);
    return out("Confirm business location",line("Business",b.name)+line("Location",site?.name)+btn("Confirm location","attach-location",ref,"check","btn primary"));
  }
  case "notifications":
  {
    const ns=b.notices.filter(n=>scoped(b.issues).some(x=>x.id===n.issue));
    return out("Notifications",(ns.length?btn("Mark all as read","read-all","","check-check","textbtn")+ns.map(n=>'<button class="sourceRow"'+a("notification",n.id)+'>'+icon(n.type==="failure"?"circle-alert":n.type==="approval"?"stamp":"bell",18)+'<span><b>'+esc(n.title)+'</b><small>'+esc(stamp(n.at))+' · '+(n.read?"Read":"Unread")+'</small></span></button>').join(""):empty("You’re up to date","Important decisions and confirmations appear here.","bell")))
  }
  case "help":
  if(HOSTED)return out("Workspace guide",info("Start with your business overview","Review decisions, connect an app or set up a device to collect customer feedback.")+line("Search workspace","Ctrl / ⌘ + K"));
  case "account":
  if(HOSTED)return out(b.profile.name,line("Verified sign-in email",HOSTED.email)+line("Business",b.name)+'<div class="stack">'+btn("Account settings","account-settings","","user-round")+btn("Sign out","logout-verified")+'</div>');
  case "source":
  {
    let [id,n]=ref.split("|"),x=scopedIssue(id),s=x&&records(x).find((record,i)=>String(record.key??i)===n)||x&&/^\d+$/.test(n)&&records(x)[Number(n)];
    if(!s)return out("Source unavailable",empty("Record unavailable","Return to the issue to see current sources."));
    return out(s.title,'<div class="integrhead">'+appMark(s.app)+'<strong>'+esc(s.app)+'</strong>'+pill(s.available?s.fresh:"Access unavailable",s.available?"green":"amber")+'</div>'+line("Authorized location",x.loc)+line("Origin",s.origin)+line("Record date",stamp(s.at))+line("Last connection sync",stamp(b.cons[s.app].sync))+(s.available?'<blockquote>'+esc(s.body)+'</blockquote>':info("Access required","Reconnect the application and authorize this location before viewing the excerpt."))+'<div class="actionbar">'+btn("Open related issue","issue",id,"layers-3")+btn("Review connection","integration",s.app,"link")+'</div>',x.id)
  }
  case "feedback":
  return out("Customer submission",feedbackDetail(f),f.id);
  case "associate":
  return out("Edit linked issues",form("associate",b.issues.filter(x=>x.loc===f.loc).map(x=>'<label class="checkRow"><span>'+esc(x.title)+'</span><input type="checkbox" name="issue" value="'+esc(x.id)+'" '+(f.issues.includes(x.id)?"checked":"")+(f.originalIssues?.includes(x.id)?" disabled":"")+'></label>').join(""),"Save associations",f.id));
  case "preparing-plan":
  return out("Preparing the next action",'<p role="status">Reviewing the linked feedback, selected sources and authorized destinations.</p>',ref);
  case "prepare-plan-failed":
  return out("Plan unavailable",'<p>Try preparing the plan again or write the instruction yourself.</p><div class="actionbar">'+
    btn("Try again","prepare-plan",ref)+btn("Write instruction","edit-plan",ref)+'</div>',ref);
  case "edit-plan":
  if(x.prepared)return out("Edit prepared action",form("edit-prepared-plan",
    (x.prepared.kind==="slack"?field("Destination",'<select name="destination">'+
      (x.channel?'<option value="slack">'+esc(x.channel)+'</option>':'')+'<option value="task">Workspace task</option></select>'):'')+
    field("Work to approve",textArea("draft",x.draft))+field("Suggested role",'<select name="role">'+
      ["Workspace owner","Shift lead","Location manager"].map(role=>'<option'+(x.prepared.role===role?' selected':'')+'>'+role+'</option>').join("")+'</select>')+
    field("Timing",inp("due",x.due))+field("Completion check",textArea("followUp",x.prepared.followUp)),"Save and review",x.id),x.id);
  return out("Edit proposed instruction",form("plan",field("Instruction",textArea("draft",x.draft))+field("Timing",inp("due",x.due)),"Save instruction",x.id),x.id);
  case "chat-draft":
  {
    const m=threadMessages().find(msg=>msg.id===ref),x=scopedIssue(m?.reply.id);
    if(!canReviseIssue(x)||m.reply.kind!=="draft")return out("Plan unavailable",info("This plan has changed","Return to the current issue to review its next step."));
    if(m.reply.baseDraft!==undefined&&m.reply.baseDraft!==x.draft)return out("The instruction has changed",info("Review the current plan","Someone edited this instruction after the suggestion was created.")+btn("Open current plan","evidence-tab",x.id+"|Plan"));
    const consent=m.reply.contextConsent?'<input type="hidden" name="contextConsent" value="'+esc(m.reply.contextConsent)+'">':"";
    return out("Review revised instruction",contextCitations(m.reply)+form("plan",consent+field("Instruction",textArea("draft",m.reply.draft))+field("Timing",inp("due",x.due)),"Apply revised plan",x.id),x.id)
  }
  case "reject":
  return out("Request a revision",form("reject",field("What should change?",textArea("reason","")),"Return plan for revision",ref),ref);
  case "assistant-approve":
  if(x.prepared){
    const p=x.prepared, slack=p.kind==="slack";
    const approve=slack?"Approve and post to "+p.channel:p.kind==="monitor"?"Approve and start monitoring":"Approve and create task";
    return out("Review prepared action",'<h3>'+esc(p.recommendation)+'</h3><p>'+esc(p.reason)+'</p>'+
      line("Destination",slack?x.channel||p.channel:"Workspace task")+
      line("Task owner",x.owner)+line("Suggested role",p.role)+line("Timing",x.due)+
      '<h3>'+(slack?"Message to post":"Task instructions")+'</h3><blockquote class="preparedInstruction">'+esc(x.draft)+'</blockquote>'+
      '<h3>Completion check</h3><p>'+esc(p.followUp)+'</p>'+
      (slack?'<p>Approval posts the message immediately and creates an internal follow-up task that stays open after delivery.</p>':'')+contextCitations(x)+
      '<div class="actionbar">'+(x.sourceChanged?info("A selected source changed","Request a revision to prepare a plan with current sources."):
        x.preparedDestinationChanged?info("Slack destination unavailable","Edit the action to use a workspace task."):
        btn(approve,"confirm-instruction",ref,"","btn primary"))+
      (x.sourceChanged?'':btn("Edit prepared action","edit-plan",ref))+btn("Request revision","reject",ref)+'</div>',ref);
  }
  return out("Review employee instruction",'<blockquote>'+esc(x.draft)+'</blockquote>'+contextCitations(x)+line("Recipient",x.owner)+line("Destination",x.channel||"Workspace task")+
    (x.sourceChanged?info("A selected source changed","Request a revision and prepare a new instruction using current sources.")+btn("Request a revision","reject",x.id):
      btn(x.channel?"Approve and send":"Approve instruction","confirm-instruction",x.id,"","btn primary")+
      (x.calendar?btn("Create calendar event","calendar-review",x.id,"calendar"):"")+btn("Edit instruction","edit-plan",x.id,"pencil")),x.id);
  case "calendar-review":
  if(!x?.calendar||x.stage!=="plan"||x.sourceChanged)return out("Event unavailable",info("Refresh this issue","The plan or your selected calendar changed."));
  return out("Review calendar event",'<blockquote>'+esc(x.draft)+'</blockquote>'+contextCitations(x)+line("Calendar",x.calendar.title)+
    line("Time zone",x.calendar.timezone)+form("approve-calendar",'<input type="hidden" name="grant" value="'+esc(x.calendar.id)+'">'+
    field("Starts",'<input type="datetime-local" name="starts" required>')+field("Ends",'<input type="datetime-local" name="ends" required>'),
    "Approve and create event",x.id),x.id);
  case "new-device":
  return out("Add a device",formDevice(null),"Device setup");
  case "edit-device":
  return out("Edit device",formDevice(d),d.id);
  case "device":
  return out(d.name,deviceDetail(d),"Device details");
  case "device-preview":
  return out("Customer preview",customerPage(ref),"Feedback destination");
  case "archive-device":
  return out("Archive device?",'<p>Its feedback destination will stop accepting submissions. Historical records are retained.</p>'+btn("Archive device","confirm-archive",ref,"archive","btn primary"));
  case "sent-feedback":
  return out("Feedback received",'<div class="successBanner">'+icon("circle-check",32)+'<h3>Thank you for sharing.</h3><p>Your anonymous feedback has been recorded.</p></div>'+btn("View submission","feedback",ref,"message-square-text","btn primary"));
  case "integration":
  if(ref==="Toast"&&!B().cons.Toast?.configured)return out(ref,info("Setup pending","Toast partner access and a pilot location are required."),"Connection details");
  if(ref==="Google Business Profile")return out(ref,info("Setup pending",B().cons[ref]?.message||"Google Business Profile setup is unavailable."),"Connection details");
  return out(ref,["Google Drive","Gmail"].includes(ref)?contextDetail(ref):ref==="Google Calendar"?calendarDetail():ref==="Homebase"?homebaseDetail():connectDetail(ref),"Connection details");
  case "homebase-choices":
  return out("Select Homebase location",homebaseLocationForm());
  case "context-preview":
  return out("Review selected documents",contextPreview());
  case "document-remove-review": {
    const document=B().documents?.find(row=>row.id===ref);
    return out("Remove uploaded document?",document?info(document.title,"Replova will remove the extracted text and any citations that depend on it.")+
      btn("Remove document","document-remove",ref,"trash-2","btn primary"):info("Document unavailable","Refresh Connections to see current documents."));
  }
  case "context-disconnect":
  return out("Disconnect Google Drive?",info("Remove selected documents","This removes Google Drive documents from this workspace's answers and pending work.")+
    btn("Disconnect Google Drive","context-disconnect","","unlink","btn primary"));
  case "connect":
  return out("Authorize "+ref,form("connect",line("Workspace",b.name)+(b.locs.length===1?line("Location",b.locs[0])+'<input type="hidden" name="loc" value="'+esc(b.locs[0])+'">':field("Location",select("loc",b.locs,db.location)))+info("Choose a channel in Slack","Replova reads up to 15 recent messages for Ask Replova. Posting an instruction requires your approval."),"Continue to Slack",ref),"Connection permissions");
  case "sync-sources":
  case "disconnect":
  {
    const grants=(b.cons[ref]?.grants||[]).filter(g=>db.location==="All locations"||db.location===g.label);
    return out(type==="disconnect"?"Disconnect "+ref:"Synchronize "+ref,form(type==="disconnect"?"confirm-disconnect":"sync-connector",field("Location",select("loc",grants.map(g=>g.label),db.location))+info("Authorized sources",grants.map(g=>g.label+" · "+g.channel).join(", ")),type==="disconnect"?"Disconnect application":"Sync now",ref));
  }
  case "new-location":
  return out("Add a location",form("location",field("Location name",inp("name","","required maxlength=60")),"Add location"));
  case "new-member":
  return out("Add team member",form("member",field("Display name",inp("name"))+field("Role",select("role",["Manager","Shift lead"],"Shift lead")),"Add member"));
  case "member-role":
  return out("Edit team role",form("role",field("Role",select("role",["Manager","Shift lead"],b.team[+ref][1])),"Save role",ref),b.team[+ref][0]);
  default:
  return out("Workspace",empty("Record unavailable","Close this window to continue."))
  }
}
