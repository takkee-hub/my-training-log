/* Actual pilot UI is rendered only when the deployment maintainer configures the API origin. */
(function(root){
'use strict';
const R=root.React,h=R.createElement,m=root.HTLReminder.model,bridge=()=>root.HTLPushBridge;
const text=(tag,value,cls)=>h(tag,{className:cls||''},value);
const days=['日','月','火','水','木','金','土'];
const msg={accepted:'配信サービス受付済み（端末で確認）',failed:'送信失敗',expired:'購読失効',pending:'送信処理中',none:'未送信'};
function Live({legacyTime,legacyMode,completed}){
 const [draft,setDraft]=R.useState(()=>m.defaults(legacyTime,legacyMode));
 const [status,setStatus]=R.useState(null),[invite,setInvite]=R.useState(''),[busy,setBusy]=R.useState(false),[feedback,setFeedback]=R.useState(''),[syncState,setSyncState]=R.useState('');
 R.useEffect(()=>{const f=e=>setSyncState(e.detail);root.addEventListener('htl-push-sync-state',f);return()=>root.removeEventListener('htl-push-sync-state',f)},[]);
 const change=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const apply=s=>{setStatus(s);setDraft(d=>({...d,enabled:s.registered,time:String(Math.floor(s.minute/60)).padStart(2,'0')+':'+String(s.minute%60).padStart(2,'0'),days:s.days,mode:s.mode,suppressCompleted:s.suppressCompleted}));};
 // Invoke the function before any await so permission stays in the direct click gesture.
 function run(fn,done,success){if(busy)return;setBusy(true);setFeedback('');let result;try{result=fn()}catch(e){result=Promise.reject(e)}
 Promise.resolve(result).then(s=>{done(s);setFeedback(success)}).catch(e=>setFeedback(e.message||'通知設定に失敗しました。')).finally(()=>setBusy(false));}
 const save=()=>run(()=>bridge().enable({minute:m.minute(draft.time),days:draft.days,mode:draft.mode,suppressCompleted:draft.suppressCompleted},completed),apply,'登録・設定を保存しました。');
 return h('section',{className:'htl-reminder-ui','aria-label':'プッシュ通知設定'},
 text('h3','アプリを閉じていても通知','htl-reminder-title'),
 text('p','通知設定と購読情報を送信します。記録済み抑止を選ぶと当日の記録の有無も送信します。iPhoneではホーム画面から開いてください。','htl-reminder-note'),
 !status?h('div',null,
 h('label',{htmlFor:'htl-invite'},'初回招待コード（登録済みなら空欄）'),
 h('input',{id:'htl-invite',type:'password',autoComplete:'off',value:invite,onChange:e=>setInvite(e.target.value),className:'htl-reminder-input'}),
 h('button',{type:'button',className:'htl-reminder-primary',disabled:busy||!bridge().supported(),onClick:()=>run(()=>bridge().connect(invite),s=>{setInvite('');apply(s)},'接続準備ができました。')},'接続準備'),
 !bridge().supported()?text('p','通知非対応、またはホーム画面からの起動が必要です。','htl-reminder-note'):null
 ):h('div',null,
 h('fieldset',{className:'htl-reminder-fields',disabled:busy},
 h('label',{htmlFor:'htl-live-time'},'通知時刻（日本時間）'),
 h('input',{id:'htl-live-time',type:'time',value:draft.time,onChange:e=>change('time',e.target.value),className:'htl-reminder-input'}),
 text('p','通知する曜日'),
 h('div',{className:'htl-reminder-days'},days.map((d,i)=>h('button',{key:d,type:'button','aria-pressed':!!(draft.days&(1<<i)),className:'htl-reminder-day',onClick:()=>change('days',draft.days^(1<<i))},d))),
 h('label',{htmlFor:'htl-live-mode'},'通知内容'),
 h('select',{id:'htl-live-mode',value:draft.mode,onChange:e=>change('mode',e.target.value),className:'htl-reminder-input'},h('option',{value:'both'},'運動・記録の両方'),h('option',{value:'training'},'トレーニングの応援'),h('option',{value:'record'},'記録忘れの確認')),
 h('label',{className:'htl-reminder-check'},h('input',{type:'checkbox',checked:draft.suppressCompleted,onChange:e=>change('suppressCompleted',e.target.checked)}),'トレーニング記録済みの日は通知しない'),
 text('p','選択時のみ、当日の記録の有無（はい／いいえ）を送信します。オフラインや他端末の未同期記録は反映されません。','htl-reminder-note')),
 h('button',{type:'button',className:'htl-reminder-primary',disabled:busy||!m.valid(draft),onClick:save},'通知を許可して設定を保存'),
 h('div',{className:'htl-reminder-status',role:'status'},text('strong',status.registered?'サーバー：通知登録済み':'サーバー：未登録'),text('p','定期配信：'+(status.recurring?'有効':'停止')),text('p','次回'+(status.recurring?'予定':'候補')+'：'+(status.next||'なし')),text('p',msg[status.result]||'未送信'),status.suppressCompleted?text('p',syncState||'完了同期：'+(bridge().consent()?'有効':'同意未設定（再保存してください）')):null),
 ...[
 ['通知登録を解除',()=>bridge().disable(),!status.registered,apply,'登録を解除しました。'],
 [status.skipped?'今日のスキップを解除':'今日の通知をスキップ',()=>bridge().skip(!status.skipped),!status.registered,setStatus,'更新しました。'],
 ['今すぐ配信テスト',()=>bridge().test(),!status.registered,setStatus,'送信結果を確認してください。'],
 ['送信状態を確認',()=>bridge().status(),false,setStatus,'状態を更新しました。']
 ].map(([label,fn,disabled,done,success])=>h('button',{key:label,type:'button',className:'htl-reminder-secondary',disabled:busy||disabled,onClick:()=>run(fn,done,success)},label))
 ),feedback?text('p',feedback,'htl-reminder-feedback'):null);
}
function useCompletion(trainingDates){
 const signature=trainingDates.join('|');
 R.useEffect(()=>{
  let active=true;
  const sync=()=>{
   const b=bridge();if(!active||!b?.configured||!b.consent())return;
   const day=b.today();b.sync(trainingDates.includes(day),day).then(ok=>{if(active)root.dispatchEvent(new CustomEvent('htl-push-sync-state',{detail:ok?'完了同期：送信済み／変更なし':'完了同期：未確認（通知が届くことがあります）'}))}).catch(()=>{if(active)root.dispatchEvent(new CustomEvent('htl-push-sync-state',{detail:'完了同期：未確認（通知が届くことがあります）'}))});
  };
  sync();root.addEventListener('htl-push-ready',sync);root.addEventListener('focus',sync);document.addEventListener('visibilitychange',sync);const t=setInterval(sync,60000);
  return()=>{active=false;clearInterval(t);root.removeEventListener('htl-push-ready',sync);root.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync)};
 },[signature]);
}
function Panel(props){
 const [live,setLive]=R.useState(()=>!!bridge()?.configured);
 R.useEffect(()=>{const f=()=>setLive(!!bridge()?.configured);root.addEventListener('htl-push-ready',f);f();return()=>root.removeEventListener('htl-push-ready',f)},[]);
 return live?h(Live,props):h('section',{className:'htl-reminder-ui'},text('h3','プッシュ通知','htl-reminder-title'),text('p','通知サービスは準備中です。従来のお知らせは引き続き使えます。','htl-reminder-note'));
}
function usePushActive(){
 const [active,setActive]=R.useState(()=>!!bridge()?.active());
 R.useEffect(()=>{
  let alive=true;
  const receive=e=>{if(alive)setActive(e.detail===true)};
  const refresh=()=>{if(alive)bridge()?.refresh()};
  root.addEventListener('htl-push-active',receive);
  root.addEventListener('htl-push-ready',refresh);
  root.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  refresh();
  return()=>{alive=false;root.removeEventListener('htl-push-active',receive);root.removeEventListener('htl-push-ready',refresh);root.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
 },[]);
 return active;
}
root.HTLLiveReminder={Panel,useCompletion,usePushActive};
})(window);
