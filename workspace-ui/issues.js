const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const issueByName = rows => rows.slice().sort((a, b) =>
  rank[a.sev] - rank[b.sev] || reports(b).length - reports(a).length || b.updated - a.updated
);

const inboxLabels = { attention: "Needs you", progress: "In progress", resolved: "Resolved" };
const inboxIcons = { attention: "inbox", progress: "loader-circle", resolved: "circle-check" };

function inboxRows() {
  const query = ui.q.trim().toLowerCase();
  const rows = scoped(B().issues).filter(issue =>
    stageGroup(issue.stage) === ui.group &&
    (ui.sev === "All priorities" || issue.sev === ui.sev) &&
    [issue.title, issue.id, issue.loc, issue.cat, issue.owner, states[issue.stage]]
      .join(" ").toLowerCase().includes(query)
  );
  if (ui.sort === "Most recent") return rows.sort((a, b) => b.updated - a.updated);
  if (ui.sort === "Most reports") return rows.sort((a, b) => reports(b).length - reports(a).length);
  return issueByName(rows);
}

function issueReason(x) {
  if (x.pending) return "Waiting for confirmation";
  const reasons = {
    plan: "Approve staff message", discover: "Review repair options",
    draft: "Approve quote request", requested: "Waiting for quotes", quotes: "Choose a service provider",
    booking: "Service visit booked", sent: "Waiting for shift lead", ack: "Ready for follow-up",
    monitor: "Checking later visits", improved: "Verify improvement", verified: "Resolution verified",
    inspect: "Investigating reports", failed: "Retry failed delivery", blocked: "Restore access",
    rejected: "Revise instruction"
  };
  return reasons[x.stage] || states[x.stage];
}

function priorityMark(x) {
  return '<span class="priority '+esc(x.sev.toLowerCase())+'"><em aria-hidden="true"><i></i><i></i><i></i></em>'+esc(x.sev)+' priority</span>';
}

function queueRecord(x, selected) {
  return '<button type="button" class="caseRow'+(selected?' selected':'')+'" aria-pressed="'+selected+'"'+a("select-case",x.id)+'>'+
    '<span class="caseTop"><small>'+esc(x.loc)+'</small>'+icon("chevron-right",14)+'</span>'+
    '<strong>'+esc(x.title)+'</strong><span class="caseReason">'+esc(issueReason(x))+'</span></button>';
}

function issuesPage() {
  const xs = scoped(B().issues);
  const counts = Object.fromEntries(Object.keys(inboxLabels).map(k =>
    [k, xs.filter(x => stageGroup(x.stage) === k).length]));
  const date = new Intl.DateTimeFormat("en-US", {weekday:"long", month:"long", day:"numeric", timeZone:"America/Los_Angeles"}).format(B().clock);
  const sub = counts.attention ? counts.attention+(counts.attention===1?" issue needs":" issues need")+" your decision." : "You have no decisions waiting.";
  const searchVisible=!!(ui.searchOpen||ui.q);
  const switches = Object.entries(inboxLabels).map(([id,label]) =>
    '<button class="inboxTab'+(ui.group===id?' current':'')+'" aria-pressed="'+(ui.group===id)+'"'+a("group",id)+'>'+icon(inboxIcons[id],15)+'<span>'+label+'</span><small>'+counts[id]+'</small></button>').join("");
  return '<div class="inboxPage">'+pageHead("Issue inbox", sub, '<time class="today">'+esc(date)+'</time>')+
    '<div class="inboxToolbar"><div class="inboxTabs" aria-label="Issue status">'+switches+'</div>'+
    '<div class="rowtools">'+'<button class="iconbtn" aria-label="Search this queue" title="Search this queue" aria-controls="queueFind" aria-expanded="'+searchVisible+'"'+a("queue-search")+'>'+icon("search",18)+'</button>'+
    btn(ui.sev==="All priorities"?"Filter":ui.sev,"modal","filters","list-filter")+'</div></div>'+
    '<div id="queueFind" class="queueFind'+(searchVisible?' is-open':'')+'" '+(searchVisible?'':'inert')+'><div><label class="inline-search">'+icon("search",16)+'<input id="queueSearch" aria-label="Search this queue" placeholder="Search this queue" value="'+esc(ui.q)+'"></label></div></div>'+
    '<section id="queueRows" aria-label="Issue queue and decision">'+queueRows()+'</section></div>';
}

function queueRows() {
  const rows = inboxRows();
  const pinned = ui.pinnedCase && getIssue(ui.pinnedCase);
  const current = rows.find(x => x.id===ui.selectedCase) ||
    (pinned && scoped([pinned]).length ? pinned : rows[0]);
  ui.selectedCase = current?.id || "";
  const orderLabel = ui.sort === "Priority" ? "By priority" : ui.sort;
  const list = rows.length ? rows.map(x=>queueRecord(x,x.id===ui.selectedCase)).join("") :
    '<div class="queueEmpty"><strong>'+(ui.q||ui.sev!=="All priorities"?'No matching issues':ui.group==="attention"?'You’re all caught up':'No issues here')+'</strong><p>'+
    (ui.q||ui.sev!=="All priorities"?'Try another search or filter.':ui.group==="attention"?'Choose In progress to see what Replova is handling.':'Other stages are available above.')+'</p></div>';
  const impact = savingsSummary("7");
  return '<div class="inboxSplit'+(ui.reading?' reading':'')+'"><div class="caseList"><div class="listHeading"><b>'+esc(ui.group==='attention'?'Decision queue':ui.group==='progress'?'Active issues':'Closed issues')+'</b><span>'+esc(orderLabel)+'</span></div>'+
    '<div class="caseItems">'+list+'</div><button class="weekFoot"'+a("nav","Savings")+'>'+icon("circle-check",14)+'<span>'+impact.rows.length+' resolved this week · '+duration(impact.minutes)+' saved</span>'+icon("arrow-up-right",13)+'</button></div>'+
    '<div class="caseReader" aria-label="Selected issue">'+(current?decisionPage(current):'<div class="blankReader">'+icon("inbox",25)+'<p>No issue selected</p></div>')+'</div></div>';
}

function evidenceLink(iconName, title, source, action, ref) {
  return '<button class="evidenceLink"'+a(action,ref)+'>'+icon(iconName,16)+'<b>'+esc(title)+'</b><small>'+esc(source)+'</small>'+icon("chevron-right",14)+'</button>';
}

function decisionPage(x) {
  const count = reports(x).length;
  const reportsLabel = count+' customer '+(count===1?'report':'reports');
  const stage = stageGroup(x.stage);
  const pastQueue = stage!==ui.group;
  const cta = (label,act="perform") => x.pending ?
    '<button class="btn primary is-working" disabled>Waiting for confirmation…</button>' : btn(label,act,x.id,"","btn primary");
  let action = "", title = "", content = "";
  if (x.stage==="plan" || x.stage==="failed" && x.kind==="staff") {
    title = x.stage==="failed" ? "Message delivery failed" : "Proposed instruction";
    const channel = x.loc;
    content = '<div class="recipient">'+icon("message-square",14)+'<span>'+esc(channel)+' · '+esc(x.owner)+'</span></div><p class="messageText">'+esc(x.draft)+'</p>';
    action = cta(x.stage==="failed"?"Retry delivery":x.prepared?"Review prepared action":needsPlanApproval(x)?"Approve instruction":"Send message")+
      (x.stage==="plan" && !x.pending?btn(x.prepared?"Edit prepared action":"Edit message","edit-plan",x.id,"","quietbtn"):"");
  } else if (["draft","quotes","improved","verified"].includes(x.stage)) {
    title = {draft:"Quote request ready",quotes:"Vendor quotes are ready",improved:"Review the outcome",verified:"Resolution verified"}[x.stage];
    content = '<p>'+esc(x.stage==="verified"?x.log.at(-1)?.msg||x.summary:nextText(x))+'</p>';
    action = btn(({draft:"Review quote request",quotes:"Compare quotes",improved:"Review follow-up feedback",verified:"View outcome"})[x.stage],"to-action",x.id,"","btn primary");
  } else {
    title = x.delivery&&x.delivery.status!=="confirmed"?"Delivery needs confirmation":({discover:"Find a repair provider",requested:"Quote requests delivered",sent:"Message delivered",inspect:"Investigate this issue",booking:"Service visit booked",ack:"Corrective action completed",monitor:"Monitor the outcome",blocked:"Connection needs attention",rejected:"Instruction needs revision"})[x.stage]||states[x.stage];
    content = '<p>'+esc(x.stage==="discover"?"Replova can check the approved provider and prepare requests for comparable estimates.":(x.error||x.revision||nextText(x)))+'</p>';
    action = cta(actionLabel(x));
  }
  if (pastQueue && !x.pending) {
    const hasNext = inboxRows().length > 0;
    action = hasNext ? btn("Review next issue","next-case","","","btn primary") : "";
    action += btn("View progress","to-action",x.id,"",hasNext?"quietbtn":"btn primary");
  }
  const summary = x.summary;
  const relevant = records(x).map((record,index)=>({record,index})).filter(({record})=>x.kind==="staff"?["Homebase","Slack"].includes(record.app):["Gmail","Google Drive"].includes(record.app));
  const evidenceRows = relevant.map(({record,index})=>evidenceLink("file-text",record.title,record.app+(record.available?"":" · Access needed"),"source",x.id+"|"+index)).join("");
  return '<div class="readerTop">'+btn("Back to issues","case-back","","chevron-left","textbtn mobileBack")+
    '<span class="recordId">'+esc(x.id)+'</span>'+btn("Full issue","issue",x.id,"maximize-2","textbtn")+'</div>'+
    '<h2 id="decisionTitle" tabindex="-1">'+esc(x.title)+'</h2>'+
    '<div class="readerMeta">'+meta("map-pin",x.loc)+priorityMark(x)+(stage==="attention"?meta("clock-3",x.due):meta("circle-check",states[x.stage]))+'</div>'+
    '<p class="readerSummary">'+esc(summary)+'</p>'+
    '<section class="decisionBlock"><h3>'+esc(title)+'</h3>'+content+
    '<div class="decisionActions">'+action+'</div></section>'+
    (pastQueue?'<div class="movedCase" role="status">'+icon("check",15)+'<span>Moved to '+esc(inboxLabels[stage])+'.</span>'+'</div>':"")+
    '<section class="caseEvidence"><h3>Supporting evidence</h3>'+evidenceLink("message-square-text",reportsLabel,"Anonymous feedback","case-evidence",x.id)+evidenceRows+'</section>'+
    '<details class="caseHistory"><summary>'+icon("calendar-clock",15)+'Activity history'+icon("chevron-down",14)+'</summary>'+activity(x)+'</details>';
}


function records(x){return x.sources||[]}
function sourceButtons(x,limit=8){
  return '<div class="sourceList">'+records(x).slice(0,limit).map((s,i)=>'<button class="sourceRow"'+a("source",x.id+"|"+i)+'>'+appMark(s.app)+'<span><b>'+esc(s.title)+'</b><small>'+esc(s.app)+' · '+esc(s.available?s.fresh:"Access unavailable")+'</small></span>'+icon("chevron-right",16)+'</button>').join("")+'</div>'
}
function issuePage(x){
  const g=stageGroup(x.stage);
  return '<div class="backline">'+btn("Issue queue","nav","Issues","chevron-left","textbtn")+'</div><div class="issueheading">'+statTile(x)+'<span class="mono">'+esc(x.id)+'</span>'+pill(groups[g],tones[g])+'</div>'+pageHead(x.title,x.summary)+
  '<div class="detailmeta">'+meta("map-pin",x.loc)+meta("flag",x.sev+" priority")+meta("message-square-text",reports(x).length+" reports")+meta("user-round",x.owner)+'</div>'+tabs(["Overview","Evidence","Plan","Activity","Outcome"].map(t=>[t,t,t==="Evidence"?reports(x).length+records(x).length:undefined]),"issue-tab",ui.tab)+
  '<div class="detailLayout"><div class="detailContent">'+({Overview:()=>overview(x),Evidence:()=>evidence(x),Plan:()=>plan(x),Activity:()=>activity(x),Outcome:()=>outcome(x)}[ui.tab])()+
  '</div><aside class="detailaside"><div class="eyebrow">Issue details</div>'+line("Current step",states[x.stage])+line("Owner",x.owner)+line("Location",x.loc)+line("Timing",x.stage==="verified"?"Verified":x.due)+line("Opened",stamp(x.created,true))+line("Last activity",stamp(x.updated,true))+
  '<button class="assistantLink"'+a("ask-issue",x.id)+'>'+appLogo(16)+
  ' Ask about this issue</button></aside></div>'
}
function overview(x){
  const context=hasScope("Microsoft Teams",x.loc)?'<div class="contextNote">'+icon("messages-square",16)+'<span>The location lead confirmed availability in Teams.</span>'+btn("Inspect note","source",x.id+"|4","","textbtn")+'</div>':"";
  return '<div class="nextstep"><div class="eyebrow">'+icon("route",14)+' Next step</div><h2>'+esc(states[x.stage])+'</h2><p>'+esc(nextText(x))+'</p>'+btn(actions[x.stage],!x.legacy&&["inspect","rejected"].includes(x.stage)?"perform":"to-action",x.id,"","btn primary")+'</div>'+context+
  '<section class="section"><h2>Investigation</h2><h3>What we know</h3><p>'+esc(x.summary)+' '+reports(x).length+
  ' original customer reports are linked.</p><h3>Possible contributing factor</h3><p>'+esc(x.cause)+
  '</p><small class="muted">Working hypothesis · Confirm with the location lead.</small></section><section class="section"><div class="section-title"><h2>Supporting records</h2>'+btn("View evidence","issue-tab","Evidence","","textbtn")+'</div>'+sourceButtons(x,2)+'</section>'
}
function nextText(x){
  return ({
    plan:"Review the instruction and approve the internal task.",
    discover:"Find qualified providers and review the proposed quote request.",
    draft:"Check the outgoing request before seeking estimates.",
    requested:"Quote requests were delivered. Check the service mailbox for replies.",
    quotes:"Compare the received estimates and authorize a paid appointment.",
    booking:"The provider confirmed the appointment. A completed service record is needed.",
    sent:x.prepared?.kind==="slack"?"Confirm the follow-up after the Slack message is delivered.":"The assigned task is ready for completion.",
    ack:"The corrective action is complete. Monitor the next customer visits.",
    monitor:"Compare new feedback with the reports that opened this issue.",
    improved:"Review the follow-up evidence and decide whether to close the issue.",
    verified:"The owner verified improvement. Reopen if the problem returns.",
    failed:"The shift message was not delivered. Check access and retry the same action.",
    inspect:"Review available evidence and prepare a location-specific instruction.",
    rejected:"The previous plan was returned. Revise the instruction before continuing.",
    blocked:"Restore the required connection and authorized source before retrying."
  })[x.stage]
}
function evidence(x){
  return '<section class="section"><h2>Connected records</h2><p>Inspect the excerpts used in this investigation.</p>'+sourceButtons(x)+
  '</section><section class="section"><h2>Customer reports</h2>'+reports(x).map(f=>feedbackCompact(f)).join("")+'</section>'
}
function activity(x){
  return '<section class="section"><h2>Activity history</h2><div class="timeline">'+x.log.slice().reverse().map(l=>'<article><i></i><small>'+esc(stamp(l.at))+' · '+esc(l.who)+'</small><p>'+esc(l.msg)+'</p></article>').join("")+'</div></section>'
}
function outcome(x){
  const after=B().feedback.filter(f=>x.followups.includes(f.id)&&!f.flag),before=reports(x);
  return '<section class="section"><div class="eyebrow">Outcome verification</div><h2>'+esc(states[x.stage])+'</h2><p>'+esc(nextText(x))+'</p>'+((after.length||x.stage==="verified")?'<div class="comparison">'+line("Original problem reports",before.length)+line("Follow-up submissions",after.length)+line("Repeat complaints in follow-up",after.filter(f=>f.rating<=3).length)+'</div>':info("A separate follow-up is required","Confirm the corrective action, then collect feedback from subsequent visits."))+after.map(feedbackCompact).join("")+(["ack","monitor","improved","verified"].includes(x.stage)?btn(actions[x.stage],"perform",x.id,"","btn primary"):btn("View action plan","issue-tab","Plan","","btn"))+'</section>'
}
function plan(x){
  let key=planRule(x),vendor=["vendor","pest"].includes(x.kind),out=["ack","monitor","improved","verified"].includes(x.stage);
  const slack=x.prepared?.kind==="slack";
  const delivery=x.delivery;
  const deliveryStatus=delivery&&delivery.status!=="confirmed"&&delivery.provider!=="calendar"?
    info(delivery.status==="failed"?"Slack declined the post":"Slack delivery is unconfirmed",
      delivery.status==="failed"?"Review channel access and retry the approved message.":"Check delivery status to look for the original post."):"";
  return deliveryStatus+(x.pending?info('Awaiting confirmation',x.pending.app+' is processing the authorized action.'):x.stage==='rejected'&&x.revision?info('Requested change',x.revision):'')+
  '<section class="section"><div class="eyebrow">'+icon("route",14)+' Resolution plan</div><h2>'+esc(vendor?"Coordinate a service visit":"Coordinate the shift team")+'</h2><p>'+esc(nextText(x))+'</p>'+
  (x.stage==="failed"||x.stage==="blocked"?info("Action needs recovery",x.error||"The previous delivery did not receive a confirmation. Retry after checking the connection."):"")+
  (vendor&&["discover","draft","requested","quotes","booking"].includes(x.stage)?vendorPlan(x):'<div class="draft"><div class="drafthead">'+icon(vendor?"mail":"message-square",17)+'<b>'+esc(vendor?"Service instruction":slack?"Slack message":"Employee instruction")+'</b>'+(!out&&!["sent","booking"].includes(x.stage)?btn("Edit","edit-plan",x.id,"pencil","textbtn"):"")+'</div><p>'+esc(x.draft)+'</p><small>'+esc(x.owner)+' · '+esc(vendor?"Service mailbox":slack?x.prepared.channel:"Workspace task")+'</small></div>')+
  '<div class="planDetails">'+line("Purpose",x.summary)+line("Timing",x.due)+line("Authorization",vendor?"Owner approval for paid service":needsPlanApproval(x)?"Owner review before sending":"Preauthorized "+rules[key].toLowerCase())+line("Cost",vendor?(x.stage==="quotes"?"$"+x.price:x.price?"$"+x.price:"Estimate required"):"No additional spend")+line("Completion",vendor?"Provider confirms service completion":"Owner confirms task completion")+
  (x.prepared?line("Suggested role",x.prepared.role)+line("Completion check",x.prepared.followUp):"")+
  (x.delivery?.provider_reference&&x.delivery.status==="confirmed"?line("Slack delivery receipt",x.delivery.provider_reference):"")+
  (x.delivery?.provider_link?'<a class="btn" target="_blank" rel="noopener noreferrer" href="'+esc(x.delivery.provider_link)+'">Open confirmed calendar event</a>':"")+
  '</div><div class="actionbar">'+btn(actionLabel(x),"perform",x.id,"","btn primary")+(["plan","draft","quotes"].includes(x.stage)?btn("Request revision","reject",x.id):"")+'</div></section>'
}
function actionLabel(x){
  if(x.delivery&&x.delivery.status!=="confirmed")return x.delivery.status==="failed"?"Retry delivery":"Check delivery status";
  if(x.pending)return 'Awaiting confirmation…';
  if(x.stage==="plan")return x.prepared?"Review prepared action":needsPlanApproval(x)?"Approve instruction":"Send preauthorized instruction";
  if(x.stage==="draft")return requiresRule("quote")?"Approve quote requests":"Send quote requests";
  if(x.stage==="quotes")return "Review booking approval";
  return ({sent:"Mark task complete",ack:"Verify resolution",verified:"View outcome"})[x.stage]||actions[x.stage]
}
function vendorPlan(x){return info(states[x.stage],x.summary)}
