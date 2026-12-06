const savingsPeriods={"7":"Last 7 days","30":"Last 30 days","all":"All time"};
const currency=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:Number.isInteger(n)?0:2}).format(n);
const duration=n=>n<60?n+"m":Math.floor(n/60)+"h"+(n%60?" "+n%60+"m":"");
function savingsSummary(period=ui.savingsPeriod||"7"){
  const b=B(),cutoff=period==="all"?-Infinity:b.clock-Number(period)*DAY;
  const rows=scoped(b.issues).filter(x=>x.stage==="verified").map(x=>{
    const at=x.trail?.filter(t=>t.stage==="verified").at(-1)?.at||x.updated;
    return {x,at,minutes:x.minutes||0,cost:b.costRecords?.[x.id]};
  }).filter(r=>r.at>=cutoff&&r.at<=b.clock).sort((a,b)=>b.at-a.at);
  const rate=b.settings.hourlyRate??null;
  const minutes=rows.reduce((n,r)=>n+r.minutes,0);
  const cost=rows.reduce((n,r)=>n+(r.cost?r.cost.before-r.cost.paid:0),0);
  const locations={};
  rows.forEach(r=>{locations[r.x.loc]=(locations[r.x.loc]||0)+r.minutes});
  return {rows,rate,minutes,value:rate===null?null:Math.round(minutes*rate/60*100)/100,cost,locations};
}
function savingsPage(){
  const s=savingsSummary(), period=ui.savingsPeriod||"7";
  const groups=Object.entries(s.locations).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]);
  const bars=groups.length>1?'<details class="disclosure savingsChart"><summary><span>Which location saved the most time?</span>'+icon("chevron-down",16)+'</summary><div class="disclosureBody">'+
    groups.map(([loc,min])=>'<div class="barLine"><span>'+esc(loc)+'</span><div class="barTrack"><i style="width:'+min/groups[0][1]*100+'%"></i></div><strong>'+duration(min)+'</strong></div>').join("")+'</div></details>':"";
  const metrics=[
    ["Estimated time saved",duration(s.minutes),s.rows.length+" verified "+(s.rows.length===1?"issue":"issues")],
    ["Value of staff time",s.value===null?"—":currency(s.value),s.rate===null?"Set an hourly rate":currency(s.rate)+"/hour · "+(B().settings.hourlyRate==null?"sample rate":"your rate")],
    ["Documented cost savings",currency(s.cost),s.rows.filter(r=>r.cost).length+" cost comparisons"]
  ];
  return '<section class="savingsPage">'+pageHead("Savings","See which resolved issues saved time or reduced a cost.",btn("Hourly rate","modal","hourly-rate","sliders-horizontal"))+
    '<div class="impactTools"><span>'+icon("map-pin",15)+esc(db.location)+'</span>'+tabs(Object.entries(savingsPeriods).map(([id,l])=>[id,l]),"savings-period",period)+'</div>'+
    '<div class="impactMetrics">'+metrics.map(([title,num,desc])=>'<div><span>'+title+'</span><strong>'+num+'</strong><small>'+desc+'</small></div>').join("")+'</div>'+
    bars+'<div class="section-title"><h2>Savings by issue</h2></div>'+
    (s.rows.length?'<div class="savingsLedger"><div class="ledgerHead"><span>Verified issue</span><span>Time saved</span><span>Cost savings</span></div>'+
    s.rows.map(({x,at,minutes,cost})=>'<button class="ledgerRow"'+a("saving-entry",x.id)+'><span><b>'+esc(x.title)+'</b><small>'+esc(x.loc)+' · '+stamp(at,true)+'</small></span><span>'+duration(minutes)+'</span><span>'+(cost?currency(cost.before-cost.paid):'Add costs')+icon("chevron-right",14)+'</span></button>').join("")+'</div>':
    empty("No verified issues in this period","Savings appear after an issue reaches a verified outcome.","clock"))+
    '<details class="disclosure"><summary>How savings are calculated'+icon("chevron-down",16)+'</summary><div class="disclosureBody"><p>Time saved is an estimate of manual work avoided for each verified issue. The workspace starts with task-time estimates. Open an issue to enter its manual time and the staff time it took with Replova. Multiply these minutes by the hourly rate to estimate the value of staff time.</p><p>Documented cost savings compare a baseline cost with the actual amount paid for the same work. Each comparison includes an owner-provided reference. Negative amounts indicate extra spend. The period follows the verification date.</p></div></details></section>';
}
function savingsDialog(type,id){
  if(type==="hourly-rate"){
    const rate=savingsSummary().rate;
    return ["Staff hourly rate","Savings",form("hourly-rate",field("Fully loaded hourly rate (USD)",inp("rate",rate??"",'required min="0" max="10000" step="0.01"',"number"),"Used to estimate the value of staff time across this business."),"Save rate")];
  }
  const x=getIssue(id),cost=B().costRecords?.[id];
  if(!x||x.stage!=="verified"||!scoped([x]).length)return ["Issue unavailable","Savings",empty("Issue unavailable","Choose a verified issue at this location.")];
  const estimate='<details class="disclosure"><summary>Adjust time estimate'+icon("chevron-down",15)+'</summary><div class="disclosureBody">'+
    form("time-estimate",field("Manual time without Replova (minutes)",inp("manual",x.timeEstimate?.manual??"",'required min="0" max="100000" step="1"',"number"))+
    field("Staff time with Replova (minutes)",inp("assisted",x.timeEstimate?.assisted??"",'required min="0" max="100000" step="1"',"number"))+
    field("Basis for this estimate",inp("basis",x.timeEstimate?.basis||"",'required maxlength="180" placeholder="e.g. Observed shift handoff"')),"Save time estimate",id)+'</div></details>';
  return [x.title,"Savings detail",line("Estimated manual work avoided",duration(x.minutes||0))+line("Location",x.loc)+line("Estimate source",x.timeEstimate?.basis||"Workspace task estimate")+estimate+
    btn("View verified outcome","saving-outcome",id,"arrow-up-right","textbtn")+
    '<h3>Cost comparison</h3>'+form("cost-comparison",field("Baseline cost (USD)",inp("before",cost?.before??"",'required min="0" max="99999999" step="0.01"',"number"))+
    field("Actual amount paid (USD)",inp("paid",cost?.paid??"",'required min="0" max="99999999" step="0.01"',"number"))+
    field("Supporting reference",inp("proof",cost?.proof||"",'required maxlength="240" placeholder="e.g. Original estimate 104 and paid invoice 217"'))+
    (cost?line("Recorded by",cost.owner+" · "+stamp(cost.at)):""),"Save comparison",id)];
}
