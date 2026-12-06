let cancellationQuote=null;
const billingRequests=new Map();
async function providerRequest(action,fields,onResult){
  if(inFlight.has(action))return;
  inFlight.add(action);
  const status=$("#dialogStatus");
  if(status)status.textContent="Waiting for the billing provider…";
  try{
    const result=await requestWorkspace(action,fields);
    if(result.url){location.assign(result.url);return}
    if(onResult){onResult(result);return}
    await refreshWorkspace();closeDialog(true);render();toast("Billing updated");
  }catch(err){toast(err.message||"Billing is unavailable.")}
  finally{inFlight.delete(action);if(status?.isConnected&&status.textContent==="Waiting for the billing provider…")status.textContent=""}
}
function requestId(key){if(!billingRequests.has(key))billingRequests.set(key,crypto.randomUUID());return billingRequests.get(key)}
function membershipAction(id,ref){
  if(id==="member-options")return modal("membership-options");
  if(id==="member-confirm"&&cancellationQuote)return providerRequest("membership",{choice:cancellationQuote.choice,version:cancellationQuote.version});
  if(ref==="restart")return modal("plans");
  return providerRequest("membership",{choice:ref},quote=>{cancellationQuote={...quote,choice:ref};modal("membership-review",ref,false)});
}
function billingDialog(type,ref){
  const c=commerce(),result=(title,body)=>[title,"Settings / Billing",body,false];
  if(type==="plans")return result("Change plan",'<div class="planList">'+plans.map(p=>'<div class="planOption"><div><b>'+esc(p.name)+'</b><small>'+esc(p.description)+'</small><strong>'+money(p.offerMonthly)+'/mo</strong></div>'+(c.plan===p.id&&c.status!=="ended"&&c.status!=="trialing"?'<span class="roleTag">Current</span>':c.available[p.id]?btn("Select "+p.name,"preview-plan",p.id):pill("Unavailable"))+'</div>').join("")+'</div>');
  if(type==="plan-review"){
    const p=planById(ref);
    return result("Review plan change",line("Current plan",planById(c.plan).name)+line("New plan",p.name+" · "+money(p.offerMonthly)+"/mo")+info("Payment review","Stripe will show the applicable charges before you confirm.")+'<div class="checkoutFooter">'+btn("Back","choose-plan")+btn("Continue to Stripe","apply-plan",ref,"","btn primary")+'</div>');
  }
  if(type==="wallet"){
    const other=ref==="primary"?c.backupId:c.primaryId,choices=c.cards.filter(p=>p.id!==other);
    return result("Manage "+ref+" card",'<form data-form="wallet" data-ref="'+esc(ref)+'"><fieldset class="choiceList"><legend class="sr">Saved payment methods</legend>'+choices.map(p=>'<label class="choice"><input required type="radio" name="method" value="'+esc(p.id)+'" '+(p.id===c[ref+"Id"]?"checked":"")+'>'+icon("credit-card",18)+'<span><b>'+esc(p.label)+'</b></span></label>').join("")+'</fieldset><div class="checkoutFooter">'+btn("Add a card","setup-card",ref)+(ref==="backup"&&c.backup?btn("Remove backup","remove-backup"):"")+(choices.length?'<button class="btn primary" type="submit">Save '+ref+' card</button>':"")+'</div></form>');
  }
  if(type==="membership-options"){
    if(!c.periodEnd)return result("Cancel membership",info("No confirmed billing period","A current paid billing period is required to quote a cancellation."));
    const date=new Date(c.periodEnd-1).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"});
    return result("Cancel membership",'<div class="cancelChoices"><button class="choice"'+a("member-review","later")+'><span><b>Keep access through '+esc(date)+'</b><small>Turn off renewal. No refund.</small></span>'+icon("chevron-right",16)+'</button><button class="choice"'+a("member-review","refund")+'><span><b>End now and request a refund</b><small>Review your prorated amount before confirming.</small></span>'+icon("chevron-right",16)+'</button></div>');
  }
  const q=cancellationQuote;
  if(!q)return result("Cancellation unavailable","");
  const refund=q.choice==="refund",later=q.choice==="later",access=new Date(q.end-1).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",dateStyle:"long"});
  return result(refund?"End membership now":later?"Turn off renewal":"Keep membership",line("Access",refund?"Ends immediately":later?"Through "+access:"Renews monthly")+
    (refund?line("Paid this month",money(q.paidCents/100))+line("Unused full days",q.remaining):"")+line("Refund",money(q.cents/100))+'<div class="checkoutFooter">'+btn("Back","member-options")+btn("Confirm","member-confirm",q.choice,"","btn primary")+'</div>');
}
function manageBilling(id,ref){
  if(id==="setup-card")return providerRequest("wallet",{operation:"setup",role:ref,request:requestId("card-"+ref)});
  if(id==="swap-cards"||id==="remove-backup")return providerRequest("wallet",{operation:id==="swap-cards"?"swap":"remove",role:"backup",primary:commerce().primaryId,backup:commerce().backupId});
  if(id==="edit-wallet")return modal("wallet",ref.split("|")[0]);
  if(id==="preview-plan")return modal("plan-review",ref);
  if(id==="apply-plan")return providerRequest("select-plan",{plan:ref,request:requestId("plan-"+ref)});
  return modal("plans");
}
