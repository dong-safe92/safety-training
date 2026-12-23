/* 강사 로그인, 훈련 진행, 문제 등록 및 실시간 집계 */
"use strict";
(() => {
  const T=window.Training, {$,esc,txt,visible,message,userError,check,rpc,stageName,remaining,timerText,letter,counts,joinUrl,copy,subscribe,connectStatus}=T;
  let db;
  const state={roomId:null,room:null,questions:[],people:[],answers:[],teamAnswers:[],channel:null,refreshing:false,pending:false,busy:false,editing:null,qrKey:null,generation:0};
  const STORAGE="safety-station-admin-room";
  const stageTimer=()=>{if(!state.room)return;const seconds=remaining(state.room.deadline);txt("roomTimer",seconds===null?stageName(state.room.stage):timerText(state.room.deadline));$("roomTimer").classList.toggle("urgent",seconds!==null&&seconds<=10)};
  const report=e=>{message("error",userError(e));};
  const success=s=>{message("success",s);setTimeout(()=>{if($("globalSuccess")?.textContent===s)message("success","")},3200)};
  function closeRoomConnection(){if(state.channel&&db)db.removeChannel(state.channel);state.channel=null;}
  function getQuestion(){return state.questions.find(q=>q.id===state.room?.current_question_id)||null;}
  function setLogin(on){visible("loginScreen",on);visible("consoleScreen",!on);visible("logoutButton",!on);}
  async function isAdmin(){return await rpc(db,"training_is_admin")===true}
  async function openConsole(){if(!(await isAdmin())){await db.auth.signOut();throw new Error("이 계정에 강사 권한이 등록되어 있지 않습니다.")}setLogin(false);await loadRooms(true)}
  async function loadRooms(autoPick=false) {
    const rooms=await check(db.from("training_rooms").select("id,title,code,stage,created_at").order("created_at",{ascending:false}));
    $("roomPicker").innerHTML='<option value="">훈련방을 선택하세요</option>'+rooms.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.title)+" · "+esc(stageName(r.stage))+" · "+esc(r.code)+"</option>").join("");
    const stored=localStorage.getItem(STORAGE);
    const id=state.roomId || (autoPick?(rooms.find(r=>r.id===stored)?.id||rooms[0]?.id):null);
    if(id&&rooms.some(r=>r.id===id)){$("roomPicker").value=id;if(state.roomId!==id)await selectRoom(id)}
    else if(autoPick){await selectRoom(null)}
  }
  async function selectRoom(id) {
    state.generation++;
    closeRoomConnection();state.roomId=id||null;state.room=null;state.pending=false;state.qrKey=null;
    state.questions=[];state.people=[];state.answers=[];state.teamAnswers=[];state.editing=null;
    visible("questionEditor",false);
    visible("dashboard",false);visible("emptyScreen",true);
    if(!id){localStorage.removeItem(STORAGE);connectStatus("");return;}
    localStorage.setItem(STORAGE,id);$("roomPicker").value=id;
    state.channel=subscribe(db,id,["training_rooms","training_participants","training_answers","training_team_answers"],()=>scheduleRefresh(),connectStatus);
    await refreshRoom();
  }
  let scheduled=null;
  function scheduleRefresh(){clearTimeout(scheduled);scheduled=setTimeout(()=>refreshRoom().catch(report),120)}
  async function refreshRoom() {
    const roomId=state.roomId,gen=state.generation;
    if(!roomId)return;
    if(state.refreshing){state.pending=true;return}
    state.refreshing=true;
    try {
      const room=await check(db.from("training_rooms").select("*").eq("id",roomId).single());
      let answerQuery=db.from("training_answers").select("question_id,participant_id,choice_index").eq("room_id",roomId);
      let teamQuery=db.from("training_team_answers").select("question_id,team_no,choice_index").eq("room_id",roomId);
      if(room.stage!=="finished"){if(room.current_question_id){answerQuery=answerQuery.eq("question_id",room.current_question_id);teamQuery=teamQuery.eq("question_id",room.current_question_id)}}
      const [questions,people,answers,teamAnswers]=await Promise.all([
        check(db.from("training_questions").select("*").eq("room_id",roomId).order("sort_order")),
        check(db.from("training_participants").select("user_id,nickname,team_no,is_leader,joined_at").eq("room_id",roomId).order("joined_at")),
        room.current_question_id||room.stage==="finished"?check(answerQuery):Promise.resolve([]),
        room.current_question_id||room.stage==="finished"?check(teamQuery):Promise.resolve([])
      ]);
      if(gen!==state.generation||roomId!==state.roomId)return;
      Object.assign(state,{room,questions,people,answers,teamAnswers});
      visible("dashboard",true);visible("emptyScreen",false);
      render();
    } finally {
      state.refreshing=false;
      if(state.pending){state.pending=false;if(state.roomId)scheduleRefresh()}
    }
  }
  function render() {
    const room=state.room,q=getQuestion(),lobby=room.stage==="lobby",finished=room.stage==="finished";
    txt("roomTitle",room.title);txt("roomStage",stageName(room.stage));txt("qrStage",stageName(room.stage));
    txt("participantCount",state.people.length);txt("peopleCount",state.people.length+"명");
    const individual=state.answers.filter(a=>a.question_id===q?.id),team=state.teamAnswers.filter(a=>a.question_id===q?.id);
    txt("answerCount",finished?state.answers.length:individual.length);txt("teamAnswerCount",finished?state.teamAnswers.length:team.length);
    txt("questionPosition",q?'현재 문제 '+q.sort_order+' · 등록 '+state.questions.length+'문항':'등록 '+state.questions.length+'문항');
    txt("questionCount",state.questions.length+"문항");
    // QR코드는 로컬 브라우저에서 생성합니다. 외부 QR 생성 서비스로 링크를 보내지 않습니다.
    const url=joinUrl(location.href,room.code);$("joinUrl").value=url;$("openParticipant").href=url;
    txt("joinCode",room.code);
    if(state.qrKey!==url){
      state.qrKey=url;$("qrCode").replaceChildren();
      if(window.QRCode){try{new window.QRCode($("qrCode"),{text:url,width:156,height:156,colorDark:"#102438",colorLight:"#ffffff",correctLevel:window.QRCode.CorrectLevel.M})}
        catch{$("qrCode").innerHTML="<p>QR 생성 오류<br>아래 링크를 이용하세요.</p>"}}
      else $("qrCode").innerHTML="<p>QR 모듈 로드 오류<br>아래 링크를 이용하세요.</p>";
    }
    $("participants").innerHTML=state.people.length?state.people.map(p=>'<div class="people-item"><span>'+esc(p.nickname)+'</span><span>'+ (p.team_no?esc(p.team_no)+"조"+(p.is_leader?" · 대표":""):"미편성")+'</span></div>').join(""):'<p class="muted">아직 입장한 참가자가 없습니다.</p>';
    $("teamsButton").disabled=!lobby||!state.people.length||state.busy;$("teamCount").disabled=!lobby;
    $("announceButton").disabled=finished||state.busy;$("clearAnnouncement").disabled=finished||state.busy;
    txt("currentAnnouncement",room.announcement?"현재 공지: "+room.announcement:"");visible("currentAnnouncement",Boolean(room.announcement));
    visible("editActions",lobby);if(!lobby)visible("questionEditor",false);
    $("questionList").innerHTML=state.questions.length?state.questions.map(x=>'<div class="question-row"><span class="order">'+esc(x.sort_order)+'</span><div><strong>'+esc(x.headline)+'</strong><p>'+esc(x.choices.length)+'개 선택지 · '+esc(x.duration_seconds)+'초 · 정답 '+letter(x.correct_index)+'</p></div>'+(lobby?'<div class="question-actions"><button class="btn secondary" data-edit="'+esc(x.id)+'">수정</button><button class="btn danger" data-delete="'+esc(x.id)+'">삭제</button></div>':"")+'</div>').join(""):'<p class="muted">등록된 문제가 없습니다. 아래 버튼으로 문제를 등록하세요.</p>';
    if(q){
      $("currentQuestion").innerHTML='<p class="question-num">문제 '+esc(q.sort_order)+'</p><h4>'+esc(q.headline)+'</h4><p>'+esc(q.scenario)+'</p>'+(room.stage==="review"||finished?'<div class="feedback"><strong>정답 '+letter(q.correct_index)+' · '+esc(q.choices[q.correct_index])+'</strong>'+esc(q.explanation)+'</div>':"");
      visible("liveVotes",true);$("individualVotes").innerHTML=voteBars(q,individual,room.stage==="review"||finished);$("teamVotes").innerHTML=voteBars(q,team,room.stage==="review"||finished);
    } else {
      visible("liveVotes",false);$("currentQuestion").innerHTML='<h4>'+ (finished?"훈련이 종료되었습니다.":"입장 대기 중")+'</h4><p>'+(finished?"등록 및 참가 현황을 확인하세요.":"문제를 등록하고 참가자 입장 후 훈련을 시작하세요.")+'</p>';
    }
    renderControls();stageTimer();
    visible("resultsPanel",finished);
    if(finished)renderOverall();
  }
  function voteBars(q,rows,reveal) {
    const votes=counts(rows,q.choices.length),total=rows.length;
    return q.choices.map((choice,i)=>'<div class="vote '+(reveal&&i===q.correct_index?"correct":"")+'"><div class="vote-label"><span>'+letter(i)+'. '+esc(choice)+'</span><b>'+votes[i]+'건 · '+(total?Math.round(votes[i]/total*100):0)+'%</b></div><div class="vote-bar"><div class="vote-fill" style="width:'+(total?votes[i]/total*100:0)+'%"></div></div></div>').join("");
  }
  function nextQuestion(){const q=getQuestion();return state.questions.find(x=>x.sort_order>(q?.sort_order||0))}
  function renderControls() {
    const stage=state.room?.stage,disabled=state.busy?"disabled":"";
    const stageBtn=(stage,label,cls="primary",id="",extra="")=>'<button type="button" class="btn '+cls+'" data-stage="'+stage+'" data-question="'+esc(id)+'" '+disabled+' '+extra+'>'+esc(label)+'</button>';
    let out="";
    if(stage==="lobby"){
      const next=nextQuestion();
      out=stageBtn("individual","첫 문제 시작","primary",next?.id||"",(!next||!state.people.length)?"disabled":"")+stageBtn("finished","훈련 종료","secondary");
      if(!next||!state.people.length)out+='<p class="hint">문제 1개 이상과 참가자 1명 이상이 필요합니다.</p>';
    } else if(stage==="individual"){
      const groups=state.people.some(p=>p.is_leader);
      out=(groups?stageBtn("team","조별 합의 시작"): "")+stageBtn("review","해설 공개",groups?"secondary":"primary")+stageBtn("finished","훈련 종료","secondary");
    } else if(stage==="team")out=stageBtn("review","해설 공개")+stageBtn("finished","훈련 종료","secondary");
    else if(stage==="review"){const next=nextQuestion();out=(next?stageBtn("individual","다음 문제 시작","primary",next.id):"")+stageBtn("finished","훈련 종료",next?"secondary":"primary")}
    else if(stage==="finished")out='<p class="notice">종료된 훈련방입니다. 다시 진행하려면 새 훈련방을 개설하세요.</p>';
    $("stageControls").innerHTML=out;
  }
  function renderOverall(){
    $("overallResults").innerHTML=state.questions.length?state.questions.map(q=>{
      const a=state.answers.filter(r=>r.question_id===q.id),team=state.teamAnswers.filter(r=>r.question_id===q.id);
      const n=a.filter(r=>r.choice_index===q.correct_index).length;
      return '<div class="review-row"><b>'+esc(q.sort_order)+'. '+esc(q.headline)+'</b><p>개인 '+a.length+'건 · 정답률 '+(a.length?Math.round(n/a.length*100)+"%":"응답 없음")+' · 조별 '+team.length+'건</p></div>';
    }).join(""):'<p class="muted">집계할 문제가 없습니다.</p>';
  }
  async function action(fn) {
    if(state.busy)return;
    state.busy=true;message("error","");renderControlsIfRoom();
    try{await fn()}catch(e){report(e)}finally{state.busy=false;renderControlsIfRoom()}
  }
  function renderControlsIfRoom(){if(state.room){renderControls();$("teamsButton").disabled=state.busy||state.room.stage!=="lobby"||!state.people.length}}
  function editor(question=null){
    if(state.room?.stage!=="lobby")return;
    state.editing=question?.id||null;
    txt("editorTitle",question?"문제 수정":"새 문제");
    $("qOrder").value=question?.sort_order||Math.max(0,...state.questions.map(x=>x.sort_order))+1;
    $("qDuration").value=question?.duration_seconds||30;
    $("qHeadline").value=question?.headline||"";$("qScenario").value=question?.scenario||"";$("qExplanation").value=question?.explanation||"";
    for(let i=0;i<6;i++)$("choice"+i).value=question?.choices?.[i]||"";
    $("qCorrect").value=String(question?.correct_index??0);
    visible("questionEditor",true);$("questionEditor").scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  $("choiceFields").innerHTML=Array.from({length:6},(_,i)=>'<label for="choice'+i+'">선택지 '+letter(i)+(i>1?" (선택)":"")+'</label><input id="choice'+i+'" maxlength="400" '+(i<2?"required":"")+'>').join("");
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();message("error","");$("loginButton").disabled=true;$("loginButton").textContent="로그인 중";
    try {if(!db)db=T.client("admin");await check(db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value}));$("password").value="";await openConsole()}
    catch(error){report(error);setLogin(true)}
    finally{$("loginButton").disabled=false;$("loginButton").textContent="로그인"}
  });
  $("logoutButton").addEventListener("click",()=>action(async()=>{closeRoomConnection();state.generation++;state.roomId=null;state.room=null;await check(db.auth.signOut());setLogin(true)}));
  $("createRoomForm").addEventListener("submit",e=>{e.preventDefault();action(async()=>{const result=await rpc(db,"training_create_room",{p_title:$("roomName").value.trim()});const room=Array.isArray(result)?result[0]:result;if(!room?.id)throw new Error("방 개설 결과를 확인할 수 없습니다.");await loadRooms(false);await selectRoom(room.id);success("훈련방을 개설했습니다.")})});
  $("roomPicker").addEventListener("change",()=>action(()=>selectRoom($("roomPicker").value)));
  $("copyLink").addEventListener("click",()=>action(async()=>{await copy($("joinUrl").value);success("참가 링크를 복사했습니다.")}));
  $("teamsForm").addEventListener("submit",e=>{e.preventDefault();action(async()=>{const n=Number($("teamCount").value);if(!Number.isInteger(n)||n<1||n>state.people.length)throw new Error("조 수는 참가 인원 이내로 설정하세요.");await rpc(db,"training_set_teams",{p_room_id:state.roomId,p_team_count:n});await refreshRoom();success("조 편성을 완료했습니다.")})});
  $("stageControls").addEventListener("click",e=>{
    const button=e.target.closest("button[data-stage]");if(!button||button.disabled)return;
    const stage=button.dataset.stage;
    if(stage==="finished"&&!confirm("훈련을 종료하면 다시 시작할 수 없습니다. 종료할까요?"))return;
    action(async()=>{await rpc(db,"training_set_stage",{p_room_id:state.roomId,p_stage:stage,p_question_id:button.dataset.question||null});await refreshRoom();await loadRooms(false)})
  });
  $("announceForm").addEventListener("submit",e=>{e.preventDefault();action(async()=>{await rpc(db,"training_set_announcement",{p_room_id:state.roomId,p_message:$("announcementInput").value});$("announcementInput").value="";await refreshRoom();success("추가 정보를 전송했습니다.")})});
  $("clearAnnouncement").addEventListener("click",()=>action(async()=>{await rpc(db,"training_set_announcement",{p_room_id:state.roomId,p_message:""});await refreshRoom()}));
  $("addQuestion").addEventListener("click",()=>editor());
  $("cancelEdit").addEventListener("click",()=>{visible("questionEditor",false);state.editing=null});
  $("questionList").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const q=state.questions.find(x=>x.id===(b.dataset.edit||b.dataset.delete));if(!q)return;if(b.dataset.edit)editor(q);else if(b.dataset.delete&&confirm("이 문제를 삭제할까요?"))action(async()=>{await check(db.from("training_questions").delete().eq("room_id",state.roomId).eq("id",q.id));if(state.editing===q.id){visible("questionEditor",false);state.editing=null}await refreshRoom();success("문제를 삭제했습니다.")})});
  $("questionEditor").addEventListener("submit",e=>{e.preventDefault();action(async()=>{
    const positions=Array.from({length:6},(_,i)=>({i,text:$("choice"+i).value.trim()})).filter(x=>x.text);
    if(positions.length<2)throw new Error("선택지를 2개 이상 입력하세요.");
    const correct=positions.findIndex(x=>x.i===Number($("qCorrect").value));if(correct<0)throw new Error("정답 선택지에 내용을 입력하세요.");
    const item={room_id:state.roomId,sort_order:Number($("qOrder").value),headline:$("qHeadline").value.trim(),scenario:$("qScenario").value.trim(),choices:positions.map(x=>x.text),correct_index:correct,explanation:$("qExplanation").value.trim(),duration_seconds:Number($("qDuration").value)};
    if(state.questions.some(q=>q.sort_order===item.sort_order&&q.id!==state.editing))throw new Error("이미 사용 중인 문제 순서입니다.");
    if(state.editing)await check(db.from("training_questions").update(item).eq("id",state.editing).eq("room_id",state.roomId));
    else await check(db.from("training_questions").insert(item));
    visible("questionEditor",false);state.editing=null;await refreshRoom();success("문제를 저장했습니다.")
  })});
  $("seedQuestions").addEventListener("click",()=>{if(state.questions.length&&!confirm("기존 문제 뒤에 예시 5문항을 추가할까요?"))return;action(async()=>{
    let max=Math.max(0,...state.questions.map(q=>q.sort_order));const values=window.EXAMPLE_QUESTIONS.map((q,i)=>({...q,room_id:state.roomId,sort_order:max+i+1}));await check(db.from("training_questions").insert(values));await refreshRoom();success("예시 5문항을 등록했습니다. 필요에 맞게 수정하세요.")
  })});
  setInterval(stageTimer,300);
  setInterval(()=>{if(state.roomId&&!document.hidden)refreshRoom().catch(report)},6500);
  window.addEventListener("focus",()=>{if(state.roomId)scheduleRefresh()});
  async function init(){try{db=T.client("admin");const info=await check(db.auth.getSession());if(info.session)await openConsole()}catch(e){report(e);setLogin(true)}}
  init();
})();
