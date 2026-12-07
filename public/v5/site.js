"use strict";
const one=(selector,root=document)=>root.querySelector(selector);
const all=(selector,root=document)=>Array.from(root.querySelectorAll(selector));
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const mast=one(".mast"),rail=one(".routeRail"),glow=one(".navGlow");
const trigger=one("#productTrigger"),flyout=one("#productMenu"),mobile=one("#mobileNav"),menu=one(".menuButton");
const small=matchMedia("(max-width:760px)"),hover=matchMedia("(hover:hover) and (pointer:fine)");
let pinned=false,closeTimer=0;
function pointTo(item){
  if(!item||small.matches){rail.classList.remove("lit");return}
  const parent=rail.getBoundingClientRect(),box=item.getBoundingClientRect();
  glow.style.setProperty("--glow-left",(box.left-parent.left-rail.clientLeft)+"px");
  glow.style.setProperty("--glow-width",box.width+"px");rail.classList.add("lit");
}
function primary(){return flyout.classList.contains("open")?trigger:one('[data-rail][aria-current="page"],[data-rail].onProduct')}
function products(open){
  clearTimeout(closeTimer);trigger.setAttribute("aria-expanded",String(open));flyout.inert=!open;
  flyout.classList.toggle("open",open);if(!open)pinned=false;pointTo(open?trigger:primary());
}
function mobileMenu(open){
  menu.setAttribute("aria-expanded",String(open));menu.setAttribute("aria-label",open?"Close navigation":"Open navigation");mobile.inert=!open;mobile.classList.toggle("open",open);
}
for(const item of all("[data-rail]")){
  item.addEventListener("pointerenter",()=>{if(!hover.matches)return;if(item!==trigger&&(pinned||flyout.contains(document.activeElement)))return;if(item!==trigger)products(false);pointTo(item)});
  item.addEventListener("focus",()=>{if(item!==trigger)products(false);pointTo(item)});
}
one(".productsWrap").addEventListener("pointerenter",()=>{if(hover.matches)products(true)});
one(".productsWrap").addEventListener("pointerleave",()=>{if(!pinned&&!flyout.contains(document.activeElement))closeTimer=setTimeout(()=>products(false),170)});
rail.addEventListener("pointerleave",()=>{if(!flyout.classList.contains("open"))pointTo(primary())});
rail.addEventListener("focusout",e=>{if(e.relatedTarget&&!rail.contains(e.relatedTarget)){products(false);pointTo(primary())}});
trigger.addEventListener("click",()=>{const show=!(pinned&&flyout.classList.contains("open"));products(show);pinned=show});
trigger.addEventListener("keydown",e=>{if(e.key==="ArrowDown"){e.preventDefault();products(true);pinned=true;one("a",flyout).focus({preventScroll:true})}});
menu.addEventListener("click",()=>mobileMenu(mobile.inert));
mobile.addEventListener("click",e=>{if(e.target.closest("a"))mobileMenu(false)});
mast.addEventListener("focusout",e=>{if(e.relatedTarget&&!mast.contains(e.relatedTarget))mobileMenu(false)});
document.addEventListener("pointerdown",e=>{if(!one(".productsWrap").contains(e.target))products(false);if(!mast.contains(e.target))mobileMenu(false)});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape")return;
  if(!flyout.inert){e.preventDefault();trigger.focus({preventScroll:true});products(false)}
  else if(!mobile.inert){e.preventDefault();menu.focus({preventScroll:true});mobileMenu(false)}
});
small.addEventListener("change",()=>{if(small.matches)products(false);else mobileMenu(false);pointTo(primary())});
new ResizeObserver(()=>pointTo(primary())).observe(rail);pointTo(primary());
const onScroll=()=>mast.classList.toggle("isCompact",scrollY>24);
window.addEventListener("scroll",onScroll,{passive:true});onScroll();
window.addEventListener("pageshow",event=>{if(event.persisted){products(false);mobileMenu(false)}});

if("IntersectionObserver" in window&&!motion.matches){
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add("enter");observer.unobserve(entry.target)}},{threshold:.1});
  all(".reveal").forEach(section=>observer.observe(section));
}

// Keep the last decoded capture visible until the requested screen is ready.
const screenTransitions = new WeakMap();
function updateCapture(link, screen, path, animate) {
  const previous = screenTransitions.get(link);
  if (previous?.path === path) return;
  const animateChange = animate && !motion.matches && screen.animate;
  let ghost;
  if (animateChange && (previous?.ghost || (screen.complete && screen.naturalWidth && screen.getAttribute("src") !== path))) {
    // Flatten an interrupted blend so the next one begins at the exact visible image.
    const copy = document.createElement("canvas");
    copy.width = screen.naturalWidth || previous.ghost.width;
    copy.height = screen.naturalHeight || previous.ghost.height;
    const context = copy.getContext("2d");
    if (context) {
      const hasBase = screen.complete && screen.naturalWidth > 0;
      if (hasBase) context.drawImage(screen,0,0,copy.width,copy.height);
      if (previous?.ghost) {
        context.globalAlpha = hasBase ? Number(getComputedStyle(previous.ghost).opacity) : 1;
        context.drawImage(previous.ghost,0,0,copy.width,copy.height);
      }
      copy.className = "screenGhost"; copy.setAttribute("aria-hidden","true");
      link.append(copy); ghost = copy;
    }
  }
  previous?.fade?.cancel(); previous?.ghost?.remove();
  const state = {path, ghost, fade:null}; screenTransitions.set(link,state);
  link.href = path; screen.src = path;
  const field = link.closest("[data-pixel-field]");
  const name = path.split("/").pop().replace(".webp","");
  pixelFields.select(field,name);
  link.setAttribute("aria-busy","true");
  screen.decode().then(() => {
    if (screenTransitions.get(link) !== state) return;
    link.removeAttribute("aria-busy");
    if (!ghost) return;
    const remove = () => { if (screenTransitions.get(link) === state) { ghost.remove(); state.ghost = null; } };
    if (motion.matches || !animateChange) { remove(); return; }
    state.fade = ghost.animate([{opacity:1},{opacity:0}],{duration:280,easing:"ease-out",fill:"forwards"});
    state.fade.onfinish = remove;
  }).catch(() => {
    if (screenTransitions.get(link) === state) link.removeAttribute("aria-busy");
  });
}

// Use the original captured screen at both sizes and keep the full-tour link in sync.
for(const preview of all(".inlinePreview")){
  const link=one(".screenLink",preview),screen=one("img",link);
  const caption=one(".previewCaption",preview),destination=one(".tourDestination",preview);
  const buttons=all("[data-preview-shot]",preview);
  for(const button of buttons){
    button.addEventListener("click",()=>{
      if(button.getAttribute("aria-pressed")==="true")return;
      for(const other of buttons)other.setAttribute("aria-pressed",String(other===button));
      const path="/v5/media/tour/"+button.dataset.previewShot+".webp";
      updateCapture(link,screen,path,true);screen.alt=button.dataset.caption;
      link.dataset.label=button.textContent+" · Sample workspace";
      caption.textContent=button.dataset.caption;
      destination.href="/tour"+button.dataset.route;
    });
  }
}
const appConsole=one(".appConsole");
if(appConsole){
  const apps=all(".appChoice",appConsole);
  for(const button of apps){
    button.addEventListener("click",()=>{
      if(button.getAttribute("aria-pressed")==="true")return;
      for(const other of apps)other.setAttribute("aria-pressed",String(other===button));
      one("#selectedAppLogo").src=one("img",button).src;
      one("#appTitle").textContent=button.dataset.name;
      one("#appScope").textContent=button.dataset.scope;
      one("#appDetailText").textContent=button.dataset.detail;
      if(!motion.matches&&button.animate)one(".appDetail").animate([{opacity:.55,transform:"translateY(2px)"},{opacity:1,transform:"translateY(0)"}],{duration:180});
    });
  }
}

const guides={
 pickup:{name:"A long wait at pickup",location:"Mission",device:"Pickup counter Tap",quote:"My order was ready, but I waited ten minutes for someone to hand it over.",
 sources:[["Shift schedule","The pickup lead’s lunch starts at noon. The next lead starts at 12:30."],["Team handoff","Two orders were waiting at the shelf during the same half hour."]],
 options:["Backup at pickup","Shelf checks"],plans:["Assign a backup at pickup from noon to 12:30.","Have the floor lead check the pickup shelf during lunch."],
 outcomes:["Someone handed me my order as soon as I walked up.","The floor lead checked my order and brought it straight over."]},
 desk:{name:"An unattended front desk",location:"North Beach",device:"Reception desk Tap",quote:"I was ready to book again, but nobody was at reception when I left.",
 sources:[["Shift schedule","The receptionist is on break during the last fifteen minutes of morning appointments."],["Team handoff","The morning team asked who would handle rebookings while the desk was empty."]],
 options:["Break cover","Offer rebooking"],plans:["Assign a named break cover at reception.","Ask the appointment lead to offer rebooking before checkout."],
 outcomes:["I found someone at the desk and booked my next visit before I left.","My appointment lead offered to rebook me before I reached the desk."]},
 checkout:{name:"A confusing checkout line",location:"Hayes Valley",device:"Checkout area Dot",quote:"I couldn’t tell which line was open, so I put my items back.",
 sources:[["Store procedure","Customers normally enter at register one. During breaks, service moves to register two."],["Team message","Staff noticed customers waiting at the closed lane after the register changed."]],
 options:["Move the marker","Direct the line"],plans:["Move the line marker when a register changes.","Assign a floor teammate to direct the line during breaks."],
 outcomes:["The sign pointed me straight to the register that was open.","Someone showed me which line to use, and I checked out right away."]}
};
function buildTour(){
  const events=["feedback","evidence","plan","outcome"],choices=new Map(),link=one(".tourFigure .screenLink"),screen=one("img",link);
  let activeCase,stage,variant;
  function read(){
    const [key,view,alt]=location.hash.slice(1).split("/");
    activeCase=Object.hasOwn(guides,key)?key:"pickup";stage=events.includes(view)?view:"feedback";variant=stage!=="feedback"&&alt==="alt"?1:0;
    if(stage==="plan"||stage==="outcome")choices.set(activeCase,variant);
  }
  function go(key,view,alt=0){
    const hash="#"+key+"/"+view+(alt&&view!=="feedback"?"/alt":"");
    if(location.hash!==hash)history.pushState(null,"",hash);
    show(true);
  }
  function show(animate){
    read();const g=guides[activeCase],index=events.indexOf(stage);
    const title=["Customer submission",g.sources[variant][0],"Employee instruction","Follow-up submission"][index];
    const copy=[g.quote,g.sources[variant][1],g.plans[variant],g.outcomes[variant]][index];
    const capture="/v5/media/tour/"+activeCase+"-"+stage+(variant?"-alt":"")+".webp";
    const label=g.name+" · "+title;
    all("[data-case]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.case===activeCase)));
    all("[data-stage]").forEach(b=>{if(b.dataset.stage===stage)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current")});
    one("#viewName").textContent=title;one("#viewCaption").textContent=(index===0||index===3)?"“"+copy+"”":copy;
    one("#viewPath").textContent=g.location+" · "+["Feedback","Issue evidence","Action plan","Outcome"][index];
    const variants=one("#variants");const focused=variants.contains(document.activeElement);
    variants.replaceChildren();
    if(stage!=="feedback"){
      const group=document.createElement("div");group.className="variantList";group.setAttribute("role","group");
      const caption=stage==="evidence"?"Source record":"Instruction";
      group.setAttribute("aria-label",caption);const tag=document.createElement("span");tag.textContent=caption;group.append(tag);
      const labels=stage==="evidence"?g.sources.map(s=>s[0]):g.options;
      labels.forEach((text,n)=>{
        const b=document.createElement("button");b.type="button";b.textContent=text;b.setAttribute("aria-pressed",String(n===variant));
        b.onclick=()=>go(activeCase,stage,n);group.append(b);
      });
      variants.append(group);if(focused)one('[aria-pressed="true"]',group).focus({preventScroll:true});
    }
    const next=one("#nextView");next.textContent=["View evidence","View plan","View outcome","Back to feedback"][index];
    next.onclick=()=>{const target=events[(index+1)%4];go(activeCase,target,["plan","outcome"].includes(target)?choices.get(activeCase)||0:0)};
    updateCapture(link,screen,capture,animate);
    screen.alt=title+" in the Replova dashboard for "+g.location+". "+copy;link.dataset.label=label;
    if(animate)one("#tourStatus").textContent=label;
  }
  all("[data-case]").forEach(b=>b.onclick=()=>go(b.dataset.case,"feedback"));
  all("[data-stage]").forEach(b=>b.onclick=()=>go(activeCase,b.dataset.stage,["plan","outcome"].includes(b.dataset.stage)?choices.get(activeCase)||0:0));
  window.addEventListener("popstate",()=>show(true));show(false);
}
if(one(".tourGrid"))buildTour();

const viewer=one("#viewer"),larger=one("#largeShot"),pan=one(".panArea"),zoom=one("#zoom");let opener;
function setZoom(active){pan.classList.toggle("zoomed",active);zoom.setAttribute("aria-pressed",String(active));zoom.textContent=active?"Fit to screen":"Actual size";pan.scrollLeft=0;pan.scrollTop=0}
all("[data-expand]").forEach(link=>link.addEventListener("click",e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||!viewer.showModal)return;
  e.preventDefault();opener=link;larger.src=link.href;larger.alt=one("img",link).alt;one("#viewerTitle").textContent=link.dataset.label||"Dashboard screenshot";
  pixelFields.select(pan,link.closest("[data-pixel-field]").dataset.pixelField);
  setZoom(false);viewer.showModal();document.body.classList.add("viewerOpen");one("#closeViewer").focus({preventScroll:true});
}));
function closeView(){
  if(!viewer.open)return;
  viewer.close();
  document.body.classList.remove("viewerOpen");
  opener?.focus({preventScroll:true});
}
one("#closeViewer").onclick=closeView;zoom.onclick=()=>setZoom(!pan.classList.contains("zoomed"));
viewer.addEventListener("cancel",e=>{e.preventDefault();closeView()});
viewer.addEventListener("click",e=>{const b=viewer.getBoundingClientRect();if(e.target===viewer&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))closeView()});
