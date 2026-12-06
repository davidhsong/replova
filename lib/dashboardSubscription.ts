import 'server-only'
import type Stripe from 'stripe'
import { resolveDashboardCatalog,offer,matchingSku } from '@/lib/dashboardCommerce'
import { getStripe, getPlanFromStripePrice, subscriptionGrantsAccess } from '@/lib/stripe'
import { BASE_URL } from '@/lib/baseUrl'
import type { ReplovaAccount } from '@/lib/accountAccess'
import type { Plan } from '@/lib/planLimits'
import { isUuid } from '@/lib/playbook'
import { checked } from '@/lib/pilot/access'
import { getSupabaseAdmin } from '@/lib/supabase'
import {purchaseCustomer} from '@/lib/dashboardWallet'

export async function subscriptionPlan(price:string){
  const legacy=getPlanFromStripePrice(price)
  if(legacy)return legacy
  if(!price.startsWith('price_'))return null
  const existing=await getStripe().prices.retrieve(price,{expand:['product']})
  const sku=matchingSku(existing,true)
  return sku==='starter'||sku==='growth'||sku==='agency'?sku:null
}
const billingUrl=BASE_URL+'/dashboard/billing'
export async function chooseDashboardPlan(account:ReplovaAccount,plan:Plan,request:string){
  if(!isUuid(request)||!['starter','growth','agency'].includes(plan))throw Error('Invalid plan selection.')
  const stripe=getStripe(),catalog=await resolveDashboardCatalog(),price=catalog[plan]
  if(!price)throw Error(offer[plan].name+' is unavailable for purchase.')
  const customer=await purchaseCustomer(account,true)
  const subs=customer?(await stripe.subscriptions.list({customer,status:'all',limit:100})).data.filter(s=>!['canceled','incomplete_expired'].includes(s.status)):[]
  if(subs.length){
    const sub=subs[0],item=sub.items.data[0]
    if(subs.length!==1||!subscriptionGrantsAccess(sub.status)||sub.items.data.length!==1||!customer)throw Error('This subscription requires billing support.')
    return (await stripe.billingPortal.sessions.create({customer,return_url:billingUrl,flow_data:{
      type:'subscription_update_confirm',subscription_update_confirm:{subscription:sub.id,items:[{id:item.id,price,quantity:item.quantity||1}]},
      after_completion:{type:'redirect',redirect:{return_url:billingUrl}}
    }},{idempotencyKey:'dashboard-plan:'+account.id+':'+request})).url
  }
  const trialEnd=Math.floor(Date.parse(account.created_at)/1000)+30*86400
  return (await stripe.checkout.sessions.create({mode:'subscription',...(customer?{customer}:{customer_email:account.owner_email}),
    metadata:{ownerEmail:account.owner_email,accountId:account.id,plan},line_items:[{price,quantity:1}],
    subscription_data:{metadata:{accountId:account.id,plan},...(!account.stripe_customer_id&&trialEnd>Date.now()/1000+172800?{trial_end:trialEnd}:{})},
    success_url:BASE_URL+'/api/checkout-success?session_id={CHECKOUT_SESSION_ID}',cancel_url:billingUrl
  },{idempotencyKey:'dashboard-plan:'+account.id+':'+request})).url
}
const periodDay=(ms:number)=>Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms))
const objectId=(v:string|{id:string}|null|undefined)=>typeof v==='string'?v:v?.id
async function refundTerms(customer:string,sub:Stripe.Subscription){
  const item=sub.items.data[0]
  if(sub.items.data.length!==1||item.price.recurring?.interval!=='month'||item.price.recurring.interval_count!==1)throw Error('Cannot quote this subscription.')
  const end=item.current_period_end*1000,start=item.current_period_start*1000
  const days=(periodDay(end)-periodDay(start))/86400000
  if(days<1)throw Error('Billing dates are unavailable.')
  const remaining=Math.min(days,Math.max(0,(periodDay(end)-periodDay(Date.now()))/86400000-1))
  let paidCents=0,chargeId=''
  if(sub.status!=='trialing'){
    const invoiceId=objectId(sub.latest_invoice)
    if(!invoiceId)throw Error('The period payment could not be confirmed.')
    const stripe=getStripe(),invoice=await stripe.invoices.retrieve(invoiceId)
    const line=invoice.lines.data[0]
    if(invoice.status!=='paid'||invoice.currency!=='usd'||objectId(invoice.customer)!==customer||
       invoice.lines.has_more||invoice.lines.data.length!==1||line?.period.start!==item.current_period_start||line.period.end!==item.current_period_end||
       line.parent?.subscription_item_details?.subscription_item!==item.id||line.parent.subscription_item_details.proration)
      throw Error('This invoice requires an individual refund review.')
    if(invoice.amount_paid){
      const payments=await stripe.invoicePayments.list({invoice:invoice.id,status:'paid',limit:2,expand:['data.payment.payment_intent']})
      const payment=payments.data[0],pi=payment?.payment.payment_intent
      const id=objectId(payment?.payment.charge)||(pi&&typeof pi==='object'?objectId(pi.latest_charge):null)
      if(!id||payments.data.length!==1||payment.amount_paid!==invoice.amount_paid)throw Error('A refundable period payment could not be confirmed.')
      const charge=await stripe.charges.retrieve(id)
      if(!charge.paid||charge.disputed||charge.amount_refunded||charge.currency!=='usd'||objectId(charge.customer)!==customer)throw Error('This payment requires an individual refund review.')
      paidCents=invoice.amount_paid;chargeId=charge.id
    }
  }
  return {start,end,remaining,days,paidCents,cents:Math.round(paidCents*remaining/days),chargeId}
}
export async function billingDecision(account:ReplovaAccount,action:string,expected:string){
  const customer=account.stripe_customer_id
  if(!customer)throw Error('No paid membership is attached to this account.')
  const stripe=getStripe(),admin=getSupabaseAdmin()
  const prior=checked(await admin.from('dashboard_cancellations').select('*').eq('account_id',account.id).eq('finished',false).maybeSingle())
  if(prior&&action!=='refund')throw Error('An immediate cancellation is being reconciled.')
  const subs=prior?[await stripe.subscriptions.retrieve(prior.subscription_id)]:
    (await stripe.subscriptions.list({customer,status:'all',limit:100})).data.filter(s=>subscriptionGrantsAccess(s.status))
  if(subs.length!==1||objectId(subs[0].customer)!==customer)throw Error('A single active subscription is required.')
  const sub=subs[0],end=sub.items.data[0]?.current_period_end*1000
  const terms=prior?.terms??(action==='refund'?await refundTerms(customer,sub):{end,cents:0})
  const version=prior?.version??JSON.stringify([action,sub.id,sub.cancel_at_period_end,terms.end,terms.cents,terms.remaining])
  if(!expected)return {version,end:terms.end,cents:terms.cents,remaining:terms.remaining,paidCents:terms.paidCents}
  if(expected!==version&&!prior)throw Error('The quote changed. Review the new amount before confirming.')
  if(action==='later'||action==='keep'){
    const result=await stripe.subscriptions.update(sub.id,{cancel_at_period_end:action==='later'})
    if(result.cancel_at_period_end!==(action==='later'))throw Error('The provider has not confirmed the renewal change.')
    return {saved:true}
  }
  if(action!=='refund'||(prior&&prior.version!==expected))throw Error('Review cancellation again.')
  if(!prior){
    const {error}=await admin.from('dashboard_cancellations').insert({subscription_id:sub.id,account_id:account.id,version,terms})
    if(error)throw Error('Cancellation is being reconciled. Reload and review its status.')
  }
  if(sub.status!=='canceled'){
    const canceled=await stripe.subscriptions.cancel(sub.id,{prorate:false,invoice_now:false},{idempotencyKey:'dashboard-cancel:'+sub.id})
    if(canceled.status!=='canceled')throw Error('Cancellation is awaiting provider confirmation.')
  }
  let refundId:string|null=null
  if(terms.cents){
    // Reconcile a lost response before creating a refund, even beyond Stripe's idempotency window.
    const existing=await stripe.refunds.list({charge:terms.chargeId,limit:100})
    const refund=existing.data.find(r=>r.metadata?.replova_subscription===sub.id)??await stripe.refunds.create({
      charge:terms.chargeId,amount:terms.cents,reason:'requested_by_customer',metadata:{replova_subscription:sub.id}
    },{idempotencyKey:'dashboard-refund:'+sub.id})
    if(refund.status!=='succeeded')throw Error('The cancellation was confirmed. Refund status: '+refund.status+'.')
    refundId=refund.id
  }
  checked(await admin.from('dashboard_cancellations').update({finished:true,refund_id:refundId}).eq('subscription_id',sub.id).eq('account_id',account.id).select('subscription_id').single())
  return {saved:true,refundId}
}
