const overviewPeriods={"7":"Last 7 days","30":"Last 30 days",all:"All time"};
const briefTopicName=tag=>({"Wayfinding":"Directions and signs","Service speed":"Waiting times","Procedure":"Procedures","Communication":"Team communication"}[tag]||tag);
const countLabel=(n,one,many=one+"s")=>n+" "+(n===1?one:many);
function businessContext(issues,locs){
  const b=B(),apps=new Map();
  for(const [app,connection] of Object.entries(b.cons)){
    const places=locs.filter(loc=>hasScope(app,loc));
    if(places.length)apps.set(app,{app,connection,places,items:[]});
  }
  function add(x,app,key,title,origin,body,at,extra={}){
    const group=apps.get(app);
    if(group&&group.places.includes(x.loc))group.items.push({app,key,x,title,origin,body,at,...extra});
  }
  for(const x of issues){
    {
      records(x).forEach((r,index)=>{
        if(r.available)add(x,r.app,x.id+"/source/"+r.app,r.title,r.origin,r.body,r.at,{index,kind:"excerpt",fresh:r.fresh});
      });
    }
    x.log.forEach((log,i)=>{
      const verifiedBooking=x.trail?.some(t=>t.stage==="booking"&&t.at===log.at);
      const app=verifiedBooking?"Google Calendar":log.who;
      if(!apps.has(app))return;
      add(x,app,x.id+"/event/"+i,verifiedBooking?"Confirmed service visit":"Action receipt",verifiedBooking?"Service calendar":"Issue activity",log.msg,log.at,{kind:verifiedBooking?"booking":"receipt"});
    });
  }
  for(const group of apps.values())group.items.sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key));
  return [...apps.values()];
}
function overviewSnapshot(period=ui.overviewPeriod||"7"){
  if(!Object.hasOwn(overviewPeriods,period))period="7";
  const b=B(),end=b.clock,start=period==="all"?-Infinity:end-Number(period)*DAY;
  const locs=db.location==="All locations"?b.locs:[db.location];
  const issues=scoped(b.issues),devices=scoped(b.devices);
  const all=scoped(b.feedback).filter(f=>!f.flag&&f.at<=end);
  const visits=all.filter(f=>f.at>=start);
  const previous=period==="all"?[]:all.filter(f=>f.at<start&&f.at>=start-Number(period)*DAY);
  const mean=list=>list.length?list.reduce((n,f)=>n+f.rating,0)/list.length:null;
  const concerns=visits.filter(f=>f.rating<=3),topics=new Map();
  for(const f of concerns){
    for(const tag of new Set(f.tags.filter(t=>t!=="Staff care"&&t!=="Guest experience"))){
      topics.set(tag,(topics.get(tag)||0)+1);
    }
  }
  const byTopic=[...topics].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const attention=issueByName(issues.filter(x=>stageGroup(x.stage)==="attention"&&!x.pending));
  const working=issues.filter(x=>stageGroup(x.stage)==="progress"||x.pending);
  const savings=savingsSummary(period);
  return {b,period,locs,issues,devices,visits,previous,mean:mean(visits),previousMean:mean(previous),concerns,byTopic,attention,working,savings,apps:businessContext(issues,locs)};
}
function overviewFocus(m){
  const x=m.attention[0];
  const label=x?countLabel(m.attention.length,"decision")+" waiting now":m.working.length?countLabel(m.working.length,"issue")+" in progress":"Needs you now";
  if(!x){
    const hasHistory=m.issues.length||m.visits.length;
    const activeDevice=m.devices.some(d=>d.state==="Active");
    const destination=!hasHistory&&!activeDevice?"Devices":m.working.length?"Issues":"Feedback";
    const button=!hasHistory&&!activeDevice?(m.devices.length?"Review devices":"Set up a device"):m.working.length?"View work in progress":"View feedback";
    const underway=issueByName(m.working)[0];
    const note=underway?"Currently tracking "+underway.title.toLowerCase()+" at "+underway.loc+".":m.savings.rows.length?"Latest verified fix: "+m.savings.rows[0].x.title+".":hasHistory?"Review customer feedback and verified outcomes below.":activeDevice?"Your feedback devices are ready to collect customer responses.":m.devices.length?"Activate a feedback device to start collecting responses.":"Add a feedback device so customers can share their experience.";
    return '<section class="briefFocus"><div class="focusText"><span class="focusLabel">'+icon("circle-check",15)+esc(label)+'</span><h2>'+(hasHistory?"No decisions waiting":"Ready for your first customer response")+'</h2><p>'+esc(note)+'</p></div>'+
    btn(button,destination==="Issues"?"brief-queue":"nav",destination==="Issues"?"progress":destination,"","btn")+'</section>';
  }
  const mentions=reports(x).length;
  const action=issueReason(x);
  const linked=m.apps.flatMap(g=>g.items).filter(r=>r.x.id===x.id&&r.kind==="excerpt");
  const relevant=linked.filter(r=>(x.kind==="staff"?["Slack","Homebase"]:["Gmail","Google Drive"]).includes(r.app)).slice(0,2);
  return '<section class="briefFocus"><div class="focusText"><span class="focusLabel">'+icon("inbox",15)+esc(label)+'</span><h2>'+esc(x.title)+'</h2><p>'+esc(x.loc)+' · '+esc(action)+' · '+esc(x.due)+'</p>'+
    '<div class="briefCites">'+btn(countLabel(mentions,"customer report"),"case-evidence",x.id,"message-square-text","briefCite")+
    relevant.map(r=>btn(r.app,"brief-record",r.key,"","briefCite")).join("")+'</div></div><div class="focusActions">'+btn("Review decision","brief-review",x.id,"","btn primary")+
    (m.attention.length>1?btn("See all "+m.attention.length,"brief-queue","attention","","textbtn"):"")+'</div></section>';
}
function overviewMetrics(m){
  const totals=m.savings,delta=m.mean!==null&&m.previousMean!==null?Math.round((m.mean-m.previousMean)*10)/10:null;
  const ratingHint=delta===null?"Out of 5 stars":delta===0?"Level with prior period":(delta>0?"+":"")+delta.toFixed(1)+" vs. prior period";
  const difference=m.visits.length-m.previous.length;
  const comparison=m.period==="all"?"Across recorded visits":!m.previous.length?"No prior-period responses":(difference>0?"+":"")+difference+" vs. prior "+m.period+" days";
  const metrics=[
    ["Customer responses",m.visits.length,comparison,"brief-feedback",""],
    ["Average rating",m.mean===null?"—":m.mean.toFixed(1)+"/5",m.mean===null?"No ratings in this period":ratingHint,"brief-feedback",""],
    ["Verified fixes",totals.rows.length,countLabel(m.working.length,"issue")+" in progress now","brief-outcomes",""],
    ["Est. time saved",duration(totals.minutes),totals.value===null?"Time on verified issues":currency(totals.value)+" in staff time","ask-savings",m.period]
  ];
  return '<div class="briefMetrics">'+metrics.map(([name,v,sub,act,ref])=>'<button'+a(act,ref)+'><span>'+esc(name)+'</span><strong>'+esc(v)+'</strong><small>'+esc(sub)+'</small></button>').join("")+'</div>';
}
function overviewFeedback(m){
  const top=m.byTopic[0],positive=m.visits.filter(f=>f.rating>=4).length;
  let line=!m.visits.length?"No customer responses in this period.":!m.concerns.length?"Every response was rated 4 or 5 stars.":!top?"Open the responses to see what customers reported.":countLabel(top[1],"response")+" rated 3 stars or lower mentioned "+briefTopicName(top[0]).toLowerCase()+".";
  return '<section class="briefSection"><div class="briefSectionHead"><h2>Customer feedback</h2>'+ib("Open feedback for this period","brief-feedback","","arrow-up-right")+'</div><p class="briefStatement">'+esc(line)+'</p>'+
    (m.byTopic.length?'<div class="topicBars" aria-label="Topics mentioned in responses rated 1 to 3 stars">'+m.byTopic.slice(0,3).map(([topic,n])=>'<button title="'+esc(countLabel(n,"response")+' tagged '+topic)+'"'+a("brief-feedback",topic)+'><span>'+esc(briefTopicName(topic))+'</span><i aria-hidden="true"><b style="width:'+(100*n/m.concerns.length)+'%"></b></i><strong>'+n+'</strong></button>').join("")+'</div>':"")+
    (m.visits.length?'<p class="briefFoot">'+countLabel(positive,"positive response")+' · '+countLabel(m.concerns.length,"rated 1–3","rated 1–3")+'</p>':"")+'</section>';
}
function operatingHighlights(m){
  const list=m.apps.flatMap(g=>g.items);
  const first=m.attention[0];
  const verifiedVisit=list.filter(r=>r.kind==="booking"&&r.x.stage==="booking").sort((a,b)=>b.at-a.at)[0];
  const staff=list.find(r=>r.x.id===first?.id&&r.app==="Slack"&&r.kind==="excerpt");
  const service=list.find(r=>r.app==="Gmail"&&r.x.kind==="vendor"&&r.x.stage!=="verified");
  const pool=[verifiedVisit,staff,service,...list.filter(r=>r.kind==="receipt").sort((a,b)=>b.at-a.at),...list.filter(r=>r.x.stage!=="verified").sort((a,b)=>b.at-a.at)];
  const picked=[],seen=new Set();
  for(const r of pool){
    if(!r||seen.has(r.app)||picked.some(p=>p.key===r.key))continue;
    picked.push(r);seen.add(r.app);
    if(picked.length===3)break;
  }
  return picked;
}
function overviewOperations(m){
  const rows=operatingHighlights(m);
  return '<section class="briefSection"><div class="briefSectionHead"><h2>From your connected apps</h2>'+ib("Manage connected apps","nav","Integrations","arrow-up-right")+'</div>'+
    (rows.length?'<div class="opNotes">'+rows.map(r=>'<button'+a("brief-record",r.key)+'>'+appMark(r.app)+'<span><strong>'+esc(r.body.split(/(?<=[.!?])\s/)[0])+'</strong><small>'+esc(r.app+" · "+r.x.loc+" · "+stamp(r.at,true))+'</small></span>'+icon("chevron-right",14)+'</button>').join("")+'</div>':
    '<p class="briefEmpty">'+(m.apps.length?"No linked operations records are available for this location yet.":"Connect an app and authorize a location to see operational context here.")+'</p>')+'</section>';
}
function overviewLocations(m){
  if(!m.locs.length)return "";
  const counts=new Map(m.locs.map(loc=>[loc,0]));
  for(const x of m.attention)counts.set(x.loc,(counts.get(x.loc)||0)+1);
  const ranked=[...counts].sort((a,b)=>b[1]-a[1]);
  const leader=ranked.length>1 && ranked[0][1]>ranked[1][1]?ranked[0]:null;
  const hint=leader?leader[0]+" has "+leader[1]+" of "+m.attention.length+" decisions":countLabel(m.locs.length,"location");
  return '<details class="disclosure briefDisclosure"><summary><span>'+icon("map-pin",16)+'Location breakdown</span><small>'+esc(hint)+'</small>'+icon("chevron-down",15)+'</summary><div class="disclosureBody"><div class="briefTableScroll"><table class="briefTable"><thead><tr><th>Location</th><th>Responses</th><th>Rating</th><th>Needs you now</th><th>Verified fixes</th></tr></thead><tbody>'+
    m.locs.map(loc=>{
      const rows=m.visits.filter(f=>f.loc===loc),mean=rows.length?(rows.reduce((s,f)=>s+f.rating,0)/rows.length).toFixed(1)+"/5":"—";
      return '<tr><th scope="row">'+btn(loc,"brief-location",loc,"","textbtn")+'</th><td>'+rows.length+'</td><td>'+mean+'</td><td>'+m.attention.filter(x=>x.loc===loc).length+'</td><td>'+m.savings.rows.filter(r=>r.x.loc===loc).length+'</td></tr>';
    }).join("")+'</tbody></table></div></div></details>';
}
function overviewCoverage(m){
  const active=m.devices.filter(d=>d.state==="Active"),members=m.b.team.length;
  const sections=m.apps.map(g=>{
    const titles=g.items.length?countLabel(g.items.length,"linked excerpt"):"No linked records yet";
    return '<button class="coverageRow"'+a("brief-app",g.app)+'>'+appMark(g.app)+'<span><strong>'+esc(g.app)+'</strong><small>'+esc(titles)+' · '+countLabel(g.places.length,"authorized location")+'</small></span>'+icon("chevron-right",15)+'</button>';
  }).join("");
  const problems=Object.entries(m.b.cons).filter(([,c])=>["Error","Syncing"].includes(c.status)&&c.sources.some(s=>m.locs.some(l=>s.startsWith(l+" · "))));
  return '<details class="disclosure briefDisclosure"><summary><span>'+icon("layers-3",16)+'Sources and coverage</span><small>'+countLabel(m.apps.length,"app")+' · '+countLabel(active.length,"active device")+'</small>'+icon("chevron-down",15)+'</summary><div class="disclosureBody"><div class="coverageGrid">'+sections+
    problems.map(([name,c])=>'<button class="coverageRow"'+a("integration",name)+'>'+appMark(name)+'<span><strong>'+esc(name)+'</strong><small>'+esc(c.status==='Error'?'Connection error · check access':'Sync in progress')+'</small></span>'+icon("chevron-right",15)+'</button>').join("")+
    '</div><div class="briefMiniLinks">'+btn(countLabel(m.devices.length,"feedback device"),"nav","Devices","nfc","textbtn")+btn(countLabel(members,"workspace member"),"brief-team","","users","textbtn")+btn("Manage connections","nav","Integrations","blocks","textbtn")+'</div></div></details>';
}
function overviewOutcomes(m){
  const {rows,minutes,value,cost}=m.savings;
  const example=rows.map(({x})=>{
    const visit=m.b.feedback.filter(f=>!f.flag&&f.loc===x.loc&&f.at<=m.b.clock&&x.followups.includes(f.id)&&f.issues.includes(x.id)).sort((a,b)=>b.at-a.at)[0];
    return {x,visit};
  }).find(r=>r.visit);
  return '<details class="disclosure briefDisclosure"><summary><span>'+icon("circle-check",16)+'Outcomes and savings</span><small>'+countLabel(rows.length,"verified fix","verified fixes")+'</small>'+icon("chevron-down",15)+'</summary><div class="disclosureBody">'+
    (example?'<p class="outcomeQuote"><b>'+esc(example.x.title)+'</b><q>'+esc(example.visit.body)+'</q>'+btn("Follow-up response · "+example.x.loc,"feedback",example.visit.id,"message-square-text","textbtn")+'</p>':"")+
    '<div class="impactDetails">'+line("Estimated staff time saved",duration(minutes))+line("Value of staff time",value===null?"Hourly rate unset":currency(value))+line("Documented cost savings",currency(cost))+line("Cost comparisons",rows.filter(r=>r.cost).length)+'</div>'+
    btn("View savings by issue","ask-savings",m.period,"arrow-up-right","textbtn")+'</div></details>';
}


function overviewPage(){
  const m=overviewSnapshot(),scope=db.location==="All locations"?(m.locs.length>1?"All "+m.locs.length+" locations":m.locs[0]||"All locations"):db.location;
  const period='<label class="briefPeriod"><span class="sr">Reporting period</span>'+icon("calendar-days",15)+'<select id="briefPeriod">'+Object.entries(overviewPeriods).map(([k,n])=>opt(k,m.period,n)).join("")+'</select></label>';
  return '<div class="businessBrief">'+pageHead("Business overview",m.b.name+" · "+scope,period)+
    overviewFocus(m)+overviewMetrics(m)+'<div class="briefColumns">'+overviewFeedback(m)+overviewOperations(m)+'</div>'+
    overviewOutcomes(m)+overviewLocations(m)+overviewCoverage(m)+'<p class="briefAsOf">'+icon("clock-3",13)+'Workspace data as of '+esc(stamp(m.b.clock))+' Pacific</p></div>';
}
function overviewDialog(type,ref){
  const m=overviewSnapshot();
  if(type==="brief-outcomes"){
    return ["Verified fixes",overviewPeriods[m.period],m.savings.rows.length?m.savings.rows.map(({x,at})=>'<button class="searchresult"'+a("saving-outcome",x.id)+'><span><b>'+esc(x.title)+'</b><small>'+esc(x.loc)+' · '+esc(stamp(at,true))+'</small></span>'+icon("chevron-right",15)+'</button>').join(""):empty("No verified fixes","Verified outcomes in this reporting period appear here.")];
  }
  if(type==="brief-app"){
    const g=m.apps.find(g=>g.app===ref);
    if(g)return [g.app,"Sources and coverage",line("Last successful sync",g.connection.sync?stamp(g.connection.sync):"No sync recorded")+line("Authorized locations",g.places.join(", "))+line("Issue-linked excerpts",g.items.length)+
      (g.items.length?'<div class="briefRecords">'+g.items.map(r=>'<button class="briefRecord"'+a("brief-record",r.key)+'><span><b>'+esc(r.title)+'</b><small>'+esc(r.x.title)+' · '+esc(r.x.loc)+'</small></span>'+icon("chevron-right",15)+'</button>').join("")+'</div>':'<p class="briefEmpty">No issue-linked records have been collected from this connection yet.</p>')+btn("Manage permissions","integration",g.app,"sliders-horizontal","textbtn")];
  }
  const r=m.apps.flatMap(g=>g.items).find(r=>r.key===ref);
  if(!r)return ["Source unavailable","Business overview",empty("Record unavailable","The record or its location permission is no longer available.")];
  return [r.title,r.app,'<div class="briefRecordHead">'+appMark(r.app)+'<b>'+esc(r.app)+'</b></div>'+line("Location",r.x.loc)+line("Source",r.origin)+line("Recorded",stamp(r.at))+(r.fresh?line("Record type",r.fresh):"")+'<blockquote>'+esc(r.body)+'</blockquote>'+btn("Open related issue","issue",r.x.id,"layers-3","btn")];
}
