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
function chatHistoryDialog(){
  const groups=new Map();
  for(const msg of scopedMessages()){
    const id=messageThread(msg);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(msg);
  }
  const recent=new Map();
  for(const msg of scopedMessages().slice().reverse())if(!recent.has(messageThread(msg)))recent.set(messageThread(msg),msg);
  const current=activeChat().thread;
  const rows=[...recent].map(([id,last])=>{
    const title=chatTopicTitle(groups.get(id));
    return '<button class="threadRow"'+a("show-chat",last.id)+(id===current?' aria-current="true"':'')+
      '><span title="'+esc(title)+'">'+esc(title)+'</span>'+icon("chevron-right",15)+'</button>';
  }).join("");
  return ["Chat history",B().name+" · "+db.location,rows||'<p class="quietCopy">Your conversations for this location will appear here after your first question.</p>',false];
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
      }
    }
  }
  const links=linkedContextCitations(reply).filter(ref=>!used.has(ref.href));
  return links.length?'<div class="receiptCites">'+links.map(ref=>answerCitation(ref)).join("")+'</div>':"";
}
function starterQuestions(x){
  if(x)return ["What evidence supports this issue?","What is the next action?","What happened most recently?"];
  return ["Summarize my business","Which issues need my approval?","How much time and money have I saved?"];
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

