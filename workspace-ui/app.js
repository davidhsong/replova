
function clearFilters(){
  Object.assign(ui,{
    q:"",
    group:"attention",
    selectedCase:"", pinnedCase:"", reading:false, searchOpen:false,
    sev:"All priorities",
    fQ:"",
    cat:"All categories",
    dev:"All devices",
    date:"All dates",
    rating:"Any rating",
    sentiment:"All feedback",
    focusIssue:"",
    feedbackLimit:15
  })
}
function finishModal(msg){
  closeDialog(true);
  sync(msg)
}
const sampleActions=new Set(["skip-main","theme","mobile","collapse","chat","expand-chat","new-chat","chat-query","show-chat","chat-history-page","close"]);
function handleAction(id,ref){
  if(HOSTED.preview&&!sampleActions.has(id)&&!(id==="modal"&&ref==="chat-history")){
    if(id==="nav"&&ref==="Overview"&&ui.mobile){ui.mobile=false;render()}
    return;
  }
  const b=B(),x=getIssue(ref),d=byId(b.devices,ref);
  if(membershipEnded()&&!["skip-main","choose-plan","preview-plan","apply-plan","member-review","member-confirm","done-purchase","view-order","close","theme","set-theme","mobile","collapse","logout-verified","modal","nav","account-settings","open-setting","business"].includes(id))return toast("Membership has ended. Billing records are available.");
  if(membershipEnded()&&id==="modal"&&!["account","business"].includes(ref))return toast("Open Billing to manage your membership.");
  switch(id){
  case "homebase-choices":return chooseHomebase();
  case "homebase-sync":return change(id);
  case "calendar-review":return modal(id,ref);
  case "calendar-connect":case "calendar-choices":case "calendar-sync":case "calendar-remove":case "calendar-disconnect":
  return calendarAction(id);
  case "document-browse":return $("#workspaceDocumentInput")?.click();
  case "document-remove-review":return modal("document-remove-review",ref);
  case "document-remove":return removeWorkspaceDocument(ref);
  case "context-connect":case "context-pick":case "context-confirm":case "context-sync":
  case "context-remove":case "context-disconnect":case "context-disconnect-review":
  return contextAction(id,ref);
  case "switch-business":return requestWorkspace(id,{target:ref}).then(()=>location.assign("/dashboard")).catch(e=>toast(e.message));
  case "confirm-location":return modal(id,ref);
  case "attach-location":return change("confirm-location",{site:ref});
  case "sync-connector":return modal("sync-sources",ref);
  case "prepare-plan":return change(id,{},x);
  case "confirm-instruction":return change(x.channel?"approve-send":"approve",{grant:x.grant},x);
  case "investigate":return change("investigate",{},byId(b.feedback,ref));
  case "member-options":case "member-review":case "member-confirm":return membershipAction(id,ref);
  case "logout-verified":return signOut();
  case "skip-main":return $("main h1")?.focus();
  case "open-setting":return openSetting(ref);
  case "set-theme":return chooseTheme(ref);
  case "choose-plan":case "preview-plan":case "apply-plan":case "edit-wallet":case "remove-backup":case "swap-cards":case "setup-card":return manageBilling(id,ref);
  case "shop-qty":case "shop-back":case "start-checkout":case "pay-step":case "place-order":case "view-order":case "done-purchase":return storeAction(id,ref);
  case "brief-period": ui.overviewPeriod=ref;ui.chat=false;return nav("Overview");
  case "brief-review": case "brief-queue":
    clearFilters();
    ui.group=id==="brief-review"?"attention":ref;
    if(id==="brief-review"&&x){ui.selectedCase=x.id;ui.focusIssue=x.id;ui.reading=true}
    return nav("Issues");
  case "brief-feedback":
    clearFilters();ui.cat=ref||"All categories";ui.sentiment=ref?"Concerns":"All feedback";
    ui.date=ui.overviewPeriod==="all"?"All dates":overviewPeriods[ui.overviewPeriod];
    return nav("Feedback");
  case "brief-location":
    if(!b.locs.includes(ref))return;
    db.location=ref;clearFilters();save();render();return $("main h1")?.focus();
  case "brief-team": return openSetting("team/members");
  case "brief-app": case "brief-record": case "brief-outcomes": return modal(id,ref);
  case "app-filter": ui.appFilter=ref;render();return document.querySelector('[data-act="app-filter"][aria-pressed="true"]')?.focus();
  case "saving-entry": return modal(id,ref);
  case "saving-outcome": return nav("Issues",ref,"Outcome");
  case "savings-period": ui.savingsPeriod=ref;render();return document.querySelector('[data-act="savings-period"][aria-pressed="true"]')?.focus();
  case "ask-savings": ui.savingsPeriod=ref;ui.chat=false;return nav("Savings");
  case "evidence-tab": {const [issue,tab]=ref.split("|");return nav("Issues",issue,tab)}
  case "issue-status": {
    const [site,group]=ref.split("|");
    const selected=site==="all"?"All locations":HOSTED.locations.find(location=>location.id===site)?.name;
    if(!selected||!Object.hasOwn(inboxLabels,group))return toast("This issue view is no longer available.");
    db.location=selected;
    clearFilters();
    ui.group=group;
    ui.chat=false;
    return nav("Issues");
  }
  case "nav":
  return nav(ref);
  case "issue":
  ui.mobile=false;
  return nav("Issues",ref);
  case "issue-tab":
  return nav("Issues",ui.issue,ref);
  case "to-action":
  return nav("Issues",ref,["ack","monitor","improved","verified"].includes(x.stage)?"Outcome":"Plan");
  case "modal":
  if(ref==="chat-history")historyPage=0;
  return modal(ref);
  case "close":
  return closeDialog();
  case "collapse":
  db.collapsed=!db.collapsed;
  return sync();
  case "mobile":
  ui.mobile=!ui.mobile;
  return render();
  case "select-case":
    ui.selectedCase=ref;
    ui.pinnedCase="";
    ui.focusIssue=ref;
    ui.reading=true;
    render();
    $("#decisionTitle")?.focus({preventScroll:typeof matchMedia==="function" && !matchMedia("(max-width:650px)").matches});
    return;
  case "group":
    ui.group=ref;
    ui.selectedCase="";
    ui.pinnedCase="";
    ui.reading=false;
    return render();
  case "next-case":
    ui.selectedCase="";
    ui.pinnedCase="";
    render();
    return $("#decisionTitle")?.focus({preventScroll:typeof matchMedia==="function" && !matchMedia("(max-width:650px)").matches});
  case "case-back":
    ui.reading=false;
    render();
    return $(".caseRow.selected")?.focus({preventScroll:true});
  case "case-evidence":
    return nav("Issues",ref,"Evidence");
  case "queue-search": {
    const panel=$("#queueFind"),input=$("#queueSearch"),trigger=document.querySelector('[data-act="queue-search"]');
    ui.searchOpen=!panel.classList.contains("is-open");
    panel.classList.toggle("is-open",ui.searchOpen);panel.inert=!ui.searchOpen;
    trigger.setAttribute("aria-expanded",String(ui.searchOpen));
    if(ui.searchOpen)input.focus({preventScroll:true});
    else{
      if(ui.q){ui.q="";input.value="";refreshResults($("#queueRows"),queueRows())}
      trigger.focus({preventScroll:true});
    }
    return;
  }
  case "location":
  db.location=ref;
  requestWorkspace("select-location",{loc:ref}).catch(()=>toast("Unable to save location preference."));
  clearFilters();
  closeDialog(true);
  save();
  if(ui.issue)nav("Issues");else render();
  return;
  case "theme":
  return chooseTheme(db.theme==="light"?"dark":"light");
  case "account-settings":
  return openSetting("team/account");
  case "source":
  case "feedback":
  case "edit-plan":
  case "reject":
  case "chat-draft":
  case "associate":
  case "new-device":
  case "edit-device":
  case "device": return modal(id,ref);
  case "device-preview":return window.open(deviceUrl(d)+"?test=1","_blank","noopener");

  case "archive-device":
  case "integration":
  case "connect":
  case "disconnect":
  case "member-role":
  return modal(id,ref);
  case "perform":return advanceIssue(x);
  case "sentiment":
  ui.sentiment=ref;
  ui.feedbackLimit=15;
  return render();
  case "more-feedback": {
    const list=$("#feedbackList"),before=list.querySelectorAll(".feedbackrow").length;
    ui.feedbackLimit+=15;
    const template=document.createElement("template");template.innerHTML=feedbackList();
    const added=[...template.content.querySelectorAll(".feedbackrow")].slice(before);
    list.querySelector('[data-act="more-feedback"]')?.remove();
    for(const row of added){list.append(row);enterMotion(row,"text")}
    const more=template.content.querySelector('[data-act="more-feedback"]');if(more)list.append(more);
    added[0]?.focus({preventScroll:true});return;
  }
  case "device-state":case "confirm-archive":case "flag":return changeRecord(id,ref);
  case "copy-url":
  return (async()=>{
    try{
      await navigator.clipboard.writeText(deviceUrl(d));
      toast("Destination copied")
    }catch{
      const input=$("#dialog input[readonly]");
      if(input){
        input.focus();
        input.select();
        toast("Select Copy to copy the destination")
      }
    }
  })();
  case "test-device":return window.open(deviceUrl(d)+"?test=1","_blank","noopener");
  case "device-open":return window.open(deviceUrl(d),"_blank","noopener");
  case "chat":
    if(!ui.chat&&ui.page==="Issues"&&!activeChat().issue&&!threadMessages().length&&!draftText()){
      const selected=scopedIssue(ui.issue||ui.selectedCase);
      if(selected)selectChat(activeChat().thread,selected.id);
    }
    ui.chat=!ui.chat;
    ui.expanded=false;
    render();
    if(ui.chat)$("#chatText")?.focus({preventScroll:true});
    return;
  case "expand-chat":
    ui.expanded=!ui.expanded;
    return render();
  case "ask-issue":return openIssueChat(ref);
  case "new-chat":return newChat();
  case "revise-from-answer":return reviseAnswer(ref);
  case "ask-choice":{
    const [messageId,issueId]=ref.split("|");
    const msg=threadMessages().find(m=>m.id===messageId);
    if(msg?.reply.choose?.includes(issueId)&&scopedIssue(issueId))return ask(msg.q,issueId);
    return;
  }
  case "chat-query":return ask(ref);
  case "show-chat":return showChatMessage(ref);
  case "chat-history-page":historyPage=Math.max(0,historyPage+Number(ref));return drawDialog();
  case "delete-chat-review":return modal(id,ref);
  case "delete-chat-confirm":return deleteSavedChat(ref);
  case "assistant-action":
  if(x?.stage==="quotes")return modal("booking",ref);
  if(x?.stage==="plan")return modal("assistant-approve",ref);
  return nav("Issues",ref,"Plan");
  }
}
document.addEventListener("click",e=>{
  let el=e.target.closest("[data-act]");
  if(!el)return;
  if(el.disabled)return;
  if(el.dataset.act==="skip-main")e.preventDefault();
  handleAction(el.dataset.act,el.dataset.ref)
});
document.addEventListener("input",e=>{
  let t=e.target;
  if(t.id==="chatText"){rememberDraft(t.value);updateComposer(t);return}
  if(t.id==="settingsQuery")showSettingResults(t.value);
  if(t.id==="appQuery"){ui.appQuery=t.value;refreshResults($("#appResults"),connectionDirectory(),"text")}
  if(t.id==="globalQuery")refreshResults($("#globalResults"),globalResults(t.value),"text");
  if(t.id==="queueSearch"){
    ui.q=t.value;ui.selectedCase="";ui.pinnedCase="";ui.reading=false;
    refreshResults($("#queueRows"),queueRows(),"text")
  }
  if(t.id==="feedbackQuery"){
    ui.fQ=t.value;
    refreshResults($("#feedbackList"),feedbackList(),"text")
  }
});
document.addEventListener("change",e=>{
  if(e.target.id==="settingsSection")return openSetting(e.target.value);
  if(e.target.id==="briefPeriod"&&Object.hasOwn(overviewPeriods,e.target.value)){
    ui.overviewPeriod=e.target.value;render();const select=$("#briefPeriod");
    (select?.nextElementSibling?.querySelector(".pickerTrigger")||select)?.focus();return
  }
});
document.addEventListener("submit",e=>{
  const el=e.target;
  if(!el.dataset.form)return;
  e.preventDefault();
  const fd=new FormData(el),v=k=>String(fd.get(k)||"").trim(),all=k=>fd.getAll(k).map(String),id=el.dataset.ref,b=B(),x=getIssue(id);
  if(membershipEnded())return toast("Membership has ended. Open Billing to restart.");
  if(!["chat","issue-filters","feedback-filters"].includes(el.dataset.form))return submitWorkspace(el,fd);
  switch(el.dataset.form){
  case "issue-filters":
  ui.sev=v("sev");ui.pinnedCase="";ui.selectedCase="";ui.reading=false;
  ui.sort=v("sort");
  return finishModal();
  case "feedback-filters":
  db.location=v("location");
  for(let k of ["date","dev","rating","cat"])ui[k]=v(k);
  ui.feedbackLimit=15;
  return finishModal();
  case "chat":
    if(!v("q"))return;
    rememberDraft("");
    if(el.elements?.q){el.elements.q.value="";updateComposer(el.elements.q)}
    return ask(v("q"));
  }
});
document.addEventListener("keydown",e=>{
  if(e.key==="Enter"&&e.target.id==="chatText"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
    e.preventDefault();
    if(e.target.value.trim())e.target.form.requestSubmit()
  }
  if(e.key==="ArrowDown"&&e.target.id==="globalQuery"){
    e.preventDefault();
    $("#globalResults button")?.focus()
  }
});
$("#dialog").addEventListener("click",e=>{
  if(e.target===$("#dialog")){
    const r=e.target.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog()
  }
});
if(!location.hash&&HOSTED.route)history.replaceState(null,"","#"+HOSTED.route);
ui.chat=HOSTED.openChat;
readRoute();
render();
enableThemeMotion();
if(!HOSTED.preview)loadVerified();
