/* 공통 설정, 데이터 통신, 표시용 함수. 수정은 이 파일과 config.js에서 할 수 있습니다. */
"use strict";
(() => {
  const settings = window.TRAINING_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const txt = (id,value) => { if($(id)) $(id).textContent=String(value??""); };
  const visible = (id,on) => { if($(id)) $(id).hidden=!on; };
  function message(kind,text) {
    const el=$(kind==="error"?"globalError":"globalSuccess");
    if(el) {el.textContent=text||"";el.hidden=!text;}
    else if(text && kind==="error") console.error(text);
  }
  function userError(err) {
    return err?.message ? String(err.message) : (typeof err==="string"?err:"연결 또는 처리 중 오류가 발생했습니다.");
  }
  function client(role) {
    if(!window.supabase?.createClient) throw new Error("Supabase 통신 모듈을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.");
    if(!settings.supabaseUrl || !String(settings.publishableKey).startsWith("sb_publishable_")) throw new Error("config.js의 Supabase URL과 Publishable key를 확인하세요.");
    return window.supabase.createClient(settings.supabaseUrl,settings.publishableKey,{auth:{
      storageKey:"safety-station-"+role+"-v1",
      persistSession:true, autoRefreshToken:true, detectSessionInUrl:false
    }});
  }
  async function check(promise) {
    const {data,error}=await promise;
    if(error) throw error;
    return data;
  }
  async function rpc(db,name,params={}) {return check(db.rpc(name,params));}
  const stageLabels={lobby:"입장 대기",individual:"개인 판단",team:"조별 합의",review:"해설",finished:"훈련 종료"};
  const stageName=stage=>stageLabels[stage]||stage||"대기";
  function remaining(deadline,now=Date.now()) { return deadline?Math.max(0,Math.ceil((Date.parse(deadline)-now)/1000)):null; }
  function timerText(deadline) { const seconds=remaining(deadline); return seconds===null?"": seconds===0?"시간 종료":String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0"); }
  const letter = i => String.fromCharCode(65+Number(i));
  function counts(rows,n) {const out=Array(n).fill(0);for(const r of rows||[]){const i=r.choice_index;if(Number.isInteger(i)&&i>=0&&i<n)out[i]++}return out;}
  function joinUrl(href,code) {const u=new URL("index.html",href);u.searchParams.set("room",code);return u.href;}
  async function copy(text) {
    if(navigator.clipboard?.writeText) {try{await navigator.clipboard.writeText(text);return;}catch{}}
    const el=document.createElement("textarea");el.value=text;el.style.position="fixed";el.style.opacity="0";document.body.append(el);el.select();
    const ok=document.execCommand("copy");el.remove();if(!ok)throw new Error("링크를 선택해 직접 복사해 주세요.");
  }
  function connectStatus(status) {
    const el=$("connectionStatus");if(!el)return;
    el.textContent=status==="SUBSCRIBED"?"실시간 연결":"연결 확인 · 자동 동기화";
    el.classList.toggle("online",status==="SUBSCRIBED");
  }
  function attachBrand() {document.querySelectorAll("[data-brand]").forEach(x=>x.textContent=settings.appName||"안전훈련 스테이션");document.querySelectorAll("[data-org]").forEach(x=>x.textContent=settings.organization||"차량기지");}
  // DB 이벤트에서 새 상태를 요청합니다. 구독이 중단되어도 화면은 주기적으로 확인합니다.
  function subscribe(db,roomId,tables,onChange,onStatus) {
    let ch=db.channel("training-"+roomId+"-"+Math.random().toString(36).slice(2));
    for(const table of tables) ch=ch.on("postgres_changes",{event:"*",schema:"public",table,filter:(table==="training_rooms"?"id":"room_id")+"=eq."+roomId},onChange);
    return ch.subscribe(onStatus);
  }
  window.Training={$,esc,txt,visible,message,userError,client,check,rpc,stageName,remaining,timerText,letter,counts,joinUrl,copy,subscribe,connectStatus,attachBrand};
  attachBrand();
})();
