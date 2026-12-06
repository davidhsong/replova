
function feedbackCompact(f){
  return '<button class="feedcompact"'+a("feedback",f.id)+'><div>'+pill(f.rating+"/5",f.rating>3?"green":"amber","star")+'<small>'+esc(stamp(f.at))+' · '+esc(f.loc)+'</small></div><p>'+esc(f.body)+'</p></button>'
}
function feedbackList(){
  let fs=scoped(B().feedback).filter(f=>f.at<=B().clock&&(ui.sentiment==="Flagged"?f.flag:!f.flag)&&(ui.sentiment==="Positive"?f.rating>=4:ui.sentiment==="Concerns"?f.rating<=3:true)&&(ui.rating==="Any rating"||String(f.rating)===ui.rating)&&(ui.dev==="All devices"||f.device===ui.dev)&&(ui.cat==="All categories"||f.tags.includes(ui.cat))&&(ui.date==="All dates"||B().clock-f.at<=(ui.date==="Last 24 hours"?1:ui.date==="Last 30 days"?30:7)*DAY)&&[f.body,f.id,f.loc,...f.tags].join(" ").toLowerCase().includes(ui.fQ.toLowerCase())).sort((a,b)=>b.at-a.at);
  if(!fs.length)return empty("No matching submissions","Choose another filter or submit feedback from a device preview.","message-square-text");
  return '<div class="listlabel">'+fs.length+' submissions</div>'+fs.slice(0,ui.feedbackLimit).map(f=>'<button class="feedbackrow"'+a("feedback",f.id)+'><span class="ratingBox '+(f.rating>=4?"green":"amber")+'">'+icon("star",14)+f.rating+'</span><span><b>'+esc(f.body)+'</b><small>'+esc(f.loc)+' · '+esc(B().devices.find(d=>d.id===f.device)?.area||"Device")+' · '+esc(stamp(f.at))+'</small><span class="tags">'+f.tags.map(t=>'<em>'+esc(t)+'</em>').join("")+(f.issues.length?'<em>'+f.issues.length+' linked '+(f.issues.length===1?"issue":"issues")+'</em>':"")+'</span></span>'+icon("chevron-right",15)+'</button>').join("")+(ui.feedbackLimit<fs.length?btn("Load more submissions","more-feedback"):"")
}
function feedbackPage(){
  let fs=scoped(B().feedback).filter(f=>!f.flag);
  let concerns=new Map;
  fs.filter(f=>f.rating<=3).forEach(f=>f.tags.filter(t=>t!=="Staff care").forEach(t=>concerns.set(t,(concerns.get(t)||0)+1)));
  let top=[...concerns].sort((a,b)=>b[1]-a[1])[0];
  return pageHead("Feedback","Anonymous customer submissions.")+'<div class="summaryband">'+line("Submissions",fs.length)+line("Positive visits",fs.filter(f=>f.rating>=4).length)+line("Most reported concern",top?top[0]:"None yet")+
  '</div><div class="section-title"><h2>Customer submissions</h2>'+btn("Filters","modal","feedback-filters","list-filter")+'</div>'+tabs(["All feedback","Concerns","Positive","Flagged"].map(x=>[x,x]),"sentiment",ui.sentiment)+
  '<label class="inline-search">'+icon("search",16)+
  '<input id="feedbackQuery" aria-label="Search feedback" value="'+esc(ui.fQ)+
  '" placeholder="Search customer feedback"></label><div id="feedbackList">'+feedbackList()+'</div>'
}
function devicesPage(){
  let ds=scoped(B().devices);
  return pageHead("Devices","Placards and stickers by location.",'<div class="deviceActions">'+btn("Order hardware","open-setting","hardware","package")+btn("Add device","new-device","","plus","btn primary")+'</div>')+'<div class="summaryband">'+line("Active destinations",ds.filter(x=>x.state==="Active").length)+line("Placards",ds.filter(x=>x.type==="Placard").length)+line("Stickers",ds.filter(x=>x.type==="Sticker").length)+
  '</div><section><div class="section-title"><h2>Device directory</h2><span class="muted">'+ds.length+' devices</span></div>'+(!ds.length?empty("Add your first device","Choose a location and create a unique customer feedback link.","nfc"):'<div class="directory">'+ds.map(d=>{
    let f=B().feedback.filter(f=>f.device===d.id);
    return '<button class="directoryrow"'+a("device",d.id)+'><span class="tile '+(d.type==="Placard"?"teal":"purple")+'">'+icon(d.type==="Placard"?"tablet-smartphone":"nfc",20)+
    '</span><span class="grow"><b>'+esc(d.name)+'</b><small>'+esc(d.type)+' · '+esc(d.loc)+' · '+esc(d.area)+
    '</small></span><span class="secondarycol">'+f.length+' submissions</span>'+pill(d.state,d.state==="Active"?"green":"muted") +icon("chevron-right",15)+'</button>'
  }).join("")+'</div>')+'</section>'
}
function deviceUrl(d){
  return location.origin+"/t/"+encodeURIComponent(d.id);
}
function deviceDetail(d){
  let fs=B().feedback.filter(f=>f.device===d.id).sort((a,b)=>b.at-a.at);
  return line("Type",d.type)+line("Location / area",d.loc+" / "+d.area)+line("Activation",d.state)+line("Link availability",d.state==="Active"?"Accepting feedback":"Disabled")+line("Submissions",fs.length)+line("Most recent",fs.length?stamp(fs[0].at):"No submissions yet")+line("Created",stamp(d.created,true))+field("Feedback destination",'<input readonly value="'+esc(deviceUrl(d))+'">')+'<div class="actionbar">'+btn("Preview feedback form","device-preview",d.id,"smartphone","btn primary")+btn("Copy URL","copy-url",d.id,"copy")+btn("Test link","test-device",d.id,"link")+
  '</div><details><summary>Device setup & management</summary><p>Write the destination as a URL record with an NFC writing app, then hold your phone near the tag to test it. '+(HOSTED?'The destination accepts anonymous feedback without an owner login.':'The private preview stores submissions in this browser.')+'</p><div class="actionbar">'+btn("Edit or reassign","edit-device",d.id,"pencil")+(d.state!=="Archived"?btn(d.state==="Active"?"Deactivate":"Reactivate","device-state",d.id)+btn("Archive","archive-device",d.id):btn("Restore device","device-state",d.id))+'</div></details>'
}
function feedbackDetail(f){
  return '<div class="detailmeta">'+pill(f.rating+"/5",f.rating>=4?"green":"amber","star")+meta("map-pin",f.loc)+'</div><blockquote>'+esc(f.body)+'</blockquote>'+line("Submitted",stamp(f.at))+line("Device",B().devices.find(d=>d.id===f.device)?.name||"Unknown")+line("Categories",f.tags.join(", "))+'<h3>Linked issues</h3>'+ (f.issues.map(getIssue).filter(Boolean).map(x=>btn(x.title,"issue",x.id,"layers-3","sourceLink")).join("")||'<p class="muted">No issue associated.</p>')+'<div class="actionbar">'+btn("Investigate feedback","investigate",f.id,"link")+btn(f.flag?"Restore submission":"Flag as invalid","flag",f.id,"flag")+'</div>'
}
