const endpoint="/api/dashboard/workspace";
function locationId(name){return HOSTED.locations.find(l=>l.name===name)?.id||null}
async function requestWorkspace(action,fields={},row=null){
  if(HOSTED.preview){
    if(action==="select-location")return {};
    throw Error("This action is available in a live workspace.");
  }
  const body=JSON.stringify({action,workspace:HOSTED.workspace,fields,id:row?.id,version:row?.version,
    location:row&&"locationId" in row?row.locationId:locationId(fields.loc||db.location)});
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",
    body,keepalive:action==="chat"&&new Blob([body]).size<48000});
  if(!response.headers.get("content-type")?.includes("application/json"))throw Error("Unable to confirm the operation. Reload to check the saved result.");
  const result=await response.json();
  if(!response.ok)throw Error(result.error||"Unable to confirm the operation.");
  return result;
}
const savingTurns=new Set();
async function refreshWorkspace(){
  await Promise.allSettled([...savingTurns,saveChatView]);
  const res=await fetch(endpoint+"?workspace="+encodeURIComponent(HOSTED.workspace),{cache:"no-store"});
  if(!res.ok||res.redirected||!res.headers.get("content-type")?.includes("application/json")){
    location.reload();throw Error("Workspace access changed.");
  }
  const model=await res.json();
  const views=B().chatViews,basket=B().commerce.basket;
  Object.assign(HOSTED,model);
  model.state.chatViews=views;model.state.commerce.basket=basket;
  db.businesses[0]=model.state;
  if(db.location!=="All locations"&&!model.state.locs.includes(db.location))db.location="All locations";
  db.theme=model.theme;
}
const inFlight=new Set();
async function change(action,fields={},row=null){
  const key=action+"/"+(row?.id||"");
  if(inFlight.has(key))return;
  inFlight.add(key);
  const preparing=action==="prepare-plan";
  if(preparing)modal("preparing-plan",row.id);
  const connection=action==="sync-connector"?B().cons[fields.app]:null;
  const previous=connection?.status;
  if(connection){connection.status="Syncing";connection.refreshing=true;render()}
  try{
    const result=await requestWorkspace(action,fields,row);
    await refreshWorkspace();
    if(preparing){
      const show=ui.modal?.type==="preparing-plan"&&ui.modal.ref===row.id;
      readRoute();render();
      if(show)modal("assistant-approve",row.id);
      return;
    }
    const edited=action==="edit-prepared-plan";
    closeDialog(true);readRoute();render();
    if(edited)modal("assistant-approve",row.id);
    else if(action==="investigate")nav("Issues",result.id);
    else if(action==="device"&&result.id)modal("device",result.id);
    else toast(result.warning||"Changes saved");
  }catch(err){if(preparing&&ui.modal?.type==="preparing-plan"&&ui.modal.ref===row.id)modal("prepare-plan-failed",row.id);
    if(connection){connection.status=previous;render()}toast(err.message||"Unable to save changes.")}
  finally{inFlight.delete(key)}
}
function syncProgress(){return "Synchronizing sources…"}
function submitWorkspace(el,fd){
  const action=el.dataset.form,ref=el.dataset.ref,fields=Object.fromEntries(fd);
  const row=getIssue(ref)||byId(B().devices,ref)||byId(B().feedback,ref);
  if(action==="calendar-select")return calendarAction(action,fields);
  if(action==="associate")fields.issues=fd.getAll("issue");
  if(action==="connect")return requestWorkspace(action,{app:ref,loc:fields.loc}).then(r=>location.assign(r.url)).catch(e=>toast(e.message));
  if(["sync-connector","confirm-disconnect"].includes(action))return change(action,{app:ref,loc:fields.loc});
  const basket=commerce().basket;
  if(action==="wallet")return providerRequest("wallet",{operation:"select",role:ref,method:fields.method});
  if(action==="role")fields.member=B().memberIds[Number(ref)];
  if(action==="shipping"){
    basket.address=Object.fromEntries(["recipient","street","unit","city","region","zip"].map(k=>[k,String(fields[k]||"").trim()]));
    basket.delivery=fields.delivery;basket.reviewId="";return modal("payment","",false);
  }
  if(action==="checkout-payment")return modal("order-review","",false);
  if(action==="brand-photo"){
    return readLogo(fd.get("logoFile")).then(logo=>change(action,{logo})).catch(e=>toast(e.message));
  }
  return change(action,fields,row);
}
function changeRecord(action,id){
  const row=byId(B().devices,id)||byId(B().feedback,id);
  if(row)return change(action,{previous:row.state,revokedAt:row.revokedAt,flag:!row.flag},row);
}
function advanceIssue(x){
  if(!x)return;
  if(x.legacy)return toast("This historical issue is available for review.");
  if(x.stage==="inspect"||x.stage==="rejected")return change("prepare-plan",{},x);
  if(x.stage==="ack")return modal("verify-outcome",x.id);
  if(x.stage==="verified")return nav("Issues",x.id,"Outcome");
  if(x.stage==="plan")return modal("assistant-approve",x.id);
  if(x.delivery&&x.delivery.status!=="confirmed")return change(x.delivery.provider==="calendar"?"calendar-delivery":"delivery",{},x);
  return change("complete",{},x);
}
function persistTurn(msg){
  const failure=()=>{
    let bar=document.querySelector("#save-"+CSS.escape(msg.id));
    if(bar)return;
    bar=document.createElement("div");bar.id="save-"+msg.id;bar.className="saveError";bar.setAttribute("role","alert");
    bar.textContent="This answer has not been saved. ";
    const retry=document.createElement("button");retry.className="btn";retry.textContent="Retry";
    retry.onclick=()=>{bar.remove();persistTurn(msg)};bar.append(retry);document.body.append(bar);
  };
  const save=requestWorkspace("chat",{message:msg},{locationId:locationId(msg.location)});
  savingTurns.add(save);
  save.catch(failure).finally(()=>savingTurns.delete(save));
}
let appearanceRequest=Promise.resolve();
let previewThemeRevision=0;
function chooseTheme(next){
  if(!["light","dark"].includes(next))return;
  const fromHeader=document.activeElement?.classList.contains("modeSwitch");
  function applyTheme(syncPreview){
    db.theme=next;
    if(syncPreview){
      document.documentElement.dataset.theme=next;
      syncPreview();
    }
    render();
    if(fromHeader)$(".modeSwitch")?.focus({preventScroll:true});
    else document.querySelector('[data-act="set-theme"][aria-pressed="true"]')?.focus({preventScroll:true});
  }
  if(HOSTED.preview){
    const revision=++previewThemeRevision;
    function syncBackdrop(duration,start=document.timeline.currentTime){
      if(revision===previewThemeRevision){
        window.frameElement?.dispatchEvent(new CustomEvent("replova:preview-theme",{
          detail:{theme:db.theme,duration,startTime:performance.timeOrigin+start},
        }));
      }
    }
    if(!hasMotion()){
      applyTheme(()=>syncBackdrop(0));
    }else if(document.documentElement.style.getPropertyValue("--sample-theme-colors")){
      const duration=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sample-theme-duration"));
      applyTheme(()=>{
        const root=document.documentElement;
        const start=document.timeline.currentTime;
        // Both documents interpolate from the same point on the browser clock.
        for(const animation of root.getAnimations()){
          if(animation.transitionProperty?.startsWith("--"))animation.startTime=start;
        }
        syncBackdrop(duration,start);
      });
    }else{
      const app=$("#app");
      const fade=app.animate([{opacity:1},{opacity:.35}],{duration:140,fill:"forwards"});
      fade.onfinish=()=>{
        fade.cancel();
        if(revision!==previewThemeRevision)return;
        const duration=240;
        const start=document.timeline.currentTime;
        applyTheme(()=>syncBackdrop(duration,start));
        app.animate([{opacity:.35},{opacity:1}],{duration,easing:"ease-in-out"}).startTime=start;
      };
    }
    return;
  }
  applyTheme();
  appearanceRequest=appearanceRequest.then(()=>requestWorkspace("theme",{value:next})).then(()=>toast("Appearance updated"))
    .catch(()=>toast("Unable to save appearance. Try again."));
}
function loadVerified(){
  const url=new URL(location.href), drive=url.searchParams.get("drive");
  if(drive){
    url.searchParams.delete("drive");
    history.replaceState(history.state,"",url);
    showDriveOutcome(drive);
  }
  const calendar=url.searchParams.get("calendar"),slack=url.searchParams.get("connection");
  if(calendar||slack){
    url.searchParams.delete("calendar");url.searchParams.delete("connection");history.replaceState(history.state,"",url);
    modal("integration",calendar?"Google Calendar":"Slack",false);
    const outcome=calendar||slack;
    toast(outcome==="connected"?(calendar?"Google account connected. Choose its test calendar.":"Slack channel connected."):
      outcome==="canceled"?"Connection canceled.":outcome==="sync-error"?"Slack connected. Review channel access and sync again.":"Connection could not be confirmed.");
  }
  const setup=new URL(location.href).searchParams.get("wallet");
  if(setup)providerRequest("wallet",{operation:"finish",session:setup,role:new URL(location.href).searchParams.get("role")},()=>location.replace("/dashboard/billing"));
  window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden)fetch(endpoint+"?session="+encodeURIComponent(HOSTED.workspace),{cache:"no-store"})
      .then(r=>{if(!r.ok||r.redirected)location.reload()}).catch(()=>{});
  });
}
async function signOut(){
  try{await requestWorkspace("logout");location.replace("/signin")}catch{toast("Unable to sign out. Try again.")}
}
function storeAction(id,ref){
  const c=commerce();
  if(id==="shop-qty"){
    const [key,delta]=ref.split("|");
    if(!["tap","dot","bundle"].includes(key))return;
    c.basket[key]=Math.max(0,Math.min(99,c.basket[key]+Number(delta)));
    c.basket.reviewId="";return render();
  }
  if(id==="start-checkout")return modal("shipping","",false);
  if(id==="pay-step")return modal("payment","",false);
  if(id==="shop-back")return closeDialog(true);
  if(id==="place-order"){
    const basket=c.basket;
    basket.reviewId||=crypto.randomUUID();
    if(inFlight.has("checkout"))return;
    inFlight.add("checkout");
    return requestWorkspace("checkout",{tap:basket.tap,dot:basket.dot,bundle:basket.bundle,request:basket.reviewId,address:basket.address,delivery:basket.delivery})
      .then(result=>location.assign(result.url)).catch(e=>toast(e.message)).finally(()=>inFlight.delete("checkout"));
  }
  if(id==="view-order"){
    const order=c.orders.find(o=>o.id===ref);
    if(order?.receipt)return window.open(order.receipt,"_blank","noopener");
    return toast("The provider receipt is unavailable.");
  }
  if(id==="choose-plan")return modal("plans");
  if(id==="edit-wallet"&&HOSTED.portal)return location.assign("/api/billing-portal");
  return toast("This billing operation is unavailable.");
}


