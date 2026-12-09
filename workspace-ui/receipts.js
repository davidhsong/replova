// Receipts record only local operations that actually ran.
const workspaceQueries={
  "business.overview":period=>overviewSnapshot(period),
  "issues.list":()=>scoped(B().issues),
  "feedback.list":x=>reports(x).filter(f=>f.at<=B().clock),
  "sources.read":x=>{
    return records(x).map((r,index)=>({...r,index:r.key??index})).filter(r=>r.available);
  },
  "activity.latest":x=>x.log.at(-1),
  "plan.read":x=>({draft:x.draft,owner:x.owner,due:x.due}),
  "actions.preview":x=>nextText(x),
  "savings.total":period=>savingsSummary(period)
};
function chatReply(query,contextIssue="",explicitIssue=false){
  const q=query.toLowerCase(),b=B(),scope=db.location;
  const reply={heading:"",body:"",sections:[],ids:[],sources:[],kind:"",draft:"",at:b.clock,trace:{steps:[],evidence:[],scope}};
  const call=(command,input,describe)=>{
    const result=workspaceQueries[command](input);
    reply.trace.steps.push({command,result:describe(result)});
    return result;
  };
  const cite=(action,ref,label)=>reply.trace.evidence.push({action,ref,label});
  const section=(heading,items)=>{if(items.length)reply.sections.push({heading,items})};
  const periodHint=/all time/.test(q)?"all":/30 days|month/.test(q)?"30":/7 days|week/.test(q)?"7":null;
  if(/business overview|summari[sz]e (my |the |this )?business|how is (my|the) business|business brief|business takeaways/.test(q)){
    const period=periodHint||ui.overviewPeriod||"7";
    const m=call("business.overview",period,r=>"Reviewed "+countLabel(r.visits.length,"response")+", "+countLabel(r.issues.length,"issue")+" and "+countLabel(r.apps.length,"authorized app")+" · "+overviewPeriods[period]);
    const top=m.attention[0];
    reply.heading="Business overview";
    reply.body=top?countLabel(m.attention.length,"decision")+(m.attention.length===1?" needs":" need")+" your attention. Start with "+top.title.toLowerCase()+" at "+top.loc+".":"There are no pending owner decisions in this view.";
    if(top)section("First decision",[{label:top.owner,text:nextText(top),details:["Timing: "+top.due]}]);
    const measures=[{label:"Customer feedback",text:countLabel(m.visits.length,"response")+(m.mean===null?"":", averaging "+m.mean.toFixed(1)+" out of 5")+"."}];
    if(m.byTopic.length){
      const [topic,n]=m.byTopic[0];
      measures[0].details=[countLabel(n,"response")+" rated 1–3 stars mentioned "+briefTopicName(topic).toLowerCase()+"."];
    }
    if(m.savings.rows.length||m.visits.length)measures.push({label:"Verified improvements",text:countLabel(m.savings.rows.length,"issue")+" verified, with "+duration(m.savings.minutes)+" of estimated staff time saved."});
    section(overviewPeriods[period],measures);
    cite("brief-period",period,"Business overview");
    if(top)cite("issue",top.id,top.title);
    const source=operatingHighlights(m)[0];if(source)cite("brief-record",source.key,source.app+" · "+source.title);
    return reply;
  }
  if(/saving|saved|staff.time|money|labor cost|labour cost/.test(q)){
    const period=periodHint||"7",s=call("savings.total",period,r=>"Summed "+countLabel(r.rows.length,"verified issue")+" · "+savingsPeriods[period]);
    reply.heading="Time and cost savings";
    reply.body=s.rows.length?duration(s.minutes)+" of estimated staff time saved across "+countLabel(s.rows.length,"verified issue")+".":"No verified issues contributed savings in this period.";
    if(s.rows.length){
      const costs=s.rows.filter(r=>r.cost);
      section(savingsPeriods[period],[
        {label:"Staff-time value",text:s.value===null?"Set an hourly rate in Savings to calculate the value.":currency(s.value)+" at "+currency(s.rate)+" per hour."},
        {label:"Documented costs",text:costs.length?(s.cost<0?currency(-s.cost)+" in additional costs":currency(s.cost)+" in savings")+" across "+countLabel(costs.length,"cost comparison")+".":"No baseline and paid-cost comparisons have been recorded."}
      ]);
    }
    cite("ask-savings",period,"Savings calculation");s.rows.forEach(row=>cite("saving-entry",row.x.id,row.x.title));return reply;
  }
  const xs=call("issues.list",null,r=>"Checked "+countLabel(r.length,"issue")+" · "+scope);
  if(!xs.length){
    reply.heading="No issues recorded";reply.body="There are no issues in this location yet. New customer feedback can start an investigation.";return reply;
  }
  if(/need.*approval|biggest|prioriti|attention|problems right now/.test(q)){
    const waiting=issueByName(xs.filter(x=>stageGroup(x.stage)==="attention"&&!x.pending)),rows=waiting.slice(0,3);
    reply.heading="Decisions needing attention";
    reply.body=rows.length?countLabel(waiting.length,"issue")+(waiting.length===1?" needs":" need")+" an owner decision"+(waiting.length>3?". The three highest-priority items are below.":"."):"No issues currently require your decision.";
    section("In priority order",rows.map(x=>({label:x.title,text:x.loc,details:[nextText(x),"Timing: "+x.due]})));
    rows.forEach(x=>cite("issue",x.id,x.title));reply.ids=rows.map(x=>x.id);return reply;
  }
  const exact=xs.find(x=>q.includes(x.id.toLowerCase())||q.includes(x.title.toLowerCase()));
  const related=/equipment|cooling|repair|provider|vendor/.test(q)?xs.find(x=>x.kind==="vendor"):/clean|restroom/.test(q)?xs.find(x=>x.cat==="Cleanliness"):/wait|lunch|queue|coverage/.test(q)?xs.find(x=>x.cat==="Service speed"):null;
  const context=xs.find(x=>x.id===contextIssue);
  const x=(explicitIssue?context:null)||exact||related||context;
  if(!x){
    reply.heading="Choose an issue";
    reply.body="Which issue should I use? Select one below or enter its title or ID.";
    const rows=issueByName(xs).slice(0,3);
    reply.choose=rows.map(x=>x.id);rows.forEach(x=>cite("issue",x.id,x.title));
    return reply;
  }
  reply.id=x.id;reply.ids=[x.id];
  const metadata={label:"Assigned to",text:x.owner,details:["Timing: "+x.due]};
  if(/revis|draft|checklist|prepare|edit|instruction|action plan/.test(q)){
    const p=call("plan.read",x,r=>"Read the current instruction for "+r.owner);
    if(canReviseIssue(x)){
      reply.heading="Revised plan";reply.kind="draft";
      reply.baseDraft=p.draft;
      const instruction=p.draft.trim();
      const followup=x.revision?.trim()?"Address the requested change: "+x.revision.trim():x.kind==="vendor"?"Please itemize proposed costs and flag any work requiring separate approval.":"Please confirm completion with the next shift lead and flag any remaining issue.";
      reply.draft=instruction.includes(followup)?instruction:[instruction,followup].filter(Boolean).join(" ");
      reply.body="Review the proposed instruction for "+x.title.toLowerCase()+" before applying it.";
      section("Assignment",[metadata]);
    }else{
      reply.heading="Current plan";reply.body=x.title+" is at “"+states[x.stage]+".”";
      section("Next step",[{text:nextText(x)}]);
    }
    cite("evidence-tab",x.id+"|Plan","Current instruction · "+x.id);
  }else if(/contact|approv|send|book|quote|next action|next step/.test(q)){
    const next=call("actions.preview",x,()=>"Checked the next step and issue status");
    reply.heading="Next action";reply.kind="act";reply.body=next;
    section("Issue details",[{label:x.title,text:x.loc+" · "+states[x.stage]},metadata]);
    cite("evidence-tab",x.id+"|Plan","Action plan · "+x.id);
  }else if(/improv|changes|outcome|happened|last week|latest|recently|status/.test(q)){
    const log=call("activity.latest",x,item=>item?"Read the latest event · "+stamp(item.at):"No events recorded");
    reply.heading="Latest update";reply.body=log?log.msg:"There is no recorded activity for "+x.title.toLowerCase()+" yet.";
    const facts=[{label:"Issue",text:x.title+" · "+x.loc}];if(log)facts.push({label:"Recorded",text:stamp(log.at)+" · "+log.who});
    section("Activity",facts);section("Next step",[{text:nextText(x)}]);cite("evidence-tab",x.id+"|Activity","Activity log · "+x.id);
  }else if(/why|investigat|complain|cause|wait|clean|equipment|evidence|feedback|reports/.test(q)){
    const feedback=call("feedback.list",x,rows=>"Read "+countLabel(rows.length,"linked report"));
    const sources=call("sources.read",x,rows=>"Checked "+countLabel(rows.length,"authorized record")+" at "+x.loc);
    const recent=feedback.filter(f=>b.clock-f.at<=7*DAY).length,previous=feedback.filter(f=>b.clock-f.at>7*DAY&&b.clock-f.at<=14*DAY).length;
    reply.heading=x.title;
    reply.body=countLabel(recent,"linked report")+(recent===1?" was":" were")+" recorded in the last 7 days at "+x.loc+", compared with "+previous+" in the previous 7 days.";
    const ordered=feedback.slice().sort((a,b)=>b.at-a.at);
    const findings=[];
    if(ordered.length)findings.push({label:"Customer feedback",record:{action:"feedback",ref:ordered[0].id}});
    if(sources.length)findings.push({label:sources[0].app+" · "+sources[0].title,record:{action:"source",ref:x.id+"|"+sources[0].index}});
    section("Supporting evidence",findings);
    if(feedback.length&&sources.length)section("Working hypothesis",[{text:x.cause,details:["Ask "+x.owner+" to check this against the reports before changing the plan."]}]);
    else section("What’s missing",[{text:feedback.length?"There are no authorized operations records here to corroborate a cause.":"There is too little customer evidence to identify a cause."}]);
    if(ordered.length)cite("feedback",ordered[0].id,"Customer report "+ordered[0].id);
    sources.forEach(r=>cite("source",x.id+"|"+r.index,r.app+" · "+r.title));ordered.slice(1).forEach(f=>cite("feedback",f.id,"Customer report "+f.id));
    reply.sources=sources.map(r=>r.index);
  }else{
    reply.heading="About this issue";reply.body="I can check the evidence, proposed action or latest outcome for "+x.title.toLowerCase()+". Which would you like to see?";
    cite("issue",x.id,x.title);
  }
  return reply;
}
function evidenceExcerpt(ref){
  if(ref.action==="feedback"){
    const f=byId(B().feedback,ref.ref);
    return f&&!f.flag&&scoped([f]).length?f.body:"This report is no longer available.";
  }
  const [id,index]=ref.ref.split("|"),x=scopedIssue(id),r=x&&records(x).find((record,i)=>String(record.key??i)===index);
  return r?.available?r.body:"This source is no longer available.";
}
function formatAnswer(r){
  const title=r.heading||(r.kind==="draft"?"Revised plan":r.kind==="act"?"Next action":"Workspace answer");
  const references=answerReferences(r);
  const groups=(r.sections||[]).map(s=>{
    const supporting=/^(supporting findings|source excerpts)$/i.test(s.heading);
    const items='<ul>'+s.items.map(item=>{
      const text=item.record?evidenceExcerpt(item.record):item.text;
      const details=item.details||[];
      const indices=new Set(Array.isArray(item.sourceIndices)?item.sourceIndices:[]);
      const clean=value=>String(value??"").replace(/\s*\[(\d+)\]/g,(marker,index)=>{
        if(!references.has(Number(index)))return marker;
        indices.add(Number(index));return "";
      });
      const content=clean(text),nested=details.map(clean);
      const sources=[...indices].map(index=>references.get(index)).filter(Boolean);
      return '<li>'+(item.label?'<strong>'+esc(item.label)+'</strong> ':'')+esc(content)+(nested.length?'<ul>'+nested.map(d=>'<li>'+esc(d)+'</li>').join("")+'</ul>':"")+
        (sources.length?'<div class="answerItemCitations">'+sources.map(ref=>ref.href?answerCitation(ref,"inlineCitation"):receiptButton(ref)).join("")+'</div>':"")+'</li>';
    }).join("")+'</ul>';
    return supporting?'<details class="disclosure answerFindings"><summary><span>'+icon("list-checks",15)+esc(s.heading)+
      '</span><small>'+s.items.length+'</small>'+icon("chevron-down",15)+'</summary><div class="disclosureBody">'+items+'</div></details>':
      '<section class="answerSection"><h4>'+esc(s.heading)+'</h4>'+items+'</section>';
  }).join("");
  const body=typeof r.body==="string"?r.body:"";
  let text="",start=0;
  for(const marker of body.matchAll(/\[(\d+)\]/g)){
    const ref=references.get(Number(marker[1]));
    if(!ref)continue;
    text+=esc(body.slice(start,marker.index))+(ref.href?answerCitation(ref,"inlineCitation"):receiptButton(ref));
    start=marker.index+marker[0].length;
  }
  return '<h3>'+esc(title)+'</h3><p class="answerLead">'+text+esc(body.slice(start))+'</p>'+groups;
}
function receiptButton(ref){
  if(ref.action==="feedback"&&(!byId(B().feedback,ref.ref)||byId(B().feedback,ref.ref).flag))return '<span class="cite">Report unavailable</span>';
  return btn(ref.label,ref.action,ref.ref,"","cite");
}
function linkedContextCitations(reply){
  const prefix="/api/dashboard/connections/context?";
  const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  return (Array.isArray(reply.citations)?reply.citations:[]).filter(ref=>{
      if(typeof ref?.label!=="string"||!ref.label.trim()||typeof ref.href!=="string")return false;
      if(ref.href.startsWith("/api/dashboard/evidence?")){
        const params=new URLSearchParams(ref.href.slice("/api/dashboard/evidence?".length));
        return uuid.test(params.get("workspace"))&&params.has("source");
      }
      if(!ref.href.startsWith(prefix))return false;
    const params=new URLSearchParams(ref.href.slice(prefix.length));
    return uuid.test(params.get("workspace"))&&uuid.test(params.get("source"))&&/^[0-9a-f]{64}$/.test(params.get("revision"));
  });
}
function answerCitation(ref,className=""){
  return '<a class="cite '+className+'" href="'+esc(ref.href)+'" target="_blank" rel="noopener noreferrer">'+esc(ref.label)+'</a>';
}
function answerReferences(reply){
  const citations=linkedContextCitations(reply);
  const byIndex=new Map();
  const internal=(Array.isArray(reply.trace?.evidence)?reply.trace.evidence:[])
      .filter(ref=>["feedback","issue","issue-status","integration"].includes(ref?.action)&&typeof ref.ref==="string"&&typeof ref.label==="string")
    .map(({action,ref,label,sourceIndex})=>({action,ref,label,sourceIndex}));
  for(const ref of [...internal,...citations]){
    if(Number.isSafeInteger(ref.sourceIndex)&&ref.sourceIndex>=0)byIndex.set(ref.sourceIndex,ref);
  }
  // Older answers list connector dependencies in prompt order, ahead of any history dependencies.
  const dependencies=Array.isArray(reply.contextDependencies)?reply.contextDependencies:[];
  dependencies.forEach((dep,index)=>{
    if(byIndex.has(index)||dep?.type!=="connector")return;
    const match=citations.find(ref=>{
      if(ref.sourceIndex!==undefined)return false;
      const params=new URLSearchParams(ref.href.split("?")[1]);
      return params.get("workspace")===dep.workspace&&params.get("source")===dep.id&&params.get("revision")===dep.digest;
    });
    if(match)byIndex.set(index,match);
  });
  return byIndex;
}
function renderReceipt(m){
  const r=m.reply,trace=r.trace;
  if(!trace)return '<small class="receiptNote">Earlier answer · activity was not recorded.</small>'+(r.ids||[]).filter(scopedIssue).map(id=>btn(getIssue(id).title,"issue",id,"","cite")).join("");
  const refs=trace.evidence,steps=trace.steps;
  return '<details class="disclosure receipt"><summary><span>'+icon("list-checks",14)+' Activity &amp; evidence</span><small>'+countLabel(steps.length,"check")+'</small>'+icon("chevron-down",13)+'</summary><div class="disclosureBody"><small>'+esc(trace.scope)+' · '+esc(stamp(r.at))+'</small><ol>'+
    steps.map(s=>'<li><b>'+esc(s.result)+'</b><code>'+esc(s.command)+'</code></li>').join("")+'</ol>'+
    (refs.length?'<div class="receiptCites">'+refs.map(receiptButton).join("")+'</div>':
      linkedContextCitations(r).length?"":'<small>No supporting records found.</small>')+'</div></details>';
}
