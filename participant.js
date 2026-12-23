/* 참가자 입장, 단계별 판단 제출, 조별 합의, 복습 결과 */
"use strict";
(() => {
  const T=window.Training,{$,esc,txt,visible,message,userError,check,rpc,stageName,remaining,timerText,letter,subscribe,connectStatus}=T;
  let db;
  const state={roomId:null,room:null,self:null,question:null,myAnswer:null,teamAnswer:null,results:[],selected:null,selectionKey:"",channel:null,refreshing:false,pending:false,submitting:false,joining:false,generation:0,lastMarkup:""};
  const STORE="safety-station-participant-room";
  const requested=(new URLSearchParams(location.search).get("room")||"").toUpperCase();
  if(/^[0-9A-F]{8}$/.test(requested))$("roomCode").value=requested;
  const report=e=>message("error",userError(e));
  async function getOrCreateIdentity(){
    const data=await check(db.auth.getSession());
    if(data.session?.user)return data.session.user;
    const fresh=await check(db.auth.signInAnonymously());if(!fresh.user)throw new Error("참가 인증을 완료하지 못했습니다.");
    return fresh.user;
  }
  function closeChannel(){if(db&&state.channel)db.removeChannel(state.channel);state.channel=null;}
  async function openRoom(roomId,knownCode){
    state.generation++;closeChannel();state.roomId=roomId;state.room=null;state.self=null;state.question=null;state.selectionKey="";state.selected=null;state.lastMarkup="";
    if(knownCode)localStorage.setItem(STORE,JSON.stringify({id:roomId,code:knownCode}));
    visible("joinScreen",false);visible("roomScreen",true);$("drillScreen").innerHTML='<div class="card waiting"><h2>훈련방 연결 중</h2></div>';
    state.channel=subscribe(db,roomId,["training_rooms","training_participants","training_team_answers"],()=>schedule(),connectStatus);
    await refresh();
  }
  let scheduled=null;
  function schedule(){clearTimeout(scheduled);scheduled=setTimeout(()=>refresh().catch(report),110)}
  async function refresh() {
    const id=state.roomId,gen=state.generation;if(!id)return;
    if(state.refreshing){state.pending=true;return}
    state.refreshing=true;
    try {
      const room=await check(db.from("training_rooms").select("id,code,title,stage,current_question_id,deadline,announcement").eq("id",id).single());
      const session=await check(db.auth.getSession());const uid=session.session?.user?.id;if(!uid)throw new Error("참가 인증이 만료되었습니다. 다시 입장해 주세요.");
      const me=await check(db.from("training_participants").select("user_id,nickname,team_no,is_leader").eq("room_id",id).eq("user_id",uid).single());
      let q=null,mine=null,team=null,results=[];
      if(room.stage==="finished"){results=(await rpc(db,"training_my_results",{p_room_id:id}))||[]}
      else if(room.current_question_id&&room.stage!=="lobby"){
        const reads=[rpc(db,"training_current_question",{p_room_id:id}),check(db.from("training_answers").select("choice_index").eq("room_id",id).eq("question_id",room.current_question_id).eq("participant_id",uid).maybeSingle())];
        reads.push(me.team_no?check(db.from("training_team_answers").select("choice_index").eq("room_id",id).eq("question_id",room.current_question_id).eq("team_no",me.team_no).maybeSingle()):Promise.resolve(null));
        [q,mine,team]=await Promise.all(reads);
        if(!q||q.id!==room.current_question_id){state.pending=true;return}
      }
      if(gen!==state.generation||id!==state.roomId)return;
      const selectionKey=room.stage+":"+(q?.id||"");
      if(selectionKey!==state.selectionKey){state.selectionKey=selectionKey;state.selected=null}
      if(room.stage==="individual"&&mine)state.selected=mine.choice_index;
      if(room.stage==="team"&&team)state.selected=team.choice_index;
      Object.assign(state,{room,self:me,question:q,myAnswer:mine,teamAnswer:team,results});
      localStorage.setItem(STORE,JSON.stringify({id,code:room.code}));
      render();
    }finally{state.refreshing=false;if(state.pending){state.pending=false;if(state.roomId)schedule()}}
  }
  function render(){
    const {room,self,question:q}=state;if(!room||!self)return;
    txt("participantRoomTitle",room.title);txt("participantStage",stageName(room.stage));
    txt("participantIdentity",self.nickname+(self.team_no?" · "+self.team_no+"조"+(self.is_leader?" 대표":""):""));
    visible("announcement",Boolean(room.announcement));txt("announcementText",room.announcement);
    let html="";
    if(room.stage==="lobby"){
      html='<section class="card waiting"><div class="wait-mark" aria-hidden="true">✓</div><h2>훈련에 입장했습니다.</h2><p>강사가 첫 번째 상황을 시작할 때까지 기다려 주세요.'+(self.team_no?'<br>편성 결과: <strong>'+esc(self.team_no)+'조'+(self.is_leader?" 대표":"")+'</strong>':"")+'</p></section>';
    }else if(room.stage==="finished"){
      const result=state.results||[];const correct=result.filter(r=>r.my_choice_index===r.correct_index).length;
      html='<section class="card result-card"><div class="result-score"><div><h2>훈련이 종료되었습니다.</h2><p>'+esc(self.nickname)+'님, 상황별 판단 결과를 확인해 보세요.</p></div><div class="score">'+correct+' / '+result.length+'</div></div>'+(result.length?result.map(r=>resultRow(r)).join(""):'<p class="notice">진행된 문제의 기록이 없습니다.</p>')+'<div class="notice">안전이 확인되지 않은 공간에 임의로 진입하지 않고 현장 대응계획과 전문 구조 인력의 지시에 따르세요.</div></section>';
    }else if(q){
      const review=room.stage==="review",teamStage=room.stage==="team",mine=state.myAnswer?.choice_index,team=state.teamAnswer?.choice_index;
      html='<section class="drill"><article class="scene-block"><div class="scene-picture"><span>가상 사고 현장</span></div><div class="scene-text"><p class="eyebrow">상황 '+esc(q.sort_order)+'</p><h2>현장 상황</h2><p>'+esc(q.scenario)+'</p></div></article><article class="card choice-card"><div class="choice-meta"><span class="pill">'+esc(stageName(room.stage))+'</span>'+(!review?'<span class="timer" id="questionTimer">'+esc(timerText(room.deadline))+'</span>':'')+'</div><h2>'+esc(q.headline)+'</h2>';
      if(review){
        html+='<p class="muted">정답과 해설을 확인하세요.</p><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{disabled:true,correct:i===q.correct_index,mine:i===mine,team:i===team})).join("")+'</div><div class="feedback"><strong>해설</strong>'+esc(q.explanation||"강사의 설명을 확인하세요.")+'</div>';
      }else if(teamStage){
        if(!self.team_no){html+='<p class="notice">조 편성이 되어 있지 않습니다. 진행자의 안내를 기다리세요.</p>'}
        else if(team!==null&&team!==undefined){html+='<div class="notice success">'+esc(self.team_no)+'조 합의안을 제출했습니다: '+letter(team)+'</div><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{disabled:true,selected:i===team})).join("")+'</div>'}
        else if(!self.is_leader){html+='<p class="notice">'+esc(self.team_no)+'조 구성원입니다. 조원과 의견을 나눈 뒤 대표가 합의안을 제출합니다.</p><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{disabled:true})).join("")+'</div>'}
        else html+='<p class="muted">'+esc(self.team_no)+'조 대표입니다. 조원과 의견을 모아 합의안을 제출하세요.</p><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{selected:i===state.selected})).join("")+'</div><button class="btn primary full" data-submit="team" type="button" '+(state.selected===null?"disabled":"")+'>조별 합의안 제출</button>';
      }else{
        if(mine!==null&&mine!==undefined)html+='<div class="notice success">개인 답변을 제출했습니다. 강사의 다음 진행을 기다리세요.</div><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{disabled:true,selected:i===mine})).join("")+'</div>';
        else html+='<p class="muted">가장 적절하다고 생각하는 대응 한 가지를 선택하세요.</p><div class="choices">'+q.choices.map((c,i)=>choiceMarkup(c,i,{selected:i===state.selected})).join("")+'</div><button class="btn primary full" data-submit="individual" type="button" '+(state.selected===null?"disabled":"")+'>답변 제출</button>';
      }
      html+='<p class="hint" id="deadlineNote" hidden>판단 시간이 종료되었습니다. 다음 안내를 기다려 주세요.</p></article></section>';
    }else{html='<div class="card waiting"><h2>현재 상황을 불러오는 중입니다.</h2></div>'}
    // 타이머가 바뀌어도 답변 버튼과 키보드 포커스를 안정적으로 유지합니다.
    const comparable=html.replace(/id="questionTimer">[^<]*/,'id="questionTimer">');
    if(comparable!==state.lastMarkup){$("drillScreen").innerHTML=html;state.lastMarkup=comparable;}
    updateTimer();
  }
  function choiceMarkup(text,i,o={}){
    const classes=["choice",o.selected?"selected":"",o.correct?"correct":"",o.mine?"mine":""].filter(Boolean).join(" ");
    const labels=[o.correct?"정답":"",o.mine?"내 답변":"",o.team?"우리 조 답변":""].filter(Boolean);
    return '<button type="button" class="'+classes+'" data-choice="'+i+'" aria-pressed="'+Boolean(o.selected)+'" '+(o.disabled?"disabled":"")+'><span class="choice-letter">'+letter(i)+'</span><span>'+esc(text)+(labels.length?'<span class="choice-caption">'+esc(labels.join(" · "))+'</span>':"")+'</span></button>';
  }
  function resultRow(r) {
    const good=r.my_choice_index===r.correct_index;
    const choice=r.my_choice_index===null||r.my_choice_index===undefined?"미응답":letter(r.my_choice_index)+". "+r.choices[r.my_choice_index];
    return '<div class="review-row"><b>'+esc(r.sort_order)+'. '+esc(r.headline)+'</b><span class="answer-flag '+(good?"":"miss")+'">'+(good?"정답":"복습")+'</span><p>내 답변: '+esc(choice)+'</p><p>정답: '+letter(r.correct_index)+'. '+esc(r.choices[r.correct_index])+'</p><p>'+esc(r.explanation||"")+'</p></div>';
  }
  function updateTimer(){
    if(!state.room)return;const el=$("questionTimer");if(!el)return;
    const seconds=remaining(state.room.deadline),expired=seconds===0;
    el.textContent=timerText(state.room.deadline);el.classList.toggle("urgent",seconds!==null&&seconds<=10);
    const submit=$("drillScreen").querySelector("button[data-submit]");
    if(submit){submit.disabled=expired||state.selected===null||state.submitting;visible("deadlineNote",expired)}
  }
  $("drillScreen").addEventListener("click",async e=>{
    const choice=e.target.closest("button[data-choice]");if(choice&&!choice.disabled){
      if(state.submitting||remaining(state.room?.deadline)===0)return;
      state.selected=Number(choice.dataset.choice);
      $("drillScreen").querySelectorAll("button[data-choice]").forEach(btn=>{btn.classList.toggle("selected",Number(btn.dataset.choice)===state.selected);btn.setAttribute("aria-pressed",String(Number(btn.dataset.choice)===state.selected))});
      // Reconcile the cached render signature with the selected answer on next sync.
      state.lastMarkup="";updateTimer();return;
    }
    const submit=e.target.closest("button[data-submit]");if(!submit||submit.disabled||state.selected===null||state.submitting)return;
    state.submitting=true;submit.disabled=true;message("error","");
    try{
      const kind=submit.dataset.submit;
      const data=await rpc(db,kind==="team"?"training_submit_team_answer":"training_submit_answer",{p_room_id:state.roomId,p_question_id:state.question.id,p_choice_index:state.selected});
      if(data===false)message("error","이미 제출된 답변이 있습니다.");await refresh();
    }catch(e){report(e);await refresh().catch(()=>{})}
    finally{state.submitting=false;updateTimer()}
  });
  $("joinForm").addEventListener("submit",async e=>{
    e.preventDefault();if(state.joining)return;state.joining=true;message("error","");$("joinButton").disabled=true;$("joinButton").textContent="입장 중";
    try{if(!db)db=T.client("participant");const code=$("roomCode").value.trim().toUpperCase(),nickname=$("nickname").value.trim();if(!/^[A-F0-9]{8}$/.test(code))throw new Error("8자리 훈련방 코드를 확인하세요.");if(!nickname)throw new Error("닉네임을 입력하세요.");await getOrCreateIdentity();const id=await rpc(db,"training_join_room",{p_code:code,p_nickname:nickname});if(!id)throw new Error("훈련방 연결에 실패했습니다.");await openRoom(id,code)}
    catch(e){report(e);closeChannel();state.generation++;state.roomId=null;visible("joinScreen",true);visible("roomScreen",false)}
    finally{state.joining=false;$("joinButton").disabled=false;$("joinButton").textContent="훈련방 입장"}
  });
  $("leaveButton").addEventListener("click",()=>{
    closeChannel();state.generation++;state.roomId=null;state.room=null;state.self=null;state.lastMarkup="";localStorage.removeItem(STORE);visible("joinScreen",true);visible("roomScreen",false);message("error","");
    // 인증은 유지하므로 같은 브라우저에서 동일한 방에 재입장할 수 있습니다.
  });
  setInterval(updateTimer,300);
  setInterval(()=>{if(state.roomId&&!document.hidden)refresh().catch(report)},6500);
  window.addEventListener("focus",()=>{if(state.roomId)schedule()});
  async function init(){
    try{db=T.client("participant");const old=JSON.parse(localStorage.getItem(STORE)||"null");const session=await check(db.auth.getSession());if(old?.id&&session.session&&(!requested||requested===old.code)){await openRoom(old.id,old.code)}}
    catch(e){report(e);closeChannel();state.generation++;state.roomId=null;visible("joinScreen",true);visible("roomScreen",false)}
  }
  init();
})();
