import 'server-only'
import type Stripe from 'stripe'
import { billingModificationsEnabled, getStripe, subscriptionGrantsAccess } from '@/lib/stripe'
import type { ReplovaAccount } from '@/lib/accountAccess'
import { purchaseCustomer } from '@/lib/dashboardWallet'

export const offer = {
  starter:{name:'Starter',cents:2900,monthly:true},
  growth:{name:'Growth',cents:7900,monthly:true},
  agency:{name:'Scale',cents:14900,monthly:true},
  tap:{name:'Replova Tap',cents:2900,monthly:false},
  dot:{name:'Replova Dot',cents:1200,monthly:false},
  bundle:{name:'Location bundle · 2 Taps + 5 Dots',cents:10030,monthly:false},
} as const
export type SKU=keyof typeof offer
const skuKeys=Object.keys(offer) as SKU[]
export function matchingSku(price:Stripe.Price,existingSubscription=false):SKU|undefined {
  const product=price.product
  if(typeof product==='string'||product.deleted||(!existingSubscription&&(!product.active||!price.active))||price.currency!=='usd'||price.billing_scheme!=='per_unit'||price.transform_quantity||price.custom_unit_amount)return
  const clean=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  return skuKeys.find(sku=>{
    const item=offer[sku],name=clean(product.name)
    const names=[clean(item.name),clean('Replova '+item.name)]
    return names.includes(name)&&price.unit_amount===item.cents&&(item.monthly
      ?price.type==='recurring'&&price.recurring?.interval==='month'&&price.recurring.interval_count===1&&price.recurring.usage_type==='licensed'
      :price.type==='one_time')
  })
}

export function dashboardStripeMode() {
  const mode=process.env.REPLOVA_STRIPE_CATALOG_MODE
  if(mode!=='live'&&mode!=='test')return null
  const keyMode=/^(?:sk|rk)_(live|test)_/.exec(process.env.STRIPE_SECRET_KEY??'')?.[1]
  return keyMode===mode?mode:null
}

export async function resolveDashboardCatalog() {
  const matches=new Map<SKU,string[]>()
  const mode=dashboardStripeMode()
  if(mode){
    try{
      for await(const price of getStripe().prices.list({active:true,expand:['data.product'],limit:100})){
        if(price.livemode!==(mode==='live'))continue
        const sku=matchingSku(price)
        if(sku)matches.set(sku,[...matches.get(sku)??[],price.id])
      }
    }catch{
      // A partial catalog cannot establish uniqueness. Subscription reads can still proceed.
      matches.clear()
    }
  }
  return Object.fromEntries(skuKeys.map(sku=>[sku,matches.get(sku)?.length===1?matches.get(sku)![0]:null])) as Record<SKU,string|null>
}

export async function dashboardCommerce(account:ReplovaAccount,workspace:string) {
  const rates={starter:29,growth:79,agency:149}
  const customer=await purchaseCustomer(account)
  const commerce={plan:account.plan,status:'unknown',primary:'',backup:'',orders:[] as {id:string;at:string;receipt:string|null;totals:{items:{name:string;qty:number}[];total:number}}[],changes:[],basket:{tap:0,dot:0,bundle:0,delivery:'standard'},periodEnd:0,
    cards:[] as {id:string;label:string}[],primaryId:'',backupId:'',
    available:{} as Partial<Record<SKU,boolean>>,verified:false}
  let portal=false
  try {
    const catalog=await resolveDashboardCatalog()
    for(const sku of skuKeys)commerce.available[sku]=!!catalog[sku]
    if(customer){
      const stripe=getStripe()
      const [profile,subscriptions,cards]=await Promise.all([
        stripe.customers.retrieve(customer),stripe.subscriptions.list({customer,status:'all',limit:100}),
        stripe.paymentMethods.list({customer,type:'card',limit:100})])
      if(profile.deleted)throw Error('Customer unavailable')
      const active=subscriptions.data.find(s=>subscriptionGrantsAccess(s.status))
      commerce.status=active?(active.cancel_at_period_end?'scheduled':active.status):!account.stripe_customer_id&&Date.now()<Date.parse(account.created_at)+30*86400000?'trialing':'ended'
      const item=active?.items.data[0]
      if(item?.price.unit_amount!=null)rates[account.plan]=item.price.unit_amount/100
      commerce.periodEnd=(item?.current_period_end??0)*1000
      const primary=active?.default_payment_method||profile.invoice_settings.default_payment_method
      const label=(id:unknown)=>{const c=cards.data.find(pm=>pm.id===id)?.card;return c?c.brand+' •••• '+c.last4:''}
      commerce.primaryId=typeof primary==='string'?primary:primary?.id??''
      commerce.backupId=(active?.metadata??profile.metadata).replova_backup_method||''
      commerce.primary=label(commerce.primaryId)
      commerce.backup=label(commerce.backupId)
      commerce.cards=cards.data.map(p=>({id:p.id,label:label(p.id)}))
      portal=billingModificationsEnabled()
      for await(const s of stripe.checkout.sessions.list({customer,status:'complete',limit:100,expand:['data.payment_intent.latest_charge']})){
        if(s.metadata?.replova_order!=='hardware'||s.metadata.account!==account.id||s.metadata.workspace!==workspace||s.payment_status!=='paid')continue
        const pi=s.payment_intent
        const charge=typeof pi==='object'?pi?.latest_charge:null
        commerce.orders.push({id:s.id,at:new Date(s.created*1000).toISOString(),receipt:typeof charge==='object'?charge?.receipt_url??null:null,
          totals:{total:(s.amount_total??0)/100,items:(['tap','dot','bundle'] as const).filter(k=>Number(s.metadata?.[k])>0).map(k=>({name:offer[k].name,qty:Number(s.metadata?.[k])}))}})
      }
      commerce.verified=true
    }else{
      commerce.status=Date.now()<Date.parse(account.created_at)+30*86400000?'trialing':'ended'
      commerce.verified=true
    }
  }catch{commerce.verified=false}
  return {rates,commerce,portal,checkout:(['tap','dot','bundle'] as const).some(k=>commerce.available[k])}
}
