const assert=require('node:assert/strict');
const fs=require('node:fs');
const cp=require('node:child_process');
const vm=require('node:vm');
const base=cp.execFileSync('git',['show','f5d3e9c0f5126ea364d29248792bd50be12ac8c9:index.html'],{encoding:'utf8'});
const current=fs.readFileSync('index.html','utf8');
let reverted=current
.replace(/  <link rel="manifest" href="manifest.webmanifest">\n[\s\S]*?  <script src="htl-live-panel.js"><\/script>\n/,'')
.replace('window.HTLLiveReminder?.useCompletion(trainingDates);\nconst pushActive = window.HTLLiveReminder?.usePushActive() || false;\n\n','')
.replace('if (!reminderEnabled || pushActive)','if (!reminderEnabled)')
.replace('trainingDates.join("|"), nickname, pushActive]','trainingDates.join("|"), nickname]')
.replace('アプリを開いている間のお知らせです。プッシュ通知の定期配信が確認できた場合は、この画面内のお知らせを一時停止します。','このバージョンはアプリを開いている間だけお知らせします。閉じた状態でのプッシュ通知・メール送信には未対応です。')
.replace(/^ +\{window\.HTLLiveReminder && <window\.HTLLiveReminder\.Panel.*\}\n/m,'');
assert.equal(reverted,base,'only additive notification integration and banner changes allowed');
for(const filename of ['exercise-videos.js','exercise-videos.css','icon.png','trainer-male.png','trainer-female.png']){
 assert.deepEqual(fs.readFileSync(filename),cp.execFileSync('git',['show','f5d3e9c0f5126ea364d29248792bd50be12ac8c9:'+filename],{maxBuffer:4e6}));
}
const config={window:{}};vm.runInNewContext(fs.readFileSync('htl-push-config.js','utf8'),config);
assert.equal(config.window.HTLPushConfig.apiOrigin,'https://htl-reminder-prod-personal.yasuhiro-takeuchi-1968.workers.dev');
assert.equal(new URL(config.window.HTLPushConfig.apiOrigin).protocol,'https:');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest'));
const baseUrl='https://example.invalid/my-training-log/';
assert.equal(new URL(manifest.scope,baseUrl).href,baseUrl);
assert.equal(new URL(manifest.start_url,baseUrl).href,baseUrl+'index.html');
for(const icon of manifest.icons)assert.ok(fs.existsSync(icon.src));
const handlers={},calls=[];
const self={location:{origin:'https://example.invalid'},registration:{scope:baseUrl,showNotification:(title,opts)=>{calls.push(['notify',title,opts]);return Promise.resolve()}},addEventListener:(name,fn)=>handlers[name]=fn};
let windows=[];
const clients={matchAll:async()=>windows,openWindow:async url=>calls.push(['open',url])};
vm.runInNewContext(fs.readFileSync('htl-push-sw.js','utf8'),{self,clients,URL,Set});
(async()=>{
 let task;
 handlers.push({data:{json:()=>({tag:'htl-reminder',body:'dummy',url:'https://evil.invalid/'})},waitUntil:p=>task=p});await task;
 assert.equal(calls[0][2].data.htl,true);
 handlers.notificationclick({notification:{tag:'htl-reminder',data:{htl:true},close(){}},waitUntil:p=>task=p});await task;assert.deepEqual(calls[1],['open',baseUrl+'index.html']);
 windows=[{url:'https://example.invalid/other/',focus:()=>{throw Error('wrong app')}},{url:baseUrl,focus:async()=>calls.push(['focus'])}];
 handlers.notificationclick({notification:{tag:'htl-reminder',data:{htl:true},close(){}},waitUntil:p=>task=p});await task;
 assert.deepEqual(calls[2],['focus']);
 console.log('PASS: exact baseline preservation, dedicated production endpoint, assets, manifest and notification click isolation');
})().catch(e=>{console.error(e);process.exitCode=1});
