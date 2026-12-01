export const defaultChatSuggestions=['Which themes repeat?','What’s working well?','What should I improve first?']

const topicDetails = {
  themes: ['Recurring feedback themes','Which recurring concern should I look into next?'],
  changes: ['Changes between periods or locations','What changed most in recent feedback?'],
  praise: ['Customer praise and strengths','What do customers consistently praise?'],
  recovery: ['Dissatisfied customers and follow-up','Which recent concerns deserve attention first?'],
  playbooks: ['Practical fixes and Playbooks','What is one change I could test for a recurring issue?'],
  team: ['Team responsibilities and mentions','What patterns show up in feedback about the team?'],
  devices: ['Feedback collection and device placement','Which feedback placements should I check first?'],
  measurement: ['Measuring outcomes and comparing results','How can I measure whether a recent change worked?'],
  reviews: ['Public reviews and responses','What would be a useful way to respond to recurring review concerns?'],
  growth: ['Business growth and customer retention','What customer experience improvement could help bring people back?'],
} as const

export type ChatInterest = keyof typeof topicDetails
export const chatInterestTopics = Object.keys(topicDetails) as ChatInterest[]
export const chatInterestInstructions = 'After scope, answer and followUps, set interestTopic to the primary topic the owner actually asked about. Choose '
  + chatInterestTopics.map(key=>key+' for '+topicDetails[key][0].toLowerCase()).join(', ')
  + '. Use none for off-topic questions or if no category clearly applies. Never infer a preference from feedback, employee names, the answer, or unrelated material.'

export function isChatInterest(value:unknown):value is ChatInterest {
  return typeof value==='string' && Object.prototype.hasOwnProperty.call(topicDetails,value)
}

export function chatInterestProfile(value:unknown, now=Date.now()) {
  const byTopic=new Map<ChatInterest,{score:number; latest:number}>()
  if (Array.isArray(value)) {
    for (const entry of value.slice(0,64)) {
      if (!entry || typeof entry!=='object' || !isChatInterest(entry.topic) || typeof entry.at!=='string') continue
      const at=Date.parse(entry.at)
      const days=(now-at)/86400000
      if (!Number.isFinite(days) || days<0 || days>=90) continue
      const previous=byTopic.get(entry.topic)
      byTopic.set(entry.topic,{score:(previous?.score ?? 0)+(days<30 ? 2 : 1),latest:Math.max(previous?.latest ?? 0,at)})
    }
  }
  const topics=[...byTopic].sort((a,b)=>b[1].score-a[1].score || b[1].latest-a[1].latest).map(([topic])=>topic)
  return {
    suggestions:[...topics.slice(0,2).map(topic=>topicDetails[topic][1]),...defaultChatSuggestions].slice(0,3),
    focus:topics.slice(0,3).map(topic=>topicDetails[topic][0]),
    personalized:topics.length>0,
  }
}
