/* HTL notifications: UI-only pilot. No network, no notification permission, no record writes. */
(function(root){
  'use strict';
  const DAY=86400000, DAYS=['日','月','火','水','木','金','土'];
  const MESSAGES={both:'今日の記録を確認してみましょう！',training:'今日も自分のペースで体を動かしましょう！',record:'今日のトレーニング記録をお忘れなく。'};
  function jst(ms=Date.now()){const d=new Date(ms+9*3600000);return {date:d.toISOString().slice(0,10),day:d.getUTCDay()};}
  function minute(time){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;const [h,m]=time.split(':').map(Number);return h*60+m;}
  function valid(s){return !!s&&typeof s.enabled==='boolean'&&minute(s.time)!==null&&Number.isInteger(s.days)&&s.days>=1&&s.days<=127&&Object.hasOwn(MESSAGES,s.mode)&&typeof s.suppressCompleted==='boolean'&&(s.skipDate===null||/^\d{4}-\d{2}-\d{2}$/.test(s.skipDate));}
  function defaults(time,mode){return {enabled:false,time:minute(time)!==null?time:'20:00',days:127,mode:Object.hasOwn(MESSAGES,mode)?mode:'both',suppressCompleted:false,skipDate:null};}
  function next(s,{now=Date.now(),completed=false}={}){
    if(!valid(s)||!s.enabled)return null;
    const today=jst(now).date, start=Date.parse(today+'T00:00:00+09:00');
    for(let i=0;i<=7;i++){const t=start+i*DAY+minute(s.time)*60000,p=jst(t);
      if(t>=now&&(s.days&(1<<p.day))&&s.skipDate!==p.date&&!(s.suppressCompleted&&completed&&p.date===today))return p.date+' '+s.time;
    }return null;
  }
  // Only UI preview preferences. Separate from app backup/health data and distinct by edition.
  const key=edition=>'htl_notification_ui_preview_v1_'+edition;
  function read(store,edition,initial){try{const v=JSON.parse(store.getItem(key(edition)));return valid(v)?v:initial}catch{return initial}}
  function save(store,edition,s){if(!valid(s))throw Error('時刻・曜日を確認してください。');store.setItem(key(edition),JSON.stringify(s));return s;}
  const model={jst,minute,valid,defaults,next,read,save,key};
  if(typeof module!=='undefined'&&module.exports){module.exports=model;return;}
  const R=root.React,h=R.createElement;
  const text=(tag,cls,value)=>h(tag,{className:cls},value);
  function Panel({edition,legacyTime,legacyMode,completed,inputClass=''}){
    const [saved,setSaved]=R.useState(()=>read(root.localStorage,edition,defaults(legacyTime,legacyMode)));
    const [draft,setDraft]=R.useState(saved);
    const [notice,setNotice]=R.useState('');
    const [now,setNow]=R.useState(Date.now());
    R.useEffect(()=>{const f=()=>setNow(Date.now());const t=setInterval(f,30000);root.addEventListener('focus',f);return()=>{clearInterval(t);root.removeEventListener('focus',f)}},[]);
    const today=jst(now).date,dirty=JSON.stringify(saved)!==JSON.stringify(draft),nextSlot=next(saved,{now,completed});
    const changed=(k,v)=>{setDraft(s=>({...s,[k]:v}));setNotice('');};
    const persist=(value,message,replaceDraft=true)=>{
      try{const v=save(root.localStorage,edition,value);setSaved(v);if(replaceDraft)setDraft(v);else setDraft(d=>({...d,skipDate:v.skipDate}));setNotice(message);setNow(Date.now());}
      catch(e){setNotice('保存できませんでした。時刻・曜日・端末の保存容量を確認してください。');}
    };
    const toggleDay=i=>{changed('days',draft.days^(1<<i))};
    return h('section',{className:'htl-reminder-ui', 'aria-label':'プッシュ通知設定の画面検証'},
      text('h3','htl-reminder-title','アプリを閉じていても通知'),
      text('p','htl-reminder-note','画面検証モード：実際の通知は送信しません。既存のリマインダーはそのまま使えます。'),
      h('label',{className:'htl-reminder-check'},h('input',{type:'checkbox',checked:draft.enabled,onChange:e=>changed('enabled',e.target.checked)}),'プッシュ通知を使う（検証）'),
      h('fieldset',{disabled:!draft.enabled,className:'htl-reminder-fields'},
        h('label',{className:'htl-reminder-label',htmlFor:'htl-push-time-'+edition},'通知時刻（日本時間）'),
        h('input',{id:'htl-push-time-'+edition,type:'time',value:draft.time,onChange:e=>changed('time',e.target.value),className:'htl-reminder-input '+inputClass}),
        text('p','htl-reminder-label','通知する曜日'),
        h('div',{className:'htl-reminder-days'},DAYS.map((day,i)=>h('button',{key:day,type:'button','aria-pressed':!!(draft.days&(1<<i)),onClick:()=>toggleDay(i),className:'htl-reminder-day'},h('span',{'aria-hidden':true},draft.days&(1<<i)?'✓':'○'),day))),
        h('label',{htmlFor:'htl-push-mode-'+edition,className:'htl-reminder-label'},'通知内容'),
        h('select',{id:'htl-push-mode-'+edition,value:draft.mode,onChange:e=>changed('mode',e.target.value),className:'htl-reminder-input '+inputClass},
          h('option',{value:'both'},'運動・記録の両方'),h('option',{value:'training'},'トレーニングの応援'),h('option',{value:'record'},'記録忘れの確認')),
        h('label',{className:'htl-reminder-check'},h('input',{type:'checkbox',checked:draft.suppressCompleted,onChange:e=>changed('suppressCompleted',e.target.checked)}),'トレーニング記録済みの日は通知しない'),
        text('p','htl-reminder-note','本番では同意した場合だけ当日の完了情報を同期します。今回は通信しません。'),
        draft.suppressCompleted?text('p','htl-reminder-note',completed?'今日の筋トレ記録あり（通知を抑止する判定）':'今日の筋トレ記録なし'):null
      ),
      h('button',{type:'button',className:'htl-reminder-primary',disabled:!dirty||!valid(draft),onClick:()=>persist(draft,'検証用設定を保存しました。')},'設定を保存'),
      h('div',{className:'htl-reminder-status',role:'status'},text('strong','',saved.enabled?'検証用設定：ON':'検証用設定：OFF'),
        saved.enabled?text('p','', '保存済み：'+saved.time+' ／ '+DAYS.filter((_,i)=>saved.days&(1<<i)).join('・')):null,
        text('p','','次回候補：'+(nextSlot||'なし')),
        text('p','htl-reminder-note','実配信：停止（未接続）')),
      h('button',{type:'button',className:'htl-reminder-secondary',disabled:!saved.enabled,onClick:()=>persist({...saved,skipDate:saved.skipDate===today?null:today},saved.skipDate===today?'今日のスキップを解除しました。':'今日の通知をスキップしました。',false)},saved.skipDate===today?'今日のスキップを解除':'今日の通知をスキップ'),
      h('div',{className:'htl-reminder-preview'},text('strong','','通知メッセージ'),text('p','',MESSAGES[draft.mode])),
      h('button',{type:'button',className:'htl-reminder-secondary',disabled:!saved.enabled,onClick:()=>setNotice('表示確認：'+MESSAGES[saved.mode]+'（通知は送信していません）')},'通知文の表示確認（送信なし）'),
      notice?text('p','htl-reminder-feedback',notice):null
    );
  }
  root.HTLReminder={Panel,model};
})(typeof window==='undefined'?globalThis:window);
