const presented=new WeakMap();
const motionEase="cubic-bezier(.2,.73,.22,1)";
let paintedDialog="",lastSurface="",drawerExit=null;
function hasMotion(){
  return typeof matchMedia==="function"&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function enterMotion(node,variant="content"){
  if(!hasMotion()||!node?.animate||HOSTED.preview&&variant==="panel")return;
  const offset=variant==="panel"?"translateX(14px)":variant==="text"?"translateY(3px)":"translateY(5px)";
  node.animate([{opacity:.05,transform:offset},{opacity:1,transform:"none"}],
    {duration:variant==="panel"?210:variant==="text"?140:170,easing:motionEase});
}
// Remember locally expanded sections when data updates in the same view.
function captureControls(node){
  const active=document.activeElement;
  const inputs=[...node.querySelectorAll("input,select,textarea")];
  const fields=inputs.filter(el=>el.name&&el.type!=="file"&&el.type!=="hidden").map(el=>{
    const toggled=["radio","checkbox"].includes(el.type);
    return {name:el.name,type:el.type,value:el.value,checked:el.checked,toggled,dirty:toggled?el.checked!==el.defaultChecked:el.tagName==="SELECT"?false:el.value!==el.defaultValue};
  }).filter(f=>f.dirty);
  return {open:[...node.querySelectorAll("details")].map(el=>el.open),fields,
    focus:inputs.includes(active)?{id:active.id,name:active.name,start:active.selectionStart,end:active.selectionEnd}:null};
}
function restoreControls(node,snapshot){
  if(!snapshot)return;
  node.querySelectorAll("details").forEach((el,i)=>{if(snapshot.open[i])el.open=true});
  const inputs=[...node.querySelectorAll("input,select,textarea")];
  for(const f of snapshot.fields){
    const el=inputs.find(n=>n.name===f.name&&n.type===f.type&&(!f.toggled||n.value===f.value));
    if(el){if(f.toggled)el.checked=f.checked;else el.value=f.value}
  }
  if(snapshot.focus){
    const {id,name,start,end}=snapshot.focus;
    const el=inputs.find(n=>id?n.id===id:name&&n.name===name);
    if(el){el.focus({preventScroll:true});if(el.setSelectionRange&&start!=null&&end!=null)el.setSelectionRange(start,end)}
  }
}
function patchContent(node,html,key,keep=false){
  const prior=presented.get(node);
  if(prior?.html===html&&prior.key===key)return false;
  const remembered=keep&&prior?.key===key?captureControls(node):null;
  node.innerHTML=html;
  presented.set(node,{html,key});
  restoreControls(node,remembered);
  return true;
}
function refreshResults(node,html,variant="content"){
  if(!node)return;
  node.innerHTML=html;
  enterMotion(node,variant);
}
function shellPiece(node,html){
  if(presented.get(node)===html)return;
  const t=document.createElement("template");t.innerHTML=html;
  const replacement=t.content.firstElementChild;
  for(const attribute of [...node.attributes])if(!replacement.hasAttribute(attribute.name))node.removeAttribute(attribute.name);
  for(const attribute of replacement.attributes)node.setAttribute(attribute.name,attribute.value);
  node.replaceChildren(...replacement.childNodes);
  presented.set(node,html);
}
function patchChatHistory(node,next,scope){
  const keyOf=el=>el.dataset.chatId?"q:"+el.dataset.chatId:el.dataset.response?"a:"+el.dataset.response:el.dataset.chatState;
  const old=new Map([...node.children].map(el=>[keyOf(el),el]));
  let anchor=node.firstElementChild;
  for(const incoming of [...next.children]){
    const key=keyOf(incoming),existing=old.get(key),html=incoming.innerHTML;
    const item=existing||incoming;
    if(existing){
      old.delete(key);
      patchContent(item,html,scope,true);
    }else{
      presented.set(item,{html,key:scope});
    }
    if(item!==anchor)node.insertBefore(item,anchor);
    if(!existing&&item.classList.contains("question"))enterMotion(item,"text");
    anchor=item.nextElementSibling;
  }
  for(const removed of old.values())removed.remove();
}


function displayDrawer(parent,previous,rect){
  let panel=parent.querySelector(".assistant");
  const scope=JSON.stringify([db.business,db.location,activeChat().thread]);
  if(panel&&panel._scope!==scope){if(drawerExit){drawerExit.cancel();drawerExit=null}panel.remove();panel=null}
  if(!ui.chat){
    if(!panel||drawerExit)return;
    if(panel.contains(document.activeElement))$(".askbtn")?.focus({preventScroll:true});
    if(!hasMotion()||!rect||!panel.animate){panel.remove();return}
    Object.assign(panel.style,{position:"fixed",inset:"auto",margin:"0",top:rect.top+"px",left:rect.left+"px",width:rect.width+"px",height:rect.height+"px",pointerEvents:"none"});
    panel.inert=true;panel.setAttribute("aria-hidden","true");
    const anim=panel.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateX(14px)"}],{duration:HOSTED.preview?480:145,easing:motionEase,fill:"forwards"});
    drawerExit=anim;
    anim.onfinish=()=>{if(drawerExit===anim){panel.remove();drawerExit=null}};
    return;
  }
  const reopening=!!drawerExit;
  if(drawerExit){drawerExit.onfinish=null;drawerExit.cancel();drawerExit=null}
  const created=!panel;
  if(!panel){panel=document.createElement("aside");panel.className="assistant";panel.setAttribute("aria-label","Ask Replova");parent.append(panel)}
  panel._scope=scope;
  if(reopening){panel.removeAttribute("style");panel.inert=false;panel.removeAttribute("aria-hidden")}
  const body=panel.querySelector(".chatbody");
  const atBottom=!body||body.scrollHeight-body.scrollTop-body.clientHeight<30,scroll=body?.scrollTop||0;
  const content=assistant(),parsed=document.createElement("template");
  // The panel stays mounted; only the header, conversation or composer whose markup changed is updated.
  if(panel._markup!==content){
    parsed.innerHTML=content;
    const next=parsed.content.firstElementChild;
    for(const child of [...next.children]){
      const target=panel.querySelector("."+child.className);
      if(!target){
        panel.append(child);presented.set(child,{html:child.innerHTML,key:scope});
        if(child.classList.contains("chatbody"))for(const turn of child.children)presented.set(turn,{html:turn.innerHTML,key:scope});
        continue;
      }
      if(child.classList.contains("chatbody")){patchChatHistory(target,child,scope);continue}
      patchContent(target,child.innerHTML,scope,true);
    }
    panel._markup=content;
    const list=panel.querySelector(".chatbody");
    list.scrollTop=atBottom?list.scrollHeight:scroll;
  }
  const input=panel.querySelector("#chatText");
  if(created)input.value=draftText();
  updateComposer(input);
  if(created||reopening)enterMotion(panel,"panel");
  else if(previous!==ui.expanded&&rect&&hasMotion()&&panel.animate){
    const end=panel.getBoundingClientRect();
    panel.animate([{transform:"translate("+(rect.left-end.left)+"px,"+(rect.top-end.top)+"px)",width:rect.width+"px",height:rect.height+"px"},
      {transform:"none",width:end.width+"px",height:end.height+"px"}],{duration:200,easing:motionEase});
  }
}
function ensureDisclosureMotion(){
  if(typeof CSS==="undefined"||CSS.supports("selector(details::details-content)")&&CSS.supports("interpolate-size:allow-keywords"))return;
  // Older engines can still animate a native disclosure, including reversal partway through.
  document.querySelectorAll("details:not([data-motion-ready])").forEach(el=>{
    el.dataset.motionReady="";const summary=el.querySelector(":scope > summary");if(!summary)return;
    let animation=null,opening=false;
    summary.addEventListener("click",ev=>{
      if(!hasMotion()||!el.animate||ev.target.closest("button,a,input,select"))return;
      ev.preventDefault();
      const start=el.getBoundingClientRect().height;
      opening=animation?!opening:!el.open;
      if(animation){animation.onfinish=null;animation.cancel()}
      el.style.height="";el.open=true;
      const full=el.getBoundingClientRect().height;
      el.open=false;
      const closed=el.getBoundingClientRect().height;
      el.open=true;el.style.overflow="clip";
      animation=el.animate([{height:start+"px"},{height:(opening?full:closed)+"px"}],{duration:190,easing:motionEase});
      animation.onfinish=()=>{el.open=opening;el.style.overflow="";animation=null};
    });
  });
}
function prepareControls(){enableSelects();ensureDisclosureMotion()}


// Browsers with customizable native pickers use the CSS animation. Other modern
// browsers keep native form semantics and get an equivalent keyboard-operated popup.
let openPicker=null, pickerCounter=0;
function enableSelects(){
  if(typeof CSS==="undefined"||CSS.supports("appearance","base-select")||typeof HTMLElement==="undefined"||!("showPopover" in HTMLElement.prototype))return;
  for(const sel of document.querySelectorAll("select:not([multiple]):not([data-enhanced])")){
    if(sel.size>1||sel.disabled)continue;
    sel.dataset.enhanced="true";
    const host=document.createElement("span"), trigger=document.createElement("button"),menu=document.createElement("span");
    const name=sel.closest("label")?.querySelector("span")?.textContent||sel.getAttribute("aria-label")||sel.name;
    const label=()=>sel.selectedOptions[0]?.text||"Select";
    const refresh=()=>{trigger.textContent=label();trigger.setAttribute("aria-label",name+", "+label())};
    sel.after(host);host.className="selectHost";host.append(trigger,menu);
    sel.classList.add("nativeMirror");sel.tabIndex=-1;sel.setAttribute("aria-hidden","true");
    trigger.type="button";trigger.className="pickerTrigger";trigger.setAttribute("role","combobox");trigger.setAttribute("aria-haspopup","listbox");
    menu.id="picker-"+(++pickerCounter);menu.className="optionPopup";menu.popover="manual";menu.setAttribute("role","listbox");menu.setAttribute("aria-label",name);
    trigger.setAttribute("aria-controls",menu.id);trigger.setAttribute("aria-expanded","false");refresh();
    let active=sel.selectedIndex,typed="",lastKey=0;
    const options=[...sel.options];
    const move=i=>{
      if(i<0||i>=options.length||options[i].disabled)return;
      active=i;[...menu.children].forEach((n,k)=>n.classList.toggle("active",i===k));
      trigger.setAttribute("aria-activedescendant",menu.children[i].id);menu.children[i].scrollIntoView({block:"nearest"});
    };
    const close=()=>{if(menu.matches(":popover-open"))menu.hidePopover();trigger.setAttribute("aria-expanded","false");trigger.removeAttribute("aria-activedescendant");if(openPicker?.menu===menu)openPicker=null};
    const commit=i=>{if(options[i]?.disabled)return;sel.selectedIndex=i;refresh();close();trigger.focus();sel.dispatchEvent(new Event("change",{bubbles:true}))};
    options.forEach((o,i)=>{const node=document.createElement("span");node.id=menu.id+"-"+i;node.setAttribute("role","option");node.textContent=o.text;node.addEventListener("click",()=>commit(i));menu.append(node)});
    const open=()=>{
      openPicker?.close();const r=trigger.getBoundingClientRect();
      const space=Math.max(96,innerHeight-r.bottom-10),above=space<160&&r.top>space;
      Object.assign(menu.style,{width:r.width+"px",left:r.left+"px",maxHeight:Math.min(285,above?r.top-10:space)+"px",top:above?"auto":r.bottom+4+"px",bottom:above?innerHeight-r.top+4+"px":"auto"});
      menu.showPopover();openPicker={menu,host,close};trigger.setAttribute("aria-expanded","true");[...menu.children].forEach((n,k)=>n.setAttribute("aria-selected",String(sel.selectedIndex===k)));move(sel.selectedIndex);
    };
    trigger.addEventListener("click",e=>{e.preventDefault();menu.matches(":popover-open")?close():open()});
    trigger.addEventListener("keydown",e=>{
      const on=menu.matches(":popover-open");
      if(e.key==="Tab"){close();return}
      if(!on&&["ArrowDown","ArrowUp"," ","Enter"].includes(e.key)){e.preventDefault();open();return}
      if(!on)return;
      if([" ","Enter"].includes(e.key)){e.preventDefault();commit(active);return}
      if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();return}
      if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){e.preventDefault();move(e.key==="Home"?0:e.key==="End"?options.length-1:Math.max(0,Math.min(options.length-1,active+(e.key==="ArrowDown"?1:-1))));return}
      if(e.key.length===1){typed=Date.now()-lastKey>750?e.key.toLowerCase():typed+e.key.toLowerCase();lastKey=Date.now();move(options.findIndex(o=>o.text.toLowerCase().startsWith(typed)))}
    });
  }
}
document.addEventListener("pointerdown",e=>{if(openPicker&&!openPicker.host.contains(e.target))openPicker.close()},true);
window.addEventListener("resize",()=>openPicker?.close());
