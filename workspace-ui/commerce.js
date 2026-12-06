const plans = HOSTED.plans;
const shopProducts = [
  {id:"tap",name:"Replova Tap",price:29,size:"5 × 7 inches",description:"A freestanding NFC placard for counters and reception desks."},
  {id:"dot",name:"Replova Dot",price:12,size:"4 × 4 inches",description:"A compact NFC sticker for tables, counters and point-of-service feedback."},
  {id:"bundle",name:"Location bundle",price:0,size:"2 Taps + 5 Dots",description:"Two counter placards and five table stickers."}
];
const bundleListPrice=shopProducts[0].price*2+shopProducts[1].price*5;
const bundleDiscount=15;
shopProducts[2].price=Math.round(bundleListPrice*(100-bundleDiscount))/100;
const deliveryMethods={standard:{name:"Standard",days:"5–7 business days",price:5},express:{name:"Express",days:"2–3 business days",price:12}};
const usRegions="AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
const money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(n);
const cardLabel=id=>id;
const demoNote="";
function newBasket(){return {tap:0,dot:0,bundle:0,delivery:"standard",address:{},payment:"primary",allowBackup:false,reviewId:""}}
function commerce(){return B().commerce}
function planById(id){return plans.find(p=>p.id===id)}
function orderTotals(basket){
  const items=shopProducts.filter(p=>basket[p.id]>0).map(p=>({name:p.id==="bundle"?p.name+" (2 Taps + 5 Dots)":p.name,id:p.id,price:p.price,qty:basket[p.id]}));
  const count=items.reduce((n,p)=>n+p.qty,0),subtotal=items.reduce((n,p)=>n+p.qty*Math.round(p.price*100),0)/100;
  const shipping=count?deliveryMethods[basket.delivery].price:0;
  return {items,count,subtotal,shipping,tax:0,total:(Math.round(subtotal*100)+shipping*100)/100};
}
function buyDate(iso){return new Date(iso).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}
function paymentRow(role,c){
  const primary=role==="primary",label=primary?"Primary card":"Backup card",id=c[role];
  return '<div class="cardLine"><span class="paymentGlyph">'+icon("credit-card",20)+'</span><span class="grow"><b tabindex="-1" id="setting-'+role+'">'+label+'</b><small>'+esc(id?cardLabel(id):primary?"Add a default payment method.":"Add a second payment option.")+'</small></span>'+'<button class="btn" aria-label="'+(id?"Change ":"Add ")+role+' card"'+a("edit-wallet",role)+'>'+(id?"Change":"Add card")+'</button>'+'</div>';
}
function billingSettings(){
  const c=commerce(),plan=planById(c.plan);
  const events=[...[],...c.changes.map(ch=>({at:ch.at,html:'<div class="historyRow"><span><b>Plan changed to '+esc(planById(ch.to).name)+'</b><small>'+buyDate(ch.at)+'</small></span><strong>'+money(planById(ch.to).monthly)+'/mo</strong></div>'})),...c.orders.map(o=>({at:o.at,html:orderRow(o)}))].sort((a,b)=>b.at.localeCompare(a.at));
  return settingBlock("plan","Subscription plan",'<div class="planSummary"><div><span class="roleTag">'+(c.status==="ended"?"Ended plan":"Current plan")+'</span><h4>'+plan.name+'</h4><small>'+plan.description+'</small></div><div class="planPrice">'+money(plan.monthly)+'<small>'+(c.status==="ended"?"previous monthly rate":"per month")+'</small></div></div><div class="sectionActions">'+membershipButtons(c)+'</div>')+
    (c.status==="ended"?"":settingBlock("methods","Payment methods",paymentRow("primary",c)+paymentRow("backup",c)+(c.primary&&c.backup?'<div class="sectionActions">'+btn("Swap primary and backup","swap-cards","","refresh-cw","textbtn")+'</div>':"")))+
    settingBlock("activity","Billing activity",events.length?events.map(e=>e.html).join(""):'<p class="quietCopy">Plan changes and hardware receipts will appear here.</p>')+demoNote;
}
function productImage(id){
  if(id==="bundle")return '<div class="bundleImage" aria-hidden="true">'+productImage("tap")+productImage("dot")+'</div>';
  return '<div class="productImage '+id+'" aria-hidden="true"><div class="productObject"><img src="'+LOGO+'" alt=""><span>'+icon("nfc",20)+'</span></div>'+(id==="tap"?'<i class="productStand"></i>':"")+'</div>';
}
function hardwareSettings(){
  const c=commerce(),basket=c.basket,t=orderTotals(basket);
  const products=shopProducts.map(p=>'<article class="productTile">'+productImage(p.id)+'<div class="productInfo"><div class="productTitle"><h4>'+p.name+'</h4><b>'+money(p.price)+'</b></div>'+(p.id==='bundle'?'':'<p>'+p.description+'</p>')+'<small class="productSpec">'+p.size+'</small>'+(p.id==="bundle"?'<small class="bundleDeal">Separately '+money(bundleListPrice)+' · Save '+money(bundleListPrice-p.price)+' (15%)</small>':"")+'<div class="quantity" role="group" aria-label="'+p.name+' quantity"><button type="button" aria-label="Remove one '+p.name+'"'+a("shop-qty",p.id+"|-1")+(basket[p.id]?"":" disabled")+'>'+icon("minus",14)+'</button><output aria-label="'+p.name+' quantity">'+basket[p.id]+'</output><button type="button" aria-label="Add one '+p.name+'"'+a("shop-qty",p.id+"|1")+(basket[p.id]>=99?" disabled":"")+'>'+icon("plus",14)+'</button></div></div></article>').join("");
  return settingBlock("products","Choose hardware",'<div class="productGrid">'+products+'</div><div class="cartBar"><div><b>'+t.count+' item'+(t.count===1?"":"s")+' · '+money(t.subtotal)+'</b><small>Subtotal before delivery</small></div><button class="btn primary"'+a("start-checkout")+(t.count&&HOSTED.checkout&&t.items.every(item=>c.available[item.id])?"":" disabled")+'>Checkout '+icon("chevron-right",14)+'</button></div>')+
    (HOSTED.checkout?"":info("Checkout unavailable","The hardware catalog has not been confirmed."))+settingBlock("orders","Order history",c.orders.length?c.orders.slice().reverse().map(orderRow).join(""):'<p class="quietCopy">Your hardware orders and receipts will appear here.</p>')+demoNote;
}
function orderRow(o){
  return '<button class="historyRow receiptLink"'+a("view-order",o.id)+'><span><b>'+esc(o.totals.items.map(p=>p.qty+" × "+p.name).join(", "))+'</b><small>'+buyDate(o.at)+' · '+esc(o.id)+'</small></span><strong>'+money(o.totals.total)+'</strong>'+icon("chevron-right",14)+'</button>';
}
function purchaseLines(t,delivery){
  return '<div class="purchaseLines">'+t.items.map(p=>line(p.qty+" × "+p.name,money(p.price*p.qty))).join("")+line("Subtotal",money(t.subtotal))+line(deliveryMethods[delivery].name+" shipping",money(t.shipping))+line("Tax",money(t.tax))+'<div class="grandTotal"><b>Total</b><strong>'+money(t.total)+'</strong></div></div>';
}
function postalLines(addr){
  return [addr.recipient,addr.street,addr.unit,[addr.city,addr.region,addr.zip].join(" ")].filter(Boolean).map(esc).join("<br>");
}
function checkoutSteps(active){
  return '<ol class="checkoutSteps" aria-label="Checkout progress">'+["Delivery","Payment","Review"].map((label,i)=>'<li '+(i===active?'aria-current="step"':"")+'>'+ (i<active?icon("check",13):'<span>'+(i+1)+'</span>')+label+'</li>').join("")+'</ol>';
}
function checkoutFooter(back,submitLabel){
  return '<div class="checkoutFooter">'+btn("Back",back,"","chevron-left")+'<button class="btn primary" type="submit">'+esc(submitLabel)+'</button></div>';
}
function storeDialog(type,ref){
  const c=commerce(),basket=c.basket,t=orderTotals(basket);
  const result=(title,body,sub="Settings / Billing")=>[title,sub,body,false];
  if(type==="shipping"){
    const addr=basket.address;
    const input=(name,label,def="",attrs="")=>field(label,inp(name,addr[name]||def,'required maxlength="100" '+attrs));
    return result("Delivery details",checkoutSteps(0)+'<form data-form="shipping">'+input("recipient","Recipient",B().profile.name)+input("street","Street address")+
      field("Apartment, suite or unit (optional)",inp("unit",addr.unit||"",'maxlength="60"'))+
      '<div class="shippingFields">'+input("city","City")+field("State",'<select name="region" required>'+opt("",addr.region||"","Select")+usRegions.map(r=>opt(r,addr.region)).join("")+'</select>')+field("ZIP code",inp("zip",addr.zip||"",'required maxlength="10" pattern="[0-9]{5}(-[0-9]{4})?" inputmode="numeric"'))+'</div>'+
      field("Delivery method",'<select name="delivery">'+Object.entries(deliveryMethods).map(([id,m])=>opt(id,basket.delivery,m.name+" · "+m.days+" · "+money(m.price))).join("")+'</select>')+
      '<p class="quietCopy">U.S. delivery only. Enter your delivery address.</p>'+checkoutFooter("shop-back","Continue to payment")+'</form>',"Hardware checkout");
  }
  if(type==="payment")return result("Payment method",checkoutSteps(1)+'<form data-form="checkout-payment">'+info("Secure payment","Review the order, then confirm your payment method with Stripe.")+checkoutFooter("start-checkout","Review order")+'</form>',"Hardware checkout");
  if(type==="order-review"){
    return result("Review order",checkoutSteps(2)+purchaseLines(t,basket.delivery)+'<div class="reviewRow"><span><b>Ship to</b><small>'+postalLines(basket.address)+'</small></span>'+btn("Edit delivery","start-checkout","","","textbtn")+'</div><div class="reviewRow"><span><b>Payment</b><small>'+"Stripe Checkout"+(basket.allowBackup?'<br>Backup if declined: '+esc(cardLabel(c.backup)):"")+'</small></span>'+btn("Edit payment","pay-step","","","textbtn")+'</div>'+demoNote+'<div class="checkoutFooter">'+btn("Back","pay-step")+btn("Continue to payment · "+money(t.total),"place-order",basket.reviewId,"","btn primary")+'</div>',"Hardware checkout");
  }
}
