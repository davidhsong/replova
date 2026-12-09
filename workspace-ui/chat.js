// Older workspaces stored one flat conversation per location.
const legacyThread="original";
const composerDrafts=new WeakMap();
const chatId=()=>crypto.randomUUID();
const scopedMessages=()=>B().chat.filter(m=>m.location===db.location);
let saveChatView=Promise.resolve();
const messageThread=m=>m.thread||legacyThread;
// A full page load starts a blank conversation. History still reads saved turns.
const pageChatViews=new Map();
const chatScope=()=>JSON.stringify([db.business,db.location]);
function activeChat(){
  const scope=chatScope();
  let view=pageChatViews.get(scope);
  if(!view){
    view={location:db.location,thread:chatId(),issue:""};
    pageChatViews.set(scope,view);
  }
  return view;
}
function selectChat(thread,issue=""){
  pageChatViews.set(chatScope(),{location:db.location,thread,issue});
  if(HOSTED.preview)return;
  const location={locationId:locationId(db.location)};
  saveChatView=saveChatView.then(()=>requestWorkspace("chat-view",{thread,issue},location))
    .catch(()=>toast("Unable to save the selected conversation."));
}
function threadMessages(){
  const id=activeChat().thread;
  return scopedMessages().filter(m=>messageThread(m)===id);
}
function scopedIssue(id){
  const x=getIssue(id);
  return x&&(db.location==="All locations"||x.loc===db.location)?x:null;
}
function chatIssue(){
  const view=activeChat(),rows=threadMessages();
  for(let i=rows.length-1;i>=0;i--){
    const x=scopedIssue(rows[i].reply?.id||rows[i].contextIssue);
    if(x)return x;
  }
  return scopedIssue(view.issue);
}
function draftKey(){return JSON.stringify([db.location,activeChat().thread])}
function draftText(){return composerDrafts.get(B())?.get(draftKey())||""}
function rememberDraft(value){
  if(!composerDrafts.has(B()))composerDrafts.set(B(),new Map());
  const memory=composerDrafts.get(B()),key=draftKey();
  if(value)memory.set(key,value);else memory.delete(key);
}
function updateComposer(input){
  if(!input)return;
  input.form.querySelector(".send").disabled=!input.value.trim();
  input.style.height="auto";
  input.style.height=Math.min(140,Math.max(38,input.scrollHeight))+"px";
}
function newChat(issue=""){
  const current=activeChat();
  if(threadMessages().length||current.issue!==issue||draftText()||pendingQuestions.has(draftKey()))selectChat(chatId("t"),issue);
  else selectChat(current.thread,issue);
  ui.chat=true;sync();$("#chatText")?.focus({preventScroll:true});
}
function openIssueChat(id){
  if(!scopedIssue(id))return;
  if(chatIssue()?.id!==id)return newChat(id);
  ui.chat=true;render();$("#chatText")?.focus({preventScroll:true});
}
function showChatMessage(id){
  const m=scopedMessages().find(msg=>msg.id===id);
  if(!m)return;
  if(ui.modal)closeDialog(true);
  selectChat(messageThread(m),m.contextIssue||"");ui.chat=true;sync();
  const el=document.querySelector('[data-chat-id="'+CSS.escape(id)+'"]');
  if(el){el.scrollIntoView({block:"start"});el.focus({preventScroll:true})}
}
const historyPageSize=12;
let historyPage=0, deletingChat=false;

function chatHistoryEntries(){
  const groups=new Map();
  for(const msg of scopedMessages()){
    const id=messageThread(msg);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(msg);
  }
  return [...groups].map(([id,messages])=>{
    const last=messages.at(-1);
    return {id,last,at:last.at??last.sentAt??0,title:chatTopicTitle(messages)};
  }).sort((a,b)=>b.at-a.at);
}
function chatHistoryDialog(){
  const entries=chatHistoryEntries();
  const pages=Math.max(1,Math.ceil(entries.length/historyPageSize));
  historyPage=Math.min(historyPage,pages-1);
  const start=historyPage*historyPageSize;
  const current=activeChat().thread;
  const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const week=new Date(today);week.setDate(week.getDate()-7);
  const groups=new Map();
  for(const {id,last,title,at} of entries.slice(start,start+historyPageSize)){
    const period=at>=+today?"Today":at>=+week?"Previous 7 days":"Older";
    if(!groups.has(period))groups.set(period,[]);
    groups.get(period).push('<div class="chatHistoryRow"><button class="threadRow"'+a("show-chat",last.id)+(id===current?' aria-current="true"':'')+
      '><span title="'+esc(title)+'">'+esc(title)+'</span>'+icon("chevron-right",15)+'</button>'+
      (HOSTED.preview?"":'<button class="iconbtn deleteChat" aria-label="'+esc("Delete chat: "+title)+'" title="Delete chat"'+a("delete-chat-review",id)+'>'+icon("trash-2",16)+'</button>')+'</div>');
  }
  const rows=[...groups].map(([heading,items])=>'<section class="chatHistoryGroup"><h3>'+esc(heading)+'</h3>'+items.join("")+'</section>').join("");
  const pager=pages>1?'<nav class="chatHistoryPager" aria-label="Chat history pages">'+
    (historyPage?btn("Newer","chat-history-page","-1","","btn"):"")+'<small>'+(start+1)+'?'+Math.min(start+historyPageSize,entries.length)+' of '+entries.length+'</small>'+
    (historyPage+1<pages?btn("Older","chat-history-page","1","","btn"):"")+'</nav>':"";
  return ["Chat history",B().name+" ? "+db.location,rows?rows+pager:'<p class="quietCopy">Your saved conversations will appear here.</p>',false];
}
function deleteChatDialog(thread){
  const entry=chatHistoryEntries().find(row=>row.id===thread);
  return ["Delete this chat?",entry?.title||"",entry?
    '<p>This removes the entire conversation from your chat history and future suggestions.</p><div class="actionbar">'+
    btn("Cancel","close","","","btn")+btn("Delete chat","delete-chat-confirm",thread,"trash-2","btn danger")+'</div>':
    '<p>This chat is already unavailable.</p>',false];
}
async function deleteSavedChat(thread){
  if(deletingChat||!chatHistoryEntries().some(row=>row.id===thread))return;
  const business=B(),location=db.location;
  if(pendingQuestions.has(JSON.stringify([location,thread])))return toast("Wait for this answer to finish before deleting the chat.");
  deletingChat=true;
  const confirm=$('#dialog [data-act="delete-chat-confirm"]');
  if(confirm)confirm.disabled=true;
  try{
    await requestWorkspace("delete-chat",{thread},{locationId:locationId(location)});
    business.chat=business.chat.filter(msg=>msg.location!==location||messageThread(msg)!==thread);
    composerDrafts.get(business)?.delete(JSON.stringify([location,thread]));
    if(B()===business&&db.location===location){
      if(activeChat().thread===thread)selectChat(chatId());
      if(ui.modal?.type==="delete-chat-review")closeDialog();
    }
    render();toast("Chat deleted.");
  }catch(error){toast(error.message||"Unable to delete this chat. Try again.")}
  finally{deletingChat=false;if(confirm?.isConnected)confirm.disabled=false}
}
function canReviseIssue(x){return !!x&&!x.legacy&&!x.pending&&["inspect","plan","rejected","draft"].includes(x.stage)}
function answerActions(m){
  const r=m.reply,x=scopedIssue(r.id);
  if(r.choose?.length){
    return '<div class="answerOptions">'+r.choose.filter(id=>scopedIssue(id)).map(id=>btn(getIssue(id).title,"ask-choice",m.id+"|"+id,"","answerAction")).join("")+'</div>';
  }
  if(!x)return "";
  if(r.kind==="draft")return '<section class="instructionCard"><h4>Proposed instruction</h4><p>'+esc(r.draft)+'</p>'+(canReviseIssue(x)?btn("Review revised instruction","chat-draft",m.id,"pencil","answerAction"):btn("Open current plan","evidence-tab",x.id+"|Plan","arrow-up-right","answerAction"))+'</section>';
  const review=r.kind==="act"?btn("Review next action","assistant-action",x.id,"arrow-up-right","answerAction"):"";
  const revise=canReviseIssue(x)?btn("Revise plan","revise-from-answer",m.id,"pencil","answerAction"):"";
  return review||revise?'<div class="answerActions">'+review+revise+'</div>':"";
}
function turnMarkup(m){
  return '<div class="question" tabindex="-1" data-chat-id="'+esc(m.id)+'">'+esc(m.q)+'</div><article class="reply" data-response="'+esc(m.id)+'"><strong class="answerBy">'+appLogo(16)+'Replova</strong><div class="answerContent">'+
    formatAnswer(m.reply)+(HOSTED.preview?'<a class="btn primary sample-demo-link" href="/demo" target="_top">Request a demo</a>':
      contextCitations(m.reply,true)+answerActions(m)+renderReceipt(m))+'</div></article>';
}
function contextCitations(reply,skipInline=false){
  const used=new Set();
  if(skipInline&&typeof reply.body==="string"){
    const refs=answerReferences(reply);
    for(const marker of reply.body.matchAll(/\[(\d+)\]/g))used.add(refs.get(Number(marker[1]))?.href);
    for(const section of reply.sections||[]){
      for(const item of section.items||[]){
        for(const index of item.sourceIndices||[])used.add(refs.get(index)?.href);
        for(const part of [item.text,...(item.details||[])]){
          for(const marker of String(part??"").matchAll(/\[(\d+)\]/g))used.add(refs.get(Number(marker[1]))?.href);
        }
      }
    }
  }
  const links=linkedContextCitations(reply).filter(ref=>!used.has(ref.href));
  return links.length?'<div class="receiptCites">'+links.map(ref=>answerCitation(ref)).join("")+'</div>':"";
}
const starterTopics=[
  [/\b(issues?|investigations?|playbooks?|approval|resolved)\b/i,"Which open issue needs my attention first?"],
  [/\b(policy|policies|procedure|handoff|pickup|document|guidelines?)\b/i,"What does our policy say to do when the usual process breaks down?"],
  [/\b(reviews?|feedback|complaints?|ratings?|praise|customers?)\b/i,"Which customer feedback pattern is worth acting on next?"],
  [/\b(savings?|costs?|time saved|outcomes?|improvement|measur\w*)\b/i,"Which recent improvements had the clearest measured impact?"],
  [/\b(team|staff|employee|shifts?|roster|coverage|schedule)\b/i,"Where could a team handoff or shift schedule use more attention?"],
  [/\b(calendar|appointments?|bookings?)\b/i,"Which upcoming commitments should I follow up on?"],
  [/\b(devices?|placards?|taps?|nfc)\b/i,"Which feedback collection points should I check first?"],
  [/\b(gmail|emails?|slack|messages?|channel)\b/i,"Which open follow-ups in our connected messages need a decision?"]
];
function starterQuestions(x,history=B().chat,now=Date.now()){
  const defaults=x?["What evidence supports this issue?","What is the next action?","What happened most recently?"]:
    ["Summarize my business","Which issues need my approval?","How much time and money have I saved?"];
  const normalized=value=>value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const asked=new Set(),topics=new Map(),recent=[];
  for(const message of [...history].sort((a,b)=>(b.at??b.sentAt??0)-(a.at??a.sentAt??0))){
    if(typeof message.q!=="string"||message.reply?.heading==="How I can help")continue;
    const key=normalized(message.q);
    if(asked.has(key))continue;
    asked.add(key);
    const question=message.q;
    const relevant=x&&(message.contextIssue===x.id||message.reply?.id===x.id);
    const age=Math.max(0,now-(message.at??message.sentAt??0))/86400000;
    const weight=(relevant?4:1)*(1+1/(1+age/14));
    const classified=starterTopics.find(([pattern])=>pattern.test(question))?.[1];
    const followUps=(Array.isArray(message.reply?.followUps)?message.reply.followUps:[]).filter(value=>
      typeof value==="string"&&value.trim()&&value.length<=150&&!/^(?:would you like|do you want|want me to|shall i|would it help|can i help)\b/i.test(value.trim()));
    if(classified){
      const previous=topics.get(classified)||{score:0,followUps:[]};
      previous.score+=weight;
      if(!previous.followUps.length)previous.followUps=followUps;
      topics.set(classified,previous);
    }
    if(recent.length<3||relevant)recent.push(...followUps.filter(value=>typeof value==="string"));
  }
  const ranked=[...topics].sort((a,b)=>b[1].score-a[1].score);
  const choices=[...ranked.flatMap(([topic,{followUps}])=>[followUps.find(value=>typeof value==="string"&&!asked.has(normalized(value)))||topic]),
    ...recent,...defaults];
  const suggestions=[],seen=new Set();
  for(const value of choices){
    if(typeof value!=="string"||!value.trim()||value.length>150)continue;
    const key=normalized(value);
    if(seen.has(key)||asked.has(key))continue;
    seen.add(key);suggestions.push(value);
    if(suggestions.length===3)break;
  }
  return [...suggestions,...defaults.filter(value=>!suggestions.includes(value))].slice(0,3);
}
function assistant(){
  const msgs=threadMessages(),x=chatIssue(),scope=x?x.title:db.location;
  return '<aside class="assistant" aria-label="Ask Replova"><div class="assistantHead"><span class="askmark">'+appLogo(21)+'</span>'+
    '<div class="assistantIdentity"><h2>Ask Replova</h2><div class="chatcontext">'+icon(x?"layers-3":"map-pin",12)+'<span title="'+esc(scope)+'">'+esc(scope)+'</span></div></div>'+
    '<div class="assistantActions" role="group" aria-label="Conversation controls"><button type="button" class="newChatButton" aria-label="New chat" title="New chat"'+a("new-chat")+'>'+icon("plus",15)+'<span>New chat</span></button>'+
    ib("Chat history","modal","chat-history","clock-3")+ib(ui.expanded?"Narrow conversation":"Expand conversation","expand-chat","",ui.expanded?"minimize-2":"maximize-2")+ib("Close assistant","chat","","x")+
    '</div></div><div class="chatbody">'+(msgs.length?msgs.map(turnMarkup).join(""):'<div class="chatintro" data-chat-state="intro"><div class="askmark">'+appLogo(29)+'</div><h2>What needs a closer look?</h2><div class="starterList">'+starterQuestions(x).map(q=>btn(q,"chat-query",q,"","prompt")).join("")+'</div></div>')+
    (pendingQuestions.has(draftKey())?'<p role="status" class="quietCopy" data-chat-state="pending">Reading workspace records…</p>':'')+'</div><div class="chatFoot"><form data-form="chat" class="messageComposer"><label class="sr" for="chatText">Message Replova</label><textarea id="chatText" name="q" rows="1" required maxlength="4000" placeholder="Ask Replova…"></textarea><button class="send" type="submit" title="Send message" aria-label="Send message" disabled>'+icon("arrow-up",17)+'</button></form><small>Local workspace assistant</small></div></aside>';
}
const pendingQuestions=new Set();
async function ask(question,issue=""){
  const q=question.trim();if(!q)return;
  if(HOSTED.preview){
    const msg={id:chatId("m"),thread:activeChat().thread,location:db.location,q,sentAt:Date.now(),
      reply:{heading:"See Ask Replova in a live workspace",
        body:"In a live demo, we’ll show how Replova connects private feedback with your policies and team records, cites the evidence, and prepares a next step for you to review."}};
    B().chat.push(msg);
    showLatestTurn(msg);
    return;
  }
  const view=activeChat(),contextIssue=scopedIssue(issue)?.id||chatIssue()?.id||"",reply=chatReply(q,contextIssue,!!scopedIssue(issue));
  const msg={id:chatId("m"),thread:view.thread,location:db.location,contextIssue,q,reply,sentAt:Date.now()};
  const contextReady=B().documents?.length||["Google Drive","Gmail","Google Calendar","Slack","Homebase"].some(name=>B().cons[name]?.configured||B().cons[name]?.records?.length);
  const draftCase=scopedIssue(reply.id);
  const draftIssue=(contextReady||draftCase?.contextPlan)&&reply.kind==="draft"&&canReviseIssue(draftCase)?reply.id:undefined;
  if(draftIssue||!(issue&&reply.kind==="draft")){
    const key=draftKey();
    if(pendingQuestions.has(key))return;
    pendingQuestions.add(key);render();
    try{
      const result=await requestWorkspace("question",{turn:msg.id,thread:msg.thread,q,issue:draftIssue,contextIssue,
        title:chatTopicTitle(threadMessages(),"")},{locationId:locationId(msg.location)});
      if(result.answer)msg.reply=result.answer;
    }
    catch{toast("The answer could not be completed. Try again.");return}
    finally{pendingQuestions.delete(key);render()}
  }
  B().chat.push(msg);
  persistTurn(msg);
  showLatestTurn(msg);
}
function showLatestTurn(msg,heading=msg.reply.heading){
  if(msg.thread!==activeChat().thread||msg.location!==db.location||!ui.chat)return;
  sync();
  const list=$(".chatbody"),row=document.querySelector('[data-chat-id="'+msg.id+'"]');
  if(list&&row?.getBoundingClientRect)list.scrollTop+=row.getBoundingClientRect().top-list.getBoundingClientRect().top-12;
  $("#chatText")?.focus({preventScroll:true});
  if($("#announcer"))$("#announcer").textContent="Replova answered. "+(heading||"Workspace answer");
}
function reviseAnswer(id){
  const m=threadMessages().find(msg=>msg.id===id),x=scopedIssue(m?.reply?.id);
  if(!canReviseIssue(x))return toast("This issue’s plan is no longer open for revision.");
  return ask("Revise the plan for "+x.title+".",x.id);
}

