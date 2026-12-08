import { readFile } from 'node:fs/promises'
import path from 'node:path'

const root=path.join(process.cwd(),'workspace-ui')
const styles=['styles','components','inbox','operations','overview','presentation','settings','chat','surface']
const scripts=['data','ui','issues','management','workflows','dialogs','connections','savings','onboarding','receipts','chatTitles','chat','motion','overview','settings','commerce','membership','verified','service','billing','app']
const brands={
  Slack:'slack-official.png', Discord:'discord.svg', Homebase:'homebase.png', Toast:'toast.png',
  'Microsoft Teams':'teams.png', Outlook:'outlook.png', iMessage:'imessage.png',
  'Google Drive':'google-drive.svg', 'Google Calendar':'google-calendar.svg',
  'Google Business Profile':'google-business-profile.svg', Gmail:'gmail.svg', YouTube:'youtube.png',
}

async function uri(file:string,mime:string){
  return 'data:'+mime+';base64,'+(await readFile(path.join(root,'assets',file))).toString('base64')
}
async function assemble(){
  const [css,js,logo,icons,logos]=await Promise.all([
    Promise.all(styles.map(s=>readFile(path.join(root,s+'.css'),'utf8'))),
    Promise.all(scripts.map(s=>readFile(path.join(root,s+'.js'),'utf8'))),
    uri('logo.webp','image/webp'),readFile(path.join(root,'assets/icons.json'),'utf8'),
    Promise.all(Object.entries(brands).map(async ([name,file])=>[name,await uri('apps/'+file,file.endsWith('.svg')?'image/svg+xml':'image/png')])),
  ])
  return {css:css.join('\n'),logo,js:'const LOGO='+JSON.stringify(logo)+';\nconst ICONS='+icons+';\nconst APP_LOGOS='+JSON.stringify(Object.fromEntries(logos))+';\n'+js.join('\n')}
}
let bundle:ReturnType<typeof assemble>|undefined
export async function dashboardDocument(model:unknown){
  const {css,logo,js}=await (process.env.NODE_ENV === 'development'
    ? assemble()
    : (bundle??=assemble().catch(e=>{bundle=undefined;throw e})))
  const boot=JSON.stringify(model).replaceAll('<','\\u003c')
  return `<!doctype html><html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Overview | Replova</title><meta name="description" content="Replova operational issue resolution workspace">
<link rel="icon" href="${logo}"><style>${css}</style></head>
<body><a href="#main" class="skip" data-act="skip-main">Skip to content</a><div id="app"></div><dialog id="dialog" aria-labelledby="dlgTitle"></dialog><div id="toast" role="status"></div><span id="announcer" class="sr" aria-live="polite"></span>
<noscript>Enable JavaScript to open this interactive workspace.</noscript><script type="application/json" id="workspace-data">${boot}</script><script>${js}</script></body></html>`
}
