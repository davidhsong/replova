import { readFile,mkdir,writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import path from 'node:path'
import { PNG } from 'pngjs'

const digest='6232af78579ed7d4db5cb110b764593e26bde252caf2e7171c724798f14746a3'
const scenes=['overview','menu','drawer','inbox','feedback','issue','activity','chat','history','devices','connections','savings','business','team','automation','privacy','billing','appearance','hardware','checkout']
export async function compareDashboard({context,origin}){
  const file=await readFile(process.env.REPLOVA_APPROVED_REFERENCE)
  assert.equal(createHash('sha256').update(file).digest('hex'),digest)
  const root=path.resolve(process.env.REPLOVA_SCREENSHOTS||'tmp/approved-parity')
  await mkdir(root,{recursive:true})
  const baseline=await context.newPage(),candidate=await context.newPage()
  await baseline.route('**/approved-reference',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:file}))
  await baseline.goto(origin+'/approved-reference')
  await candidate.goto(origin+'/dashboard')
  for(const page of [baseline,candidate]){
    await page.clock.setFixedTime(new Date('2026-12-05T17:40:00Z'))
    await page.mouse.move(0,899)
  }
  const fixture=await baseline.evaluate(()=>{
    const b=createBusiness('Market Street Studio',true),seed=createBusiness('QA fixture')
    b.profile={name:'Workspace owner',email:'owner@example.invalid'}
    b.locs=['Market Street'];b.team=[['Workspace owner','Owner']]
    b.issues=[{...seed.issues[0],id:'c2031621-80aa-4776-8f58-03ebd8160922',loc:b.locs[0],stage:'inspect',title:'Reception wait',
      owner:'Workspace owner',summary:'A customer reported a wait at reception.',draft:'Review reception coverage.',kind:'staff',
      log:[{at:seed.clock,who:'Owner',msg:'Opened the investigation from customer feedback.'}],trail:[],sources:[]}]
    b.devices=[{...seed.devices[0],id:'2e4afff5-74bb-403f-b133-8d2b48b56b00',name:'Welcome desk',loc:b.locs[0]}]
    b.feedback=[{...seed.feedback[0],loc:b.locs[0],device:b.devices[0].id,issues:[b.issues[0].id],body:b.issues[0].summary,at:seed.clock}]
    for(const c of Object.values(b.cons))Object.assign(c,{status:'Unavailable',sources:[],sync:0})
    b.notices=[];b.settings.hourlyRate=null
    b.commerce={plan:'starter',status:'active',primary:'',backup:'',orders:[],changes:[],basket:newBasket(),available:{tap:true,dot:true,bundle:true}}
    // The reference generates four supporting records on read. Materialize them
    // in the shared fixture so the server-backed renderer receives the same data.
    db.business=0;db.businesses=[b];db.location='All locations'
    b.issues[0].sources=records(b.issues[0])
    return b
  })
  const results=[]
  for(const width of [320,390,768,1024,1440])for(const theme of ['dark','light']){
    const dir=path.join(root,width+'-'+theme);await mkdir(dir,{recursive:true})
    for(const page of [baseline,candidate]){
      await page.setViewportSize({width,height:900})
      await page.emulateMedia({reducedMotion:'reduce',colorScheme:theme})
      await page.evaluate(({fixture,theme})=>{
        db.business=0;db.businesses=[structuredClone(fixture)];db.location='All locations';db.theme=theme;db.collapsed=false;
        if(HOSTED)HOSTED.checkout=true;
        clearFilters();ui.chat=false;ui.mobile=false;ui.expanded=false;ui.overviewPeriod='7';ui.modal=null;
        document.querySelector('#dialog')?.close();history.replaceState(null,'','#Overview');readRoute();render();
      },{fixture,theme})
    }
    for(const scene of scenes){
      const buffers=await Promise.all([baseline,candidate].map(async(page,index)=>{
        await page.evaluate(scene=>{
          if(ui.modal)closeDialog(true);
          ui.mobile=false;ui.chat=false;ui.expanded=false;ui.selectedCase='';ui.reading=false;
          const issue=B().issues[0],route={feedback:'Feedback',issue:'Issues/'+issue.id+'/Overview',activity:'Issues/'+issue.id+'/Activity',inbox:'Issues',devices:'Devices',connections:'Integrations',savings:'Savings',
            business:'Settings/business',team:'Settings/team',automation:'Settings/automation',privacy:'Settings/privacy',billing:'Settings/billing',appearance:'Settings/preferences',hardware:'Settings/hardware',checkout:'Settings/hardware'}[scene]||'Overview';
          history.replaceState(null,'','#'+route);readRoute();ui.mobile=scene==='drawer';ui.chat=scene==='chat'||scene==='history';
          if(ui.chat&&!B().chat.length){
            const q='Summarize my business',reply=chatReply(q);
            B().chat.push({thread:'original',location:db.location,id:'visual-turn',q,reply});
          }
          if(scene==='checkout'){B().commerce.basket.tap=1}
          render();
          if(scene==='menu')modal('location');
          if(scene==='chat')document.querySelector('.receipt')?.setAttribute('open','');
          if(scene==='history')modal('chat-history');
          if(scene==='checkout')modal('shipping');
          if(scene==='overview')document.querySelector('.briefDisclosure')?.setAttribute('open','');
          window.scrollTo(0,0);document.activeElement?.blur();
        },scene)
        await page.evaluate(async()=>{await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))})
        return page.screenshot({path:path.join(dir,scene+(index?'-candidate':'-reference')+'.png'),animations:'disabled',caret:'hide'})
      }))
      const [a,b]=buffers.map(buf=>PNG.sync.read(buf))
      let pixels=0,maxChannelDelta=0
      for(let i=0;i<a.data.length;i+=4){
        if(a.data.readUInt32BE(i)===b.data.readUInt32BE(i))continue
        pixels++
        for(let channel=0;channel<3;channel++)maxChannelDelta=Math.max(maxChannelDelta,Math.abs(a.data[i+channel]-b.data[i+channel]))
      }
      results.push({width,theme,scene,pixels,maxChannelDelta})
    }
  }
  await writeFile(path.join(root,'differences.json'),JSON.stringify(results,null,2))
  console.log('Visual comparison',results.length,'pairs,',results.filter(r=>!r.pixels).length,'pixel-identical.',root)
  const timings=[]
  for(const motion of ['no-preference','reduce']){
    for(const [name,page] of [['reference',baseline],['candidate',candidate]]){
      await page.emulateMedia({reducedMotion:motion})
      const sample=await page.evaluate(()=>{
        if(ui.modal)closeDialog(true);ui.chat=false;render();
        handleAction('chat','');
        return document.getAnimations().map(a=>{const t=a.effect.getTiming();return {duration:t.duration,easing:t.easing,keyframes:a.effect.getKeyframes().map(k=>k.easing)}})
      })
      timings.push({motion,name,sample})
    }
  }
  await writeFile(path.join(root,'motion.json'),JSON.stringify(timings,null,2))
  await baseline.close();await candidate.close()
}
