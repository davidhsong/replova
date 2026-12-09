"use strict";
(() => {
  const host=document.querySelector("#booking");
  if(!host)return;
  const overlay=host.closest(".booking-dialog");
  let page=overlay?.dataset.demoPage||document.body.dataset.page;
  const compactLayout=Boolean(overlay)||document.body.classList.contains("booking-page");
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  const ease="cubic-bezier(.22,.75,.25,1)";
  let readVersion=0;
  const $=(selector,root=host)=>root.querySelector(selector);
  const h=string=>String(string).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const storeKey="replova.demo-calendar.v5";
  const detected=Intl.DateTimeFormat().resolvedOptions().timeZone||"America/Los_Angeles";
  let saved={};
  try{saved=JSON.parse(sessionStorage.getItem(storeKey)||"{}")||{};}catch{}
  const persist=()=>{try{sessionStorage.setItem(storeKey,JSON.stringify(saved));}catch{}};
  function validZone(zone){try{return !!zone&&!!new Intl.DateTimeFormat("en",{timeZone:zone});}catch{return false;}}
  let zone=validZone(saved.zone)?saved.zone:detected;
  const zones=[...new Set([detected,zone,"America/Los_Angeles","America/Denver","America/Chicago","America/New_York","Europe/London","Europe/Paris","Asia/Kolkata","Asia/Seoul","Australia/Sydney","UTC"])];
  const fmt=(ms,opts,tz=zone)=>new Intl.DateTimeFormat("en-US",{timeZone:tz,...opts}).format(ms);
  const dateKey=(ms,tz=zone)=>new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(ms).reduce((obj,p)=>(obj[p.type]=p.value,obj),{});
  function dayKey(ms){const p=dateKey(ms);return p.year+"-"+p.month+"-"+p.day;}
  const time=ms=>fmt(ms,{hour:"numeric",minute:"2-digit",hourCycle:saved.hour24?"h23":"h12"});
  const longDate=ms=>fmt(ms,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
  const fullTime=ms=>time(ms)+" – "+time(ms+45*60000)+" "+fmt(ms,{timeZoneName:"short"}).split(" ").pop();
  const slots=[];
  const available = new Map();
  let receipt;
  const moving=new URLSearchParams(location.search).get("reschedule")==="1";
  const calendarPath=moving?"/demo?reschedule=1":"/demo";
  let day=saved.day, month="", selected=Number(saved.draft)||null;
  function group(){
    const byDay=new Map();
    for(const start of slots){
      const key=dayKey(start);if(!byDay.has(key))byDay.set(key,[]);byDay.get(key).push(start);
    }
    return byDay;
  }
  function remember(){saved.zone=zone;saved.day=day;saved.draft=selected;persist();}
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
  function findSelection(){
    const groups=group();
    if(selected&&!groups.get(dayKey(selected))?.includes(selected))selected=null;
    if(selected)day=dayKey(selected);
    if(!groups.has(day))day=groups.keys().next().value;
    month=day?.slice(0,7)||"";
  }
  function moveFocus(selector){$(selector)?.focus({preventScroll:true});}
  function enter(){if(!motion.matches)host.animate([{opacity:.72,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:225,easing:ease});}
  function swipeMonth(outgoing, direction){
    if(!outgoing||motion.matches)return;
    const incoming=$(".month-grid");
    outgoing.classList.add("month-grid-outgoing");
    outgoing.setAttribute("aria-hidden","true");
    outgoing.inert=true;
    incoming.after(outgoing);
    const travel=direction*100;
    const options={duration:310,easing:ease};
    incoming.animate([{transform:"translateX("+travel+"%)"},{transform:"translateX(0)"}],options);
    outgoing.animate([{transform:"translateX(0)"},{transform:"translateX("+(-travel)+"%)"}],options)
      .finished.then(()=>outgoing.remove(),()=>outgoing.remove());
  }
  function heading(label,desc=""){return '<h2 tabindex="-1" class="stepTitle">'+label+'</h2>'+(desc?'<p class="panelLead">'+desc+'</p>':'');}
  function steps(active){
    if(compactLayout)return "";
    return '<ol class="steps" aria-label="Booking progress">'+["Choose time","Your details","Confirmation"].map((t,i)=>'<li'+(i===active?' aria-current="step"':'')+' class="'+(i<active?'done':'')+'"><i aria-hidden="true">'+(i<active?'✓':i+1)+'</i>'+t+'</li>').join("")+'</ol>';
  }
  function action(url,label,minor=false){return '<a class="button '+(minor?'secondary':'light')+' block" href="'+url+'">'+label+'</a>';}
  function confirmationActions(){
    return '<div class="confirmation-actions"><a class="demo-button capsule-action" href="/demo/manage">Manage this demo</a>'+
      '<a class="demo-button capsule-action confirmation-secondary" href="/tour">Explore the dashboard</a></div>';
  }
  function backToTimes(url){
    return compactLayout?'<a class="demo-button capsule-action booking-back" href="'+url+'">Back to times</a>':action(url,"Back to times",true);
  }
  function summary(start){
    return '<dl class="meetingSummary"><div><dt>Date</dt><dd>'+h(longDate(start))+'</dd></div><div><dt>Time</dt><dd>'+h(fullTime(start))+'</dd></div><div><dt>Time zone</dt><dd>'+h(zone.replaceAll("_"," "))+'</dd></div></dl>';
  }
  function calendar(focus){
    const slotScroll=focus?.startsWith("[data-time=")?$(".slotList")?.scrollTop:0;
    const groups=group(), dates=[...groups.keys()], months=[...new Set(dates.map(k=>k.slice(0,7)))];
    if(!dates.length){host.innerHTML=heading("No times available","Check back for new openings.")+action(moving?"/demo/manage":"/help",moving?"Keep existing booking":"Get help");return;}
    if(!months.includes(month))month=months[0];
    const [year,mon]=month.split("-").map(Number), first=Date.UTC(year,mon-1,1);
    let days='<span class="dayBlank" aria-hidden="true" style="grid-column:span '+new Date(first).getUTCDay()+'"></span>';
    if(new Date(first).getUTCDay()===0)days="";
    for(let i=1;i<=new Date(Date.UTC(year,mon,0)).getUTCDate();i++){
      const key=month+"-"+String(i).padStart(2,"0"), available=groups.has(key);
      const label=fmt(Date.UTC(year,mon-1,i,12),{weekday:"long",month:"long",day:"numeric"},"UTC");
      days+='<button type="button" data-day="'+key+'" aria-label="'+h(label)+'" aria-pressed="'+(day===key)+'"'+(available?'':' disabled')+'>'+i+'</button>';
    }
    const times=groups.get(day)||[];
    const timezone=overlay
      ? '<details class="timezone-menu"><summary id="timezone"><span class="timezone-label">Time zone</span><span>'+h(zone.replaceAll("_"," "))+'</span></summary><div class="solutions-links" role="group" aria-label="Time zones">'+
        zones.map(z=>'<button type="button" class="solution-link" data-zone="'+h(z)+'" aria-pressed="'+(z===zone)+'">'+h(z.replaceAll("_"," "))+'</button>').join("")+'</div></details>'
      : '<label for="timezone">Time zone</label><select id="timezone">'+zones.map(z=>'<option'+(z===zone?' selected':'')+' value="'+h(z)+'">'+h(z.replaceAll("_"," "))+'</option>').join("")+'</select>';
    host.innerHTML=steps(0)+heading(moving?"Choose a new time":"Choose a time",moving?"Your existing time stays reserved until the change is confirmed.":"Select a date and time for your walkthrough.")+
      '<div class="timeOptions">'+timezone+'</div>'+
      '<div class="calendarCols"><div class="monthView"><div class="monthNav"><h3 aria-live="polite">'+fmt(first,{year:"numeric",month:"long"},"UTC")+'</h3><div><button class="monthPrev" aria-label="Previous month"'+(months.indexOf(month)===0?' disabled':'')+'></button><button class="monthNext" aria-label="Next month"'+(months.indexOf(month)===months.length-1?' disabled':'')+'></button></div></div><div class="month-viewport"><div class="month-grid"><div class="weekday" aria-hidden="true">'+["S","M","T","W","T","F","S"].map(v=>'<span>'+v+'</span>').join("")+'</div><div class="days" role="group" aria-label="Available dates">'+days+'</div></div></div></div>'+
      '<div class="slots"><div class="slotHead"><h3>'+fmt(times[0]||first,{weekday:"short",month:"short",day:"numeric"})+'</h3><button type="button" class="clockMode" role="switch" aria-label="24-hour time" aria-checked="'+Boolean(saved.hour24)+'"><span aria-hidden="true">12h</span><span aria-hidden="true">24h</span></button></div><div class="slotList" role="group" aria-label="Available times">'+times.map(t=>'<button data-time="'+t+'" aria-pressed="'+(selected===t)+'">'+h(time(t))+'</button>').join("")+'</div></div></div>'+
      '<button type="button" id="continueSlot" class="'+(overlay?'demo-button capsule-action':'button light block')+'"'+(selected?'':' disabled')+'>Continue</button>';
    function chooseZone(next){zone=next;findSelection();remember();calendar("#timezone");}
    if(overlay)host.querySelectorAll("[data-zone]").forEach(button=>button.onclick=()=>chooseZone(button.dataset.zone));
    else $("#timezone").onchange=e=>chooseZone(e.target.value);
    const clock=$(".clockMode");
    clock.onclick=()=>{
      saved.hour24=!saved.hour24;
      persist();
      clock.setAttribute("aria-checked",String(saved.hour24));
      host.querySelectorAll("[data-time]").forEach(button=>{button.textContent=time(Number(button.dataset.time));});
    };
    for(const [selector,increment] of [[".monthPrev",-1],[".monthNext",1]])$(selector).onclick=()=>{
      const outgoing=overlay?$(".month-grid").cloneNode(true):null;
      month=months[months.indexOf(month)+increment];day=dates.find(k=>k.startsWith(month));selected=null;remember();
      calendar('[data-day="'+day+'"]');
      swipeMonth(outgoing,increment);
    };
    host.querySelectorAll("[data-day]").forEach(b=>b.onclick=()=>{const k=b.dataset.day;if(k!==day)selected=null;day=k;remember();calendar('[data-day="'+day+'"]');});
    host.querySelectorAll("[data-time]").forEach(b=>b.onclick=()=>{selected=Number(b.dataset.time);remember();calendar('[data-time="'+selected+'"]');});
    $("#continueSlot").onclick=()=>{
      if(!selected||!group().get(day)?.includes(selected))return;
      if(moving)saved.move={start:selected,revision:receipt.revision};
      remember();
      if(compactLayout&&!moving){
        history.pushState({...history.state,demoDetails:true,bookingDepth:history.state?.bookingDepth?2:undefined},"","/demo/details");
        showBookingStep("demo-details");
      }else location.assign("/demo/details"+(moving?"?reschedule=1":""));
    };
    if(focus){
      $(".slotList").scrollTop=slotScroll;
      moveFocus(focus);
      if(!motion.matches)$(".slotList").animate([{opacity:.7},{opacity:1}],{duration:150});
    }else enter();
  }
  function showBookingStep(next){
    readVersion++;
    page=next;
    if(overlay)overlay.dataset.demoPage=next;
    else document.body.dataset.page=next;
    document.title=(next==="book-demo"?"Request a demo":"Your demo details")+" | Replova";
    if(next==="book-demo")calendar();
    else details();
    const heading=$(".stepTitle");
    if(heading){
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:"nearest",behavior:"instant"});
    }
  }
  function details(){
    const slot=available.get(selected)??(!moving&&saved.attempt?.start===Number(saved.draft)?saved.attempt.slot:null);
    if(!slot){host.innerHTML=heading("Choose a time first","Pick an available slot before continuing.")+backToTimes(calendarPath);return;}
    if(moving){
      if(saved.move?.start!==selected||saved.move.revision!==receipt.revision){
        host.innerHTML=heading("Your booking changed","Review your current booking before choosing a replacement.")+action("/demo/manage","Review your booking");
        return;
      }
      host.innerHTML=steps(1)+heading("Confirm the new time","We’ll update your original calendar event and email you the change.")+
        summary(selected)+manageButtons("Confirm new time")+backToTimes(calendarPath);
      $("#bookingAction").onclick=()=>change({action:"reschedule",revision:saved.move.revision,date:slot.date,time:slot.time});
      enter();
      return;
    }
    selected=slot.start;
    host.innerHTML=steps(1)+'<form id="demoForm"><div>'+
      heading("Your details","Enter the contact details for your calendar invitation.")+summary(selected)+
      '<div class="formField"><label for="guestName">Your name</label><input id="guestName" autocomplete="name" required maxlength="100"></div>'+
      '<div class="formField"><label for="guestEmail">Work email</label><input id="guestEmail" type="email" autocomplete="email" required maxlength="254"></div>'+
      '<div class="formField"><label for="guestBusiness">Business name</label><input id="guestBusiness" autocomplete="organization" required maxlength="120"></div></div>'+
      '<div class="booking-actions"><p class="formError" role="alert" hidden></p><button class="demo-button capsule-action" type="submit">Confirm booking</button>'+
      backToTimes("/demo")+'</div></form>';
    const form=$("#demoForm"), button=$("button[type=submit]",form), error=$(".formError",form);
    if(compactLayout&&history.state?.demoDetails){
      $('a[href="/demo"]').onclick=event=>{
        if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
        event.preventDefault();
        history.back();
      };
    }
    if(saved.attempt?.start!==selected){
      saved.attempt={start:selected,requestId:crypto.randomUUID(),slot};
      persist();
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(button.disabled)return;
      const [name,email,company]=["guestName","guestEmail","guestBusiness"].map(id=>{
        const input=$("#"+id);
        input.value=input.value.trim();
        return input.value;
      });
      if(!form.reportValidity())return;
      error.hidden=true;
      button.disabled=true;
      form.setAttribute("aria-busy","true");
      let navigating=false;
      try {
        const response=await fetch("/api/demo/book",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({name,email,company,date:slot.date,time:slot.time,timeZone:zone,requestId:saved.attempt.requestId}),
        });
        const result=await response.json();
        if(!response.ok || !result.success){
          if(response.status===409)button.hidden=true;
          throw new Error(result.error || "The booking could not be confirmed.");
        }
        delete saved.attempt;
        delete saved.draft;
        delete saved.day;
        persist();
        if(overlay&&(!overlay.open||!form.isConnected||location.pathname!=="/demo/details"))return;
        navigating=true;
        if(overlay){
          history.replaceState(history.state,"","/demo/confirmed");
          page="demo-confirmed";
          overlay.dataset.demoPage=page;
          document.title="Demo booking | Replova";
          void start(true);
        }else location.assign("/demo/confirmed");
      } catch (failure) {
        error.textContent=failure.message || "The booking could not be confirmed. Please try again.";
        error.hidden=false;
      } finally {
        if(!navigating)button.disabled=false;
        form.removeAttribute("aria-busy");
      }
    };enter();
  }

  function deliveryText(booking) {
    if(booking.delivery==="accepted")return "A booking email was accepted by the mail provider.";
    if(booking.delivery==="failed")return "The calendar change is saved. The booking email could not be sent.";
    if(booking.delivery==="unconfirmed")return "The calendar change is saved. Booking email delivery is unconfirmed.";
    return "The calendar change is saved. The booking email is still being processed.";
  }
  function manageButtons(label) {
    return '<p class="formError" id="bookingError" role="alert" hidden></p><button type="button" class="button light block" id="bookingAction">'+label+'</button>';
  }
  async function change(payload) {
    const button=$("#bookingAction"), error=$("#bookingError");
    if(button.disabled)return;
    button.disabled=true;
    error.hidden=true;
    try {
      const response=await fetch("/api/demo/manage",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),
      });
      const result=await response.json();
      if(!response.ok) {
        if(result.booking?.pending&&page==="demo-details"){
          location.assign("/demo/manage");
          return;
        }
        throw new Error(result.error||"The change could not be confirmed.");
      }
      delete saved.move;
      delete saved.draft;
      persist();
      location.assign(result.booking.status==="cancelled"?"/demo/cancelled":"/demo/manage");
    } catch (failure) {
      error.textContent=failure.message;
      error.hidden=false;
      button.disabled=false;
    }
  }
  function manage(confirmCancel=false) {
    if(!receipt){host.innerHTML=heading("Open your booking email","Use the manage link in your Replova booking email.")+
      action("mailto:support@replova.app","Contact support");return;}
    if(receipt.pending||["pending","sending"].includes(receipt.delivery)){
      host.innerHTML=heading("Booking update pending","Check the status of the same booking while the calendar and email update.")+
        summary(receipt.start)+manageButtons("Check booking status");
      $("#bookingAction").onclick=()=>change({action:"resume"});
    }else if(receipt.status==="cancelled"){
      host.innerHTML=heading("Demo cancelled",deliveryText(receipt))+summary(receipt.start)+action("/demo","Choose another time");
      if(receipt.delivery==="failed"){
        host.innerHTML+=manageButtons("Retry booking email");
        $("#bookingAction").onclick=()=>change({action:"resume"});
      }
    }else if(confirmCancel){
      host.innerHTML=heading("Cancel this demo?","This will cancel the existing calendar event and release its time.")+
        summary(receipt.start)+manageButtons("Cancel demo")+'<button class="button secondary block" type="button" id="keep">Keep booking</button>';
      $("#bookingAction").onclick=()=>change({action:"cancel",revision:receipt.revision});
      $("#keep").onclick=()=>{manage();moveFocus("#cancelAsk");};
    }else{
      host.innerHTML=heading(receipt.revision>1?"Demo rescheduled":"Manage your demo",deliveryText(receipt))+
        summary(receipt.start)+action("/demo?reschedule=1","Reschedule demo")+
        '<button class="button secondary block" type="button" id="cancelAsk">Cancel demo</button>';
      if(receipt.delivery==="failed"){
        host.innerHTML+=manageButtons("Retry booking email");
        $("#bookingAction").onclick=()=>change({action:"resume"});
      }
      $("#cancelAsk").onclick=()=>{manage(true);moveFocus(".stepTitle");};
    }
    enter();
  }

  const art=document.querySelector(".meetingArt");
  const context={
    "demo-details":["Your walkthrough.",moving?"Review your replacement time before updating the calendar.":"Review your time and add the contact details for your invitation."],
    "demo-confirmed":["Your walkthrough.","Your demo takes you from an in-store tap to an action your team can take."],
    "manage-demo":["Your booking.","Review your scheduled walkthrough or choose another time."],
    "demo-cancelled":["Demo booking.","Choose another time for a walkthrough when it fits your schedule."]
  };
  if(moving&&page==="book-demo")context[page]=["Reschedule a demo.","Choose a replacement time for your existing walkthrough."];
  if(context[page]&&!compactLayout){
    document.querySelector("#bookingHeading").textContent=context[page][0];
    document.querySelector(".bookLead").textContent=context[page][1];
  }
  if(art)pixelFields.select(art,({"book-demo":"plan","demo-details":"evidence","demo-confirmed":"outcome","manage-demo":"feedback","demo-cancelled":"overview"})[page]);
  async function start(keepCurrent=false) {
    const version=++readVersion;
    const current=()=>version===readVersion;
    if(!keepCurrent)host.innerHTML='<p class="panelLead" role="status">Loading '+(page==="book-demo"||page==="demo-details"?"availability":"your booking")+'...</p>';
    try {
      if(page==="manage-demo"||page==="demo-cancelled"||moving){
        const token=new URLSearchParams(location.hash.slice(1)).get("booking");
        if(token) {
          history.replaceState(history.state,"",location.pathname+location.search);
          const opened=await fetch("/api/demo/manage",{
            method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"open",token}),
          });
          if(!current())return;
          if(!opened.ok&&opened.status!==401)throw new Error("The booking link could not be opened.");
          if(!opened.ok){manage();return;}
        }
        const response=await fetch("/api/demo/manage",{cache:"no-store"});
        if(!response.ok&&response.status!==401)throw new Error("Booking details could not be loaded. Please try again.");
        const booking=response.ok?(await response.json()).booking:null;
        if(!current())return;
        receipt=booking;
        if(!moving||!receipt||receipt.pending||receipt.status!=="confirmed"){manage();return;}
      }
      if(page==="book-demo"||page==="demo-details"){
        const response=await fetch("/api/demo/book",{cache:"no-store"});
        if(!response.ok)throw new Error("Availability could not be loaded. Please try again.");
        const result=await response.json();
        if(!current())return;
        slots.length=0;
        available.clear();
        for(const slot of result.slots){
          slots.push(slot.start);
          available.set(slot.start,slot);
        }
        slots.sort((first,second)=>first-second);
        findSelection();
        if(page==="book-demo")calendar();
        else details();
        return;
      }
      const response=await fetch("/api/demo/receipt",{cache:"no-store"});
      if(!response.ok)throw new Error("Booking details could not be loaded. Please try again.");
      const result=await response.json();
      if(!current())return;
      receipt=result.booking;
      if(receipt?.status==="cancelled"){
        host.innerHTML=heading("Demo cancelled",deliveryText(receipt))+summary(receipt.start)+action("/demo/manage","Manage this demo");
      }else if(receipt&&!receipt.pending && receipt.status!=="pending"){
        host.innerHTML=steps(2)+heading(receipt.revision>1?"Demo rescheduled":"Demo confirmed","Your walkthrough is reserved. "+deliveryText(receipt))+
          summary(receipt.start)+confirmationActions();
      }else{
        host.innerHTML=heading("Check your calendar invitation","The invitation contains your confirmed booking details.")+action("/demo/manage","Get help with your booking");
      }
      enter();moveFocus(".stepTitle");
    } catch (error) {
      if(!current())return;
      host.innerHTML=heading("Please try again",h(error.message))+ '<button class="button light block" type="button">Retry</button>';
      $("button").onclick=()=>start();
    }
  }
  if(page==="manage-demo")window.addEventListener("hashchange",()=>{
    if(new URLSearchParams(location.hash.slice(1)).has("booking"))void start();
  });
  if(overlay){
    let overlayAnimation;
    let destination;
    let previousFocus;
    let previousScrollRestoration;
    let closingRequested=false;
    const header=document.querySelector(".site-header");
    const nav=header.querySelector(".nav-shell");
    const background=[...document.querySelectorAll("body > main, body > footer, body > .skip")].filter(element=>!element.inert);
    const backdrop=document.querySelector(".booking-backdrop");
    const landingTitle=document.body.dataset.homeTitle;
    const informationPanels=[...overlay.querySelectorAll("[data-information-page]")];
    const bookingIntro=overlay.querySelector(".booking-intro");
    const pagesByPath={"/demo":"book-demo","/demo/details":"demo-details","/demo/confirmed":"demo-confirmed"};
    for(const panel of informationPanels)pagesByPath["/"+panel.dataset.informationPage]=panel.dataset.informationPage;
    const framePaths=new Set([
      "/signin","/signin/verify","/signin/forgot-password","/signin/email-link","/signin/reset-link-sent",
      "/signin/sign-in-link-sent","/signin/password-saved","/signin/expired","/onboard","/onboard/workspace",
      "/update-password","/change-password","/account","/access-review","/accept-invite","/activate-account",
      "/resources","/resources/customer-review-research","/careers",
    ]);
    let contentFrame, contentFrameStyles;
    function panelFor(url){
      if(url.origin!==location.origin)return null;
      if((framePaths.has(url.pathname)||/^\/careers\/[a-z0-9-]+$/.test(url.pathname))&&
        !(url.pathname==="/onboard"&&url.searchParams.get("add")==="true"))return "public-content";
      return url.search?null:pagesByPath[url.pathname];
    }
    function removeContentFrame(){
      contentFrame?.remove();
      contentFrame=undefined;
      delete overlay.dataset.publicContent;
    }
    function openContentFrame(url){
      removeContentFrame();
      const frame=document.createElement("iframe");
      contentFrame=frame;
      frame.className="public-content-frame";
      frame.title="Replova page";
      frame.src=url.href;
      overlay.setAttribute("aria-label","Replova page");
      overlay.removeAttribute("aria-labelledby");
      overlay.dataset.publicContent="";
      frame.addEventListener("load",async()=>{
        if(frame!==contentFrame)return;
        const doc=frame.contentDocument;
        if(!doc){
          location.replace(url.href);
          return;
        }
        const loaded=new URL(doc.URL);
        if(loaded.protocol==="about:")return;
        if(panelFor(loaded)!=="public-content"){
          location.replace(loaded.href);
          return;
        }
        try{
          contentFrameStyles??=fetch("/v5/public-frame.css").then(response=>{
            if(!response.ok)throw new Error("Panel style unavailable");
            return response.text();
          });
          const css=await contentFrameStyles;
          if(frame!==contentFrame||frame.contentDocument!==doc)return;
          // Leave server-rendered markup intact for React to hydrate inside the frame.
          if("adoptedStyleSheets" in doc){
            const sheet=new doc.defaultView.CSSStyleSheet();
            sheet.replaceSync(css);
            doc.adoptedStyleSheets=[...doc.adoptedStyleSheets,sheet];
          }else{
            const style=doc.createElement("style");
            style.textContent=css;
            doc.head.append(style);
          }
        }catch{
          contentFrameStyles=undefined;
          if(frame===contentFrame)location.replace(loaded.href);
          return;
        }
        frame.title=doc.title||"Replova page";
        overlay.setAttribute("aria-label",frame.title);
        document.title=frame.title;
        history.replaceState(history.state,"",loaded.pathname+loaded.search);
        frame.dataset.ready="";
        if(!loaded.hash){
          const scroll=doc.querySelector(".public-page-scroll");
          if(scroll?.hasAttribute("tabindex"))scroll.focus({preventScroll:true});
          else frame.focus({preventScroll:true});
        }
        doc.defaultView.addEventListener("pagehide",()=>{delete frame.dataset.ready;},{once:true});
        doc.addEventListener("keydown",event=>{
          if(event.key==="Escape"&&!event.defaultPrevented){
            event.preventDefault();
            closeOverlay();
          }
        });
        doc.addEventListener("click",event=>{
          if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          const link=event.target.closest("a[href]");
          if(!link||link.hasAttribute("download")||(link.target&&link.target!=="_self"))return;
          const target=new URL(link.href);
          if(!["http:","https:"].includes(target.protocol))return;
          event.preventDefault();
          event.stopPropagation();
          if(target.origin===location.origin&&target.pathname==="/"&&!target.search){
            closeOverlay();
            return;
          }
          const next=panelFor(target);
          if(next==="public-content"){
            frame.contentWindow.location.replace(target.href);
          }else if(next){
            history.replaceState(history.state,"",target.pathname+target.search+target.hash);
            openOverlay(next,target);
          }else location.assign(target.href);
        },true);
      });
      overlay.append(frame);
    }
    function fitOverlay(){
      const bounds=nav.getBoundingClientRect();
      overlay.style.setProperty("--booking-width",bounds.width+"px");
      overlay.style.setProperty("--booking-top",(bounds.bottom+12)+"px");
    }
    if("ResizeObserver" in window)new ResizeObserver(fitOverlay).observe(nav);
    fitOverlay();
    function holdPageScroll(){
      previousScrollRestoration??=history.scrollRestoration;
      history.scrollRestoration="manual";
    }
    function scrollToSection(target,center){
      if(location.hash!=="#"+target.id)history.pushState(null,"","/#"+target.id);
      const behavior=motion.matches?"instant":"smooth";
      if(center){
        const bounds=target.getBoundingClientRect();
        window.scrollTo({top:window.scrollY+bounds.top+(bounds.height-window.innerHeight)/2,behavior});
      }else target.scrollIntoView({block:"start",behavior});
    }
    function openOverlay(next,url=new URL(location.href)){
      const wasOpen=overlay.open;
      closingRequested=false;
      destination=undefined;
      overlayAnimation?.cancel();
      delete overlay.dataset.closing;
      if(!wasOpen){
        holdPageScroll();
        previousFocus=document.activeElement;
        overlay.show();
        for(const element of background)element.inert=true;
        fitOverlay();
        if(!motion.matches)overlayAnimation=overlay.animate([
          {opacity:0,transform:"translateY(12px) scale(.987)"},
          {opacity:1,transform:"none"},
        ],{duration:280,easing:ease});
      }
      if(next==="public-content"){
        readVersion++;
        page=next;
        overlay.dataset.demoPage=next;
        if(contentFrame?.contentDocument?.URL!==url.href)openContentFrame(url);
        return;
      }
      removeContentFrame();
      overlay.removeAttribute("aria-label");
      const information=informationPanels.find(panel=>panel.dataset.informationPage===next);
      bookingIntro.hidden=host.hidden=Boolean(information);
      for(const panel of informationPanels)panel.hidden=panel!==information;
      if(information){
        readVersion++;
        page=next;
        overlay.dataset.demoPage=next;
        const heading=information.querySelector("h1");
        overlay.setAttribute("aria-labelledby",heading.id);
        document.title=information.dataset.title+" | Replova";
        overlay.querySelector(".booking-scroll").scrollTop=0;
        heading.focus({preventScroll:true});
        const section=document.getElementById(location.hash.slice(1));
        if(information.contains(section))section.scrollIntoView({block:"nearest"});
        return;
      }
      overlay.setAttribute("aria-labelledby","bookingHeading");
      if(wasOpen&&slots.length&&!moving&&(next==="book-demo"||next==="demo-details"))showBookingStep(next);
      else{
        page=next;
        overlay.dataset.demoPage=next;
        if(next==="book-demo")document.title="Request a demo | Replova";
        void start();
      }
    }
    function hideOverlay(){
      if(!overlay.open||overlay.hasAttribute("data-closing"))return;
      readVersion++;
      overlayAnimation?.cancel();
      document.title=landingTitle;
      function finish(){
        removeContentFrame();
        overlay.removeAttribute("aria-label");
        overlay.close();
        delete overlay.dataset.closing;
        closingRequested=false;
        for(const element of background)element.inert=false;
        if(previousScrollRestoration){
          history.scrollRestoration=previousScrollRestoration;
          previousScrollRestoration=undefined;
        }
        const next=destination;
        destination=undefined;
        if(next)requestAnimationFrame(()=>scrollToSection(next.target,next.center));
        else previousFocus?.focus({preventScroll:true});
      }
      if(motion.matches){finish();return}
      overlay.dataset.closing="";
      overlayAnimation=overlay.animate([
        {opacity:1,transform:"none"},
        {opacity:0,transform:"translateY(8px) scale(.99)"},
      ],{duration:220,easing:ease,fill:"forwards"});
      overlayAnimation.finished.then(()=>{
        finish();
        overlayAnimation.cancel();
      },()=>{});
    }
    function closeOverlay(){
      if(closingRequested||overlay.hasAttribute("data-closing"))return;
      closingRequested=true;
      const depth=history.state?.bookingDepth;
      if(depth)history.go(-depth);
      else{
        history.replaceState(null,"","/");
        hideOverlay();
      }
    }
    function closeTimezone(){
      const menu=$(".timezone-menu[open]");
      if(!menu)return false;
      menu.open=false;
      menu.querySelector("summary").focus();
      return true;
    }
    overlay.querySelector(".booking-close").onclick=closeOverlay;
    backdrop.addEventListener("click",closeOverlay);
    document.addEventListener("keydown",event=>{
      if(event.key!=="Escape"||!overlay.open||event.target.closest("[data-nav-disclosure][open]"))return;
      event.preventDefault();
      if(!closeTimezone())closeOverlay();
    });
    overlay.addEventListener("click",event=>{
      if(!event.target.closest(".timezone-menu")){
        const menu=$(".timezone-menu[open]");
        if(menu)menu.open=false;
      }
    });
    document.addEventListener("click",event=>{
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const jump=event.target.closest("[data-dashboard-jump]");
      const anchor=event.target.closest('a[href^="#"]');
      if(jump||overlay.open&&anchor&&header.contains(anchor)){
        const target=document.getElementById(jump?"dashboard-sample":anchor.hash.slice(1));
        if(!target)return;
        event.preventDefault();
        for(const disclosure of header.querySelectorAll("details[open]"))disclosure.open=false;
        if(overlay.open){
          destination={target,center:Boolean(jump)};
          closeOverlay();
        }else scrollToSection(target,true);
        return;
      }
      const link=event.target.closest("a[href]");
      if(!link||link.origin!==location.origin||link.hasAttribute("download")||
        (link.target&&link.target!=="_self"))return;
      const url=new URL(link.href);
      const next=panelFor(url);
      if(!next||next==="demo-details"||next==="demo-confirmed")return;
      if(!overlay.open&&location.pathname!=="/")return;
      if(overlay.open&&next==="book-demo"&&page==="book-demo")return;
      event.preventDefault();
      if(overlay.open)history.replaceState(history.state,"",link.href);
      else{
        holdPageScroll();
        history.pushState({bookingDepth:1},"",link.href);
      }
      openOverlay(next,url);
    });
    window.addEventListener("popstate",()=>{
      const url=new URL(location.href);
      const next=panelFor(url);
      if(location.pathname==="/")hideOverlay();
      else if(next)openOverlay(next,url);
    });
    if(page){
      if(overlay.open)overlay.close();
      openOverlay(page);
    }
  }else{
    if(compactLayout&&page==="book-demo"&&!moving)window.addEventListener("popstate",()=>{
      if(location.pathname==="/demo"||location.pathname==="/demo/details"){
        showBookingStep(location.pathname==="/demo"?"book-demo":"demo-details");
      }
    });
    void start();
  }
})();
