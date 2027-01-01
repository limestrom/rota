// Joins the files in worker/ into one program: dist/server/index.js.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {build,transform} from 'esbuild';
import {proofScript} from '../standalone/giris.mjs';
const at=name=>new URL('../worker/'+name,import.meta.url);
const read=name=>readFileSync(at(name),'utf8'),base64=name=>readFileSync(at(name)).toString('base64');
const join=(...names)=>names.map(read).join('\n');
const constant=(name,value)=>'const '+name+' = '+JSON.stringify(value)+';\n';
// Fills the marked places of a page. A missing mark stops the build.
const fill=(name,parts={})=>Object.entries(parts).reduce((html,[mark,text])=>{
  if(!html.includes(mark))throw Error(name+': '+mark+' yok');
  return html.replace(mark,()=>text);
},read(name));
const tokens='<link rel="stylesheet" href="/assets/tokens.css">';
// Only comments and spaces go; names stay as written. Turkish letters must stay readable, because some texts are replaced later.
const small=async(code,loader)=>(await transform(code,{loader,minifyWhitespace:true,charset:'utf8',legalComments:'none',logLevel:'warning'})).code;
// Scripts inside a page stay as written: worker/unified-ui.js marks texts in them, and other quotes would break that.
async function smallPage(html){
  const parts=html.split(/(<script>[\s\S]*?<\/script>|<style>[\s\S]*?<\/style>)/);
  return (await Promise.all(parts.map(async part=>{
    const css=part.match(/^<style>([\s\S]*)<\/style>$/)?.[1];
    return css===undefined?part:'<style>'+(await small(css,'css')).trim()+'</style>';
  }))).join('');
}
// The key of a file's content goes into its address, so browsers keep the file until it really changes.
const assetKeys={};
const addresses=text=>text.replace(/\/assets\/[a-z-]+\.(?:css|js|webp)(?!\?)/g,path=>assetKeys[path]?path+'?v='+assetKeys[path]:path);
const keep=(path,content)=>{assetKeys[path]=createHash('sha256').update(content).digest('hex').slice(0,12);return content;};
const page=async html=>addresses(await smallPage(/<\/head>/i.test(html)?html.replace(/<\/head>/i,tokens+'</head>'):html.replace(/<style\b/i,tokens+'<style')));

const land=JSON.parse(read('turkiye.json'));
const mapClient=fill('map-ui.js',{'/* MAP_DATA */null':JSON.stringify(land)});
const projects=read('work.html').match(/^([\s\S]*)<script>([\s\S]*)<\/script>\s*$/);
const accountClient=fill('account-ui.js',{'/* ACCOUNT_PROOF */':proofScript});
const desk=fill('ui.html',{
  '/* DASHBOARD_MODEL */':read('dashboard-model.js'),
  '/* DASHBOARD_GROUPS_UI */':read('dashboard-groups-ui.js'),
  '/* SETTINGS_WORKSPACE_CLIENT */':accountClient+'\n'+join('settings-workspace.js','preferences-settings.js','catalog-ui.js'),
  '<!-- ACCOUNT_PANEL -->':read('account-panel.html'),
  '/* FLEET_STYLE */':read('fleet-design.css'),
  '<!-- FLEET_LAYOUT -->':read('fleet.html'),
  '/* FLEET_CLIENT */':fill('fleet-ui.js',{'/* FLEET_VIEWS */':read('fleet-views.js')}),
  '/* TRANSFER_DESIGN_STYLE */':read('transfer-design.css'),
  '<!-- REGION_DESIGN -->':'<style>'+read('region-design.css')+'</style>'+read('region-design.html'),
  '<!-- REFERENCE_DASHBOARD -->':read('reference-dashboard.html'),
  '/* REFERENCE_CLIENT */':mapClient+read('reference-dashboard.js'),
  '/* CENTRE_JS */':read('centre.js'),
  '/* CENTRE_STYLE */':read('centre.css'),
  '<!-- LAND -->':read('land.html'),
  '/* TRANSFER_IMPORT_CLIENT */':join('transfer-import-model.js','transfer-workbook.js','transfer-import-ui.js'),
  '/* FIELD_CLIENT */':join('field-model.js','field-ui.js'),
  '/* HANDOVER_CLIENT */':join('handover-model.js','handover-ui.js'),
  '/* CALENDAR_CLIENT */':join('calendars-model.js','calendars-ui.js','region-design.js'),
  '/* CONFIRM_CLIENT */':join('confirmations-model.js','confirmations-ui.js'),
  '/* MONTHLY_CLIENT */':join('monthly-model.js','monthly-ui.js'),
  '/* TRANSFER_CLIENT */':join('transfer-model.js','transfer-ui.js'),
  '<template id="projectTemplate"></template>':'<template id="projectTemplate">'+projects[1]+'</template>',
  '/* PROJECT_SCRIPT */':'function initializeProjects(root){\n'+projects[2]+'\n}'
});
const groups=fill('groups.html',{
  '/* GROUP_LIST_UI */':read('group-list-ui.js'),
  '/* GROUP_FORM_UI */':read('group-form-ui.js'),
  '/* GROUP_FORM_SAVE */':read('group-form-save.js'),
  '<!-- GROUPS_WORKSPACE_LIST -->':read('groups-workspace-list.html'),
  '/* GROUPS_WORKBOOK */':read('transfer-workbook.js'),
  '/* GROUPS_WORKSPACE_CLIENT */':join('groups-workspace-model.js','groups-workspace.js'),
  '/* GROUPS_OPERATIONS_CLIENT */':join('group-plan-copy.js','costs-model.js','sales-model.js','profit-model.js','groups-operations.js','group-costs-ui.js','group-sales-ui.js','group-profit-ui.js')
}).replace(/\$\(/g,'byId(').replace(/\bconst \$=/g,'const byId=');
const pages={
  HTML:desk,
  TEAM_HTML:read('team.html'),
  DOCS_HTML:fill('docs.html',{'/* DOCS_CLIENT */':join('docs-model.js','transfer-workbook.js','docs-files.js')}),
  GROUP_IMPORT_HTML:fill('group-import.html',{'/* GX_CLIENT */':join('docs-model.js','transfer-model.js','transfer-import-model.js','transfer-workbook.js','group-import-model.js')}),
  FINANCE_HTML:fill('finance.html',{'/* FIN_CLIENT */':join('docs-model.js','transfer-model.js','transfer-import-model.js','group-import-model.js','finance-model.js')}),
  GROUP_EXCEL_HTML:fill('group-program-excel.html',{'/* GP_CLIENT */':join('transfer-import-model.js','transfer-workbook.js','group-program-excel.js')}),
  CHECK_HTML:read('check.html'),
  REPORTS_HTML:read('reports.html'),
  SHARE_HTML:read('share.html'),
  PROGRAM_HTML:fill('program.html',{'/* MAP_CLIENT */':mapClient}),
  TODAY_HTML:fill('today.html',{'/* TODAY_MODEL */':read('today-model.js')}),
  MAP_HTML:fill('map.html',{'/* MAP_CLIENT */':mapClient}),
  CONTRACTS_HTML:read('contracts.html'),
  BOOKINGS_HTML:fill('bookings.html',{'/* BOOKINGS_MODEL */':read('bookings-model.js')}),
  REGION_EXCEL_HTML:fill('region-excel.html',{'/* REGION_CLIENT */':join('transfer-model.js','transfer-import-model.js','transfer-workbook.js','region-excel.js')}),
  FEEDBACK_HTML:read('feedback.html'),
  ASSISTANT_HTML:read('assistant.html'),
  PERSONAL_TOOLS_HTML:read('personal-tools.html'),
  INSTALL_HTML:read('mobile-install.html'),
  ACCOUNT_HTML:fill('account.html',{'<!-- ACCOUNT_PANEL -->':read('account-panel.html'),'/* ACCOUNT_CLIENT */':accountClient}),
  OPERATION_HISTORY_HTML:read('operation-history.html'),
  GROUPS_HTML:groups
};

// Nested rules are lowered here so older phones read them too.
const lowered=await build({stdin:{contents:read('design-system.css'),loader:'css'},write:false,charset:'utf8',target:['chrome105','safari15.4','firefox110'],logLevel:'warning'});
const styles=join('map.css','header.css','unified-ui.css','reference-dashboard.css','groups-workspace.css','group-editor-theme.css','shell.css','components.css')+'\n'+lowered.outputFiles[0].text;
const messages='const ROTA_INTERFACE_MESSAGES='+JSON.stringify(JSON.parse(read('interface-messages.json')))+';\n';
// The whole program in another language: a dictionary and the code that applies it, loaded only when that language is chosen.
const words=(file,language)=>'(()=>{const ROTA_WORDS='+JSON.stringify(JSON.parse(read(file)))+',ROTA_WORDS_LANGUAGE='+JSON.stringify(language)+';\n'+read('translate.js')+'})();\n';
const navigation=read('navigation.js'),tabs=navigation.slice(navigation.indexOf('const rotaDashboardTabs'));
const client=messages+tabs+'\n'+join('catalog.js','device-preferences.js','unified-client.js','route-client.js','interface-language.js');

const landscapes=Object.fromEntries(['manzara','manzara-aksam'].map(n=>['/assets/'+n+'.webp',keep('/assets/'+n+'.webp',base64('images/'+n+'.webp'))]));
const tokenStyle=keep('/assets/tokens.css',addresses(await small(read('tokens.css'),'css')));
const unifiedStyle=keep('/assets/unified.css',addresses(await small(styles,'css')));
const unifiedClient=keep('/assets/unified.js',await small(client,'js'));
const wordFiles={};
for(const [path,code] of [['/assets/english.js',words('english-messages.json','en')],['/assets/demo-turkish.js',words('demo-turkish.json','tr')]])wordFiles[path]=keep(path,await small(code,'js'));
const ready=await Promise.all(Object.entries(pages).map(async([name,html])=>constant(name,await page(html))));

const program=[
  constant('MAP_CITIES',land.sehirler.map(c=>[c.ad,...c.digerAdlar])),
  join('server-head.js','demo-data.js','catalog.js','catalog-api.js','transfer-model.js','transfer-import-model.js','transfer-api.js','monthly-model.js','monthly-api.js',
    'confirmations-model.js','confirmations-api.js','calendars-model.js','calendars-api.js','handover-model.js','handover-api.js','field-model.js','field-api.js',
    'team-api.js','docs-model.js','docs-api.js','group-import-model.js','group-import-api.js','finance-model.js','finance-api.js','feedback-api.js','assistant-api.js',
    'personal-tools-api.js','mobile-install.js','operation-history.js','groups-model.js','group-plan-copy.js','groups-api.js','costs-model.js','costs-api.js','sales-model.js','sales-api.js','profit-model.js','profit-api.js','trash.js','check-model.js','check-api.js','today-api.js','map-model.js','map-api.js','share-model.js','share-api.js','report-model.js','report-api.js','fleet-api.js','contracts-api.js','bookings-model.js','bookings-api.js'),
  ...ready,
  constant('ROTA_ASSET_KEYS',assetKeys),
  constant('INSTALL_ICONS',Object.fromEntries([180,192,512].map(n=>['/rota-icon-'+n+'.png',base64('install-icons/'+n+'.png')]))),
  constant('TOKEN_CSS',tokenStyle),constant('UNIFIED_CSS',unifiedStyle),constant('UNIFIED_JS',unifiedClient),constant('ROTA_WORD_FILES',wordFiles),
  constant('ROTA_LANDSCAPES',landscapes),
  constant('ROTA_FONTS',Object.fromEntries(['figtree-latin','figtree-latin-ext'].map(n=>[n,base64('fonts/'+n+'.woff2')]))),
  messages,navigation,join('unified-ui.js','server-tail.js','linked-flight-review.js')
].join('\n');
const out=new URL('../dist/server/',import.meta.url);
mkdirSync(out,{recursive:true});
writeFileSync(new URL('index.js',out),program);
console.log('Derlendi: dist/server/index.js ('+Math.round(Buffer.byteLength(program)/1024)+' KB)');
