function planRule(x){
  return x.cat==="Staffing"?"schedule":x.cat==="Procedure"?"policy":x.cat==="Cleanliness"||x.cat==="Maintenance"?"task":x.cat==="Communication"?"reminder":"message"
}
function needsPlanApproval(x){
  return requiresRule("message")||requiresRule(planRule(x))
}
