import 'server-only'
import type {ReplovaAccount} from '@/lib/accountAccess'
import {getStripe,subscriptionGrantsAccess} from '@/lib/stripe'
import {getSupabaseAdmin} from '@/lib/supabase'
import {checked} from '@/lib/pilot/access'
import {BASE_URL} from '@/lib/baseUrl'
import {isUuid} from '@/lib/playbook'

export async function purchaseCustomer(account:ReplovaAccount,create=false){
  if(account.stripe_customer_id)return account.stripe_customer_id
  const db=getSupabaseAdmin()
  const row=checked(await db.from('dashboard_purchase_customers').select('customer_id').eq('account_id',account.id).maybeSingle())
  if(row||!create)return row?.customer_id as string|undefined
  const customer=await getStripe().customers.create({email:account.owner_email,metadata:{replova_account:account.id}},{idempotencyKey:'purchase-customer:'+account.id})
  checked(await db.from('dashboard_purchase_customers').upsert({account_id:account.id,customer_id:customer.id},{onConflict:'account_id',ignoreDuplicates:true}))
  return checked(await db.from('dashboard_purchase_customers').select('customer_id').eq('account_id',account.id).single())?.customer_id as string|undefined
}

export async function walletChange(account:ReplovaAccount,input:Record<string,string>){
  const stripe=getStripe(),customer=await purchaseCustomer(account,true)
  if(!customer||!['primary','backup'].includes(input.role))throw Error('Choose a payment method role.')
  if(input.operation==='setup'&&isUuid(input.request)){
    const session=await stripe.checkout.sessions.create({customer,mode:'setup',currency:'usd',payment_method_types:['card'],
      metadata:{account:account.id,role:input.role},success_url:BASE_URL+'/dashboard/billing?role='+input.role+'&wallet={CHECKOUT_SESSION_ID}',
      cancel_url:BASE_URL+'/dashboard/billing'},{idempotencyKey:'wallet:'+account.id+':'+input.request})
    return {url:session.url}
  }
  const [profile,subscriptions]=await Promise.all([stripe.customers.retrieve(customer),stripe.subscriptions.list({customer,status:'all',limit:100})])
  if(profile.deleted)throw Error('Customer unavailable.')
  const active=subscriptions.data.filter(s=>subscriptionGrantsAccess(s.status))
  if(active.length>1)throw Error('Select a subscription with billing support.')
  const sub=active[0],oldPrimary=sub?.default_payment_method??profile.invoice_settings.default_payment_method
  let primary=typeof oldPrimary==='string'?oldPrimary:oldPrimary?.id||''
  let backup=(sub?.metadata??profile.metadata).replova_backup_method||''
  if(input.operation==='swap'){
    if(!primary||!backup||primary!==input.primary||backup!==input.backup)throw Error('Payment methods changed. Reload to review them.')
    ;[primary,backup]=[backup,primary]
  }else if(input.operation==='remove'&&input.role==='backup'){
    if(backup!==input.backup)throw Error('The backup card changed.')
    backup=''
  }else{
    let method=input.method
    if(input.operation==='finish'){
      const session=await stripe.checkout.sessions.retrieve(input.session,{expand:['setup_intent']})
      const setup=session.setup_intent
      if(session.customer!==customer||session.metadata?.account!==account.id||session.metadata.role!==input.role||
        session.mode!=='setup'||session.status!=='complete'||!setup||typeof setup==='string'||setup.status!=='succeeded'||typeof setup.payment_method!=='string')throw Error('Card setup has not been confirmed.')
      method=setup.payment_method
    }else if(input.operation!=='select')throw Error('Unknown card operation.')
    const card=await stripe.paymentMethods.retrieve(method)
    if(card.customer!==customer||card.type!=='card'||method===(input.role==='primary'?backup:primary))throw Error('Select a different card attached to this customer.')
    if(input.role==='primary')primary=method
    else backup=method
  }
  if(sub)await stripe.subscriptions.update(sub.id,{...(primary?{default_payment_method:primary}:{}),metadata:{replova_backup_method:backup}})
  else await stripe.customers.update(customer,{...(primary?{invoice_settings:{default_payment_method:primary}}:{}),metadata:{replova_backup_method:backup}})
  return {saved:true}
}
