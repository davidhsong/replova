const HOSTED=JSON.parse(document.getElementById("workspace-data").textContent);
const DAY=86400000;
const groups = {attention:"Needs attention",progress:"In progress",resolved:"Resolved"};
const states = {
  plan:"Awaiting approval",
  discover:"Provider review",
  draft:"Request prepared",
  requested:"Awaiting vendor quotes",
  quotes:"Quotes received",
  booking:"Booking confirmed",
  sent:"Awaiting acknowledgment",
  ack:"Action completed",
  monitor:"Monitoring outcome",
  improved:"Improvement observed",
  verified:"Verified",
  inspect:"Investigating",
  failed:"Delivery failed",
  rejected:"Revision requested",
  blocked:"Access needed"
};
const tones = {attention:"amber",progress:"blue",resolved:"green"};
const actions = {
  plan:"Review plan",
  discover:"Find providers",
  draft:"Review quote request",
  requested:"Check vendor responses",
  quotes:"Compare quotes",
  booking:"Record service completion",
  sent:"Check acknowledgment",
  ack:"Begin monitoring",
  monitor:"Check follow-up feedback",
  improved:"Verify resolution",
  verified:"Reopen issue",
  inspect:"Prepare plan",
  failed:"Retry delivery",
  rejected:"Revise plan",
  blocked:"Review access"
};
const rules = {
  message:"Employee messages",
  task:"Task assignments",
  reminder:"Routine reminders",
  quote:"Vendor quote requests",
  booking:"Paid bookings",
  schedule:"Schedule changes",
  policy:"Policy changes"
};
const connectorDefs = [
  ["Slack","Employee communication","slack","Shift messages","Post instructions","Shift channel"],
  ["Homebase","Scheduling & workforce","homebase","Approved roster snapshot","Read only","Weekly roster"],
  ["Google Drive","Business documents","drive","Selected policies","Read only","Operations folder"],
  ["Gmail","Business email","gmail","Service correspondence","Send quote requests","Service mailbox"],
  ["Google Calendar","Calendars","calendar","Service calendar","Confirm appointment","Service calendar"],
  ["Microsoft Teams","Employee communication","teams","Selected team channels","Post instructions","Operations channel"],
  ["Outlook","Business email","outlook","Selected operational email","Send drafts","Operations mailbox"],
  ["Discord","Employee communication","discord","Selected channels","Post instructions","Shift channel"],
  ["iMessage","Employee communication","imessage","Unavailable","Unavailable","Private messages"]
];
const connectorGroups = [
  ["google","Google",["Google Drive","Gmail","Google Calendar","Google Business Profile","YouTube"]],
  ["pos","Point of sale",["Toast"]],
  ["messaging","Messaging",["Slack","Microsoft Teams","Discord","iMessage"]],
  ["scheduling","Scheduling & workforce",["Homebase"]],
  ["email","Email",["Outlook"]]
];
function stageGroup(s){
  if(s==="verified")return "resolved";
  return ["plan","discover","draft","quotes","failed","blocked","rejected"].includes(s)?"attention":"progress"
}
let db={business:0,businesses:[HOSTED.state],location:HOSTED.location,theme:HOSTED.theme,collapsed:false};
const byId=(list,id)=>list.find(x=>x.id===id);
const B=()=>db.businesses[db.business];
const save=()=>{};
const scoped=(items)=>items.filter(x=>db.location==="All locations"||x.loc===db.location);
const getIssue=id=>B().issues.find(x=>x.id===id);
const reports=x=>B().feedback.filter(f=>!f.flag&&f.issues.includes(x.id)&&!x.followups.includes(f.id));
const stamp=(ms,short=false)=>new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",...(short?{}:{hour:"numeric",minute:"2-digit"}),timeZone:"America/Los_Angeles"}).format(ms);
function hasScope(app,loc){
  const c=B().cons[app];
  return (c?.status==="Connected"||(c?.status==="Syncing"&&c.refreshing))&&c.sources.some(s=>s.startsWith(loc+" · "))
}
function requiresRule(key){
  return B().settings.level==="Review only"||B().settings.rules[key]||key==="booking"||(["schedule","policy"].includes(key)&&B().settings.level!=="Advanced automation")
}
