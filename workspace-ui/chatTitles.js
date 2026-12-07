const chatTopicWords=new Set("a all also am an and another any are at about be been both but can could did do does for from had has have help here how i in into is it later me more my of on one or our please question right say should so some tell than thank thanks that the their them then there these they thing this those to today too us was we were what when where which who why will with would yes yesterday you your".split(" "));
const generalChatHeadings=/^(?:workspace answer|selected sources unavailable|source unavailable|about this issue|choose an issue|no issues recorded|next action|current plan|revised plan|latest update|new conversation|workspace help)$/i;

function chatTopic(text){
  if(typeof text!=="string")return "";
  const value=text.trim().replace(/\s+/g," ").replace(/[?!.:]+$/,"");
  const words=value.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)||[];
  if(value.length>85||words.length>10||generalChatHeadings.test(value)||
    words.filter(word=>!chatTopicWords.has(word.toLowerCase())).length<2)return "";
  return value.charAt(0).toUpperCase()+value.slice(1);
}

function questionChatTopic(question){
  if(typeof question!=="string")return "";
  if(/^what (?:evidence supports this issue|is the next action|happened most recently)\b/i.test(question.trim()))return "";
  // Look for the subject of a substantive clause instead of clipping the opening words.
  for(const clause of question.split(/[?!.;\n]+/)){
    const topic=clause.trim()
      .replace(/^(?:(?:please|can you|could you|would you|help me(?: with)?|tell me(?: about)?|explain|summari[sz]e|what (?:is|are|about|triggers)|how (?:does|do|can|should|did)|show me|(?:revise|review|edit) the plan for)\s+)+/i,"")
      .replace(/^(?:the|my|our|a)\s+/i,"")
      .replace(/\s+(?:works?|mean(?:s)?|apply|look(?:s)? like|please)(?:\s+(?:here|in staging|on staging|for us))?$/i,"");
    const subject=topic.match(/\b(?:about|regarding)\s+(?:the\s+)?(.+?)(?=\s+(?:before|after|when|because|that|so that|using)\b|,|$)/i)?.[1];
    const title=chatTopic(topic)||chatTopic(subject);
    if(title)return title;
  }
  return "";
}

function policyChatTopic(reply,question){
  const labels=linkedContextCitations(reply).map(ref=>ref.label);
  const policy=labels.find(label=>/\b(?:policy|procedure|guidelines)\s*$/i.test(label));
  if(!policy)return "";
  const words=policy.trim().split(/\s+/);
  const label=words.map((word,i)=>i===0||/^[A-Z]{2,}$/.test(word)?word:word.toLowerCase()).join(" ");
  const review=/\b(?:trigger(?:s|ed)?|require(?:s|d)?)\s+(?:a\s+)?review\b/i;
  const reviewHeading=/\breview (?:is |was )?(?:triggered|required)\b/i;
  const title=(review.test(question)||reviewHeading.test(reply.heading||""))&&!/\breview\b/i.test(label)
    ?label.replace(/\bpolicy$/i,"review policy"):label;
  return chatTopic(title);
}

function chatTopicTitle(messages,fallback="Workspace conversation"){
  let title=fallback,best=0;
  for(const {q,reply={}} of messages){
    const generated=chatTopic(reply.historyTitle);
    const question=questionChatTopic(q);
    const answerTopic=typeof reply.body==="string"&&reply.body.match(/^(?:the )?(?:main |current )?(?:topic|issue|focus) is ([^.!?]+)[.!?]/i)?.[1];
    const heading=chatTopic(reply.heading)||chatTopic(answerTopic);
    const policy=policyChatTopic(reply,q);
    // A generated title considers the whole thread. A local title changes only
    // when a later turn provides stronger evidence of what the thread is about.
    const suggested=generated&&(!best||question||policy);
    const candidate=suggested?generated:policy||question||heading;
    const strength=suggested?4:policy?3:question?2:heading?1:0;
    if(candidate&&(strength>best||suggested&&strength===best)){
      title=candidate;best=strength;
    }
  }
  return title;
}
