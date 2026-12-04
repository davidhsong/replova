type Title = {name:string; authority_rank:number|null}
type Member = {id:string; display_name:string; job_title:string; is_workspace_owner:boolean}

const tiers = [
  /\b(?:owner|proprietor|founder|ceo|principal|partner|chief executive)\b|(?<!vice )\bpresident\b/i,
  /\b(?:chief|director|executive|general manager|vice president|vp|head)\b/i,
  /\b(?:manager|management)\b/i,
  /\b(?:supervisor|foreperson|foreman|lead|team leader)\b/i,
  /\b(?:senior|sr)\b/i,
  /\b(?:junior|jr|trainee|intern|apprentice)\b/i,
]

function titleTier(title:string) {
  const match=tiers.findIndex(tier=>tier.test(title))
  return match===-1 ? 5 : match===tiers.length-1 ? 6 : match
}

export const titleKey = (title:string) => title.trim().toLowerCase()

export function orderTitleOptions<T extends Title>(options:T[],manual:boolean) {
  const hasPending=!manual && options.some(option=>option.authority_rank===null)
  // A provisional order uses title cues until the automatic ranking is complete.
  const rank=(option:Title)=>hasPending ? 0 : option.authority_rank ?? Infinity
  return [...options].sort((a,b)=>rank(a)-rank(b) || titleTier(a.name)-titleTier(b.name) || a.name.localeCompare(b.name))
}

export function membersByAuthority<T extends Member>(members:T[],titles:Title[],ownerFirst=true) {
  const ranks=new Map(titles.map((title,index)=>[titleKey(title.name),index]))
  return [...members].sort((a,b)=>
    (ownerFirst ? Number(b.is_workspace_owner)-Number(a.is_workspace_owner) : 0) ||
    (ranks.get(titleKey(a.job_title)) ?? Infinity)-(ranks.get(titleKey(b.job_title)) ?? Infinity) ||
    a.job_title.localeCompare(b.job_title) || a.display_name.localeCompare(b.display_name) || a.id.localeCompare(b.id))
}

export function isWorkspaceRosterRequest(question:string) {
  const text=question.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/,?\s+please$/,'')
    .replace(/\s+(?:grouped|sorted|ordered) by (?:job title|role|authority|seniority|title)$/,'')
  return /^(?:(?:please|can you|could you|would you)\s+)*(?:(?:show(?: me)?|give me|provide|pull up|list(?! of\b)|tell me|i want)\s+)?(?:(?:(?:a|the) )?(?:list|names) of |(?:a|the) )?(?:all |every )?(?:(?:my |our |the )?(?:employees|team members|staff members|staff|team roster|employee roster|team directory|employee directory|team)(?: (?:in|on) (?:my|our|the) (?:team|workspace|business))?|everyone on (?:my|our|the) team)$/.test(text)
    || /^(?:who (?:works here|works for (?:me|us)|is on (?:my|our|the) team))$/.test(text)
}

function label(text:string) {
  return text.replace(/\s+/g,' ').trim().replace(/[\\*\[\]]/g,match=>'\\'+match)
}

function groupHeading(title:string,count:number) {
  if (count<2 || !/^[A-Za-z]+$/.test(title)) return title
  if (/(?:ss|[xz]|ch|sh)$/i.test(title)) return title+'es'
  if (/s$/i.test(title)) return title
  if (/[^aeiou]y$/i.test(title)) return title.slice(0,-1)+'ies'
  return title+'s'
}

export function workspaceRosterMarkdown(people:Member[],titles:Title[],sourceNumber?:(id:string)=>number) {
  const groups=new Map<string,{title:string;members:Member[]}>()
  for (const person of membersByAuthority(people,titles,false)) {
    const key=titleKey(person.job_title)
    const group=groups.get(key) ?? {title:person.job_title,members:[]}
    group.members.push(person)
    groups.set(key,group)
  }
  return [...groups.values()].map(group=>[
    '**'+label(groupHeading(group.title,group.members.length))+'**',
    ...group.members.map(person=>'- '+label(person.display_name)+(sourceNumber ? ' [S'+sourceNumber(person.id)+']' : '')),
  ].join('\n')).join('\n\n') || '**Team directory**\n- There are no active team members in this workspace.'
}
