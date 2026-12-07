const citedSource=(label,digit)=>({
  label,href:"/api/dashboard/connections/context?workspace=59b47039-6c56-4b83-afc9-895ef769f473"+
    "&source=23d77d33-4849-4bb3-ba87-160de879aa9"+digit+"&revision="+"5".repeat(64),
});

export const harborleafQuestion="At Harborleaf West Store on Saturday, three different guests report the same service issue at 2:05, 2:19, and 2:34 p.m. Using the workspace’s authorized sources, does this trigger a review? If so, give me the routing code, the latest acknowledgement time, the person responsible, the name of the log, and who reviews the proposed corrective action. Cite the source for each part. Separately, what is the supplier reconciliation reference for the West Store winter shipment? If the authorized sources don’t establish a fact, say so. Answer only; don’t create a task.";

export const harborleafAnswer={
  heading:"Review is triggered",
  body:"Yes. The three independent reports at 2:05, 2:19, and 2:34 p.m. are at the same store and fall within 45 minutes, reaching the policy threshold at 2:34 p.m. The exact routing code is **KITE-4827**. The acting shift lead, **Mira Vale**, must acknowledge the review by **2:46 p.m.** (within 12 minutes of the threshold). Record the report times, routing code, and acknowledgment time in the **Indigo Shift Ledger**. **Mira Vale** records the review; **Jules Reed**, the store manager, reviews the proposed corrective action. [0][1]\n\nThe supplied authorized documents do not establish a supplier reconciliation reference for the West Store winter shipment. [0][1]",
  at:1796644260000,
  citations:[citedSource("Harborleaf West Store Handoff","7"),citedSource("Harborleaf Service Policy","6")],
  contextDependencies:["6","7"].map(id=>{
    const params=new URLSearchParams(citedSource("",id).href.split("?")[1]);
    return {type:"connector",id:params.get("source"),workspace:params.get("workspace"),digest:params.get("revision")};
  }),
  trace:{scope:"All locations",steps:[
    {command:"feedback.list",result:"Read 1 recent customer reports"},
    {command:"issues.list",result:"Read 1 current issues"},
    {command:"responses.create",result:"Generated a structured answer"},
  ],evidence:[]},
};

export const conversationFixtures=[
  {title:"Harborleaf service review policy",turns:[{q:harborleafQuestion,reply:harborleafAnswer}]},
  {title:"Slack task delivery",turns:[
    {q:"Can you help me with this?",reply:{heading:"Workspace answer",body:"What would you like to investigate?"}},
    {q:"How does Slack task delivery work?",reply:{heading:"Workspace answer",body:"An owner approves the task for the selected Slack channel."}},
    {q:"What about Tuesday?",reply:{heading:"Workspace answer",body:"The same approval applies on Tuesday."}},
  ]},
  {title:"Opening checklist",turns:[
    {q:"Can you help me with this?",reply:{heading:"Opening checklist",body:"Begin by reviewing the full opening checklist at the reception desk."}},
  ]},
  {title:"Coordinating multilingual customer feedback and accessibility follow-up",turns:[
    {q:"How should I follow up on multilingual customer feedback about accessibility?",reply:{
      heading:"Follow-up plan",body:"Review the reported accessibility barriers and prepare multilingual follow-up.",
      historyTitle:"Coordinating multilingual customer feedback and accessibility follow-up",
    }},
  ]},
];
