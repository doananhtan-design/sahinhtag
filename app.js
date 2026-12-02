/* SA HÌNH AI — full browser/PWA port of the Python central loop + B01..B13 + KT + THKC. */
const DEPLOY_VERSION='V3.2.3';
const COURSE_DEFS={
 b01:{announce:1,start:111,name:'Bài 01: Xuất phát',limit:20},
 b02:{announce:2,start:21,backupStart:202,check:22,name:'Bài 02: Dừng xe nhường đường',limit:120,areaMin:1781,areaMax:6781},
 b03:{announce:3,start:31,backupStart:203,check:32,name:'Bài 03: Dừng và khởi hành xe trên dốc',limit:30,areaMin:2049,areaMax:7049,delayClose:20},
 b04:{announce:4,start:41,backupStart:204,end:42,name:'Bài 04: Qua vệt bánh xe và đường vòng vuông góc',limit:120},
 b05:{announce:5,start:51,backupStart:205,name:'Bài 05: Qua ngã tư có tín hiệu điều khiển giao thông',limit:20},
 b06:{announce:6,start:61,backupStart:206,end:62,name:'Bài 06: Đường vòng quanh co',limit:120},
 b07:{announce:7,start:71,backupStart:207,name:'Bài 07: Qua ngã tư có tín hiệu điều khiển giao thông',limit:20},
 b08:{announce:8,start:81,backupStart:208,check:82,name:'Bài 08: Ghép xe dọc vào nơi đỗ',limit:120},
 b09:{announce:9,start:91,backupStart:209,name:'Bài 09: Qua ngã tư có tín hiệu điều khiển giao thông',limit:20},
 b10:{announce:10,start:101,backupStart:210,check:102,name:'Bài 10: Dừng xe nơi đường sắt giao nhau',limit:120,areaMin:12000,areaMax:18000},
 b11:{announce:11,start:112,backupStart:211,end:113,name:'Bài 11: Thay đổi số trên đường thẳng',limit:120,distanceMeters:50},
 b12:{announce:12,start:121,backupStart:212,check:123,name:'Bài 12: Ghép xe ngang vào nơi đỗ',limit:120},
 b13:{announce:13,start:131,backupStart:213,name:'Bài 13: Qua ngã tư có tín hiệu điều khiển giao thông',limit:20},
 KT:{announce:14,start:141,backupStart:214,name:'Kết thúc bài thi',limit:999}
};
const ORDER=Object.keys(COURSE_DEFS);
const STABLE_MS=1800,DISTANCE_THRESHOLD=4,AREA_THRESHOLD=0,ALPHA=.7;
// B02/B03/B10: giảm ngưỡng ổn định riêng, không thay đổi các bài khác.
function getPositionTagStability(courseKey){
  if(isPositionRuleCourse(courseKey)){
    return {stableMs:500,centerMove:10,areaDelta:350};
  }
  return {stableMs:STABLE_MS,centerMove:DISTANCE_THRESHOLD,areaDelta:AREA_THRESHOLD};
}
const STOP_WINDOW_MS=1900,STOP_MAX_CENTER_SPAN=9,STOP_MAX_AREA_VARIATION=.045,STOP_MIN_SAMPLES=15,STOP_MAX_GAP_MS=260;
const $=id=>document.getElementById(id);
const set=(id,v)=>{const e=$(id);if(e)e.textContent=v};
const now=()=>performance.now();

function hideSecondaryTimer(){
  const box=$('secondaryTimerBox');
  if(box) box.classList.add('hidden');
}
function showSecondaryTimer(label,remainingMs,hint='') {
  const box=$('secondaryTimerBox');
  if(!box) return;
  const remain=Math.max(0,Number(remainingMs)||0);
  const totalSec=Math.max(0,Math.ceil(remain/1000));
  set('secondaryTimerLabel',label||'THỜI GIAN PHỤ');
  set('secondaryTimerValue',`${totalSec}s`);
  set('secondaryTimerHint',hint||'');
  box.classList.remove('hidden');
  box.classList.toggle('danger',totalSec<=10 && totalSec>0);
  box.classList.toggle('expired',totalSec===0);
}

let video,workCanvas,workCtx,overlay,overlayCtx,adapter;
let engine=null,raf=0,processing=false;
let total18Ticker=0;
let nearestHeld=null;
let nearestSwitchAt=0;
const NEAREST_SWITCH_HOLD_MS=0; // Luon xu ly TAG gan nhat trong frame hien tai.

function renderTotal18Timer(engineRef){
  if(!engineRef||!engineRef.total18StartAt||!engineRef.total18DeadlineAt) return;
  const nowMs=performance.now();
  const remain=Math.max(0,engineRef.total18DeadlineAt-nowMs);
  const totalSec=Math.max(0,Math.ceil(remain/1000));
  const mm=Math.floor(totalSec/60);
  const ss=totalSec%60;
  const display=`${mm}:${String(ss).padStart(2,'0')}`;
  set('totalTimer',display);
  set('totalTimerBig',display);
}
function stopTotal18Ticker(){
  if(total18Ticker){clearInterval(total18Ticker);total18Ticker=0;}
}
function startTotal18Ticker(engineRef){
  stopTotal18Ticker();
  renderTotal18Timer(engineRef);
  total18Ticker=setInterval(()=>{
    if(!engineRef || engineRef!==engine || engineRef.result!=='RUNNING'){
      stopTotal18Ticker();
      return;
    }
    renderTotal18Timer(engineRef);
  },200);
}

// KET NOI DUY NHAT VOI GOOGLE SHEET: dang nhap giao vien.
// Am thanh chay truc tiep tu thu muc PWA, khong qua Google Drive/GAS.
const SAHINH_API_URL = String(window.SAHINH_API_URL || '').trim();
let activeExamMode='practice', selectedCandidate=null, activeOfficialExamId=null, officialExamLocked=false;
const audioMem = new Map();
const criticalAudioMem = new Map();
let audioUnlocked = false;
let activeAudio = null;
let criticalAudio = null;
let audioPlaySeq = 0;
let criticalAudioSeq = 0;
let audioQueue=Promise.resolve();
const audioRecent=new Map(),audioPending=new Set();
function enqueueAudio(task,key){if(key&&audioPending.has(key))return Promise.resolve(true);if(key&&(Date.now()-(audioRecent.get(key)||0)<350))return Promise.resolve(true);if(key)audioPending.add(key);const run=audioQueue.then(async()=>{const result=await task();if(key&&result)audioRecent.set(key,Date.now());return result;}).finally(()=>{if(key)audioPending.delete(key);});audioQueue=run.catch(err=>{console.warn("Audio queue error",err);return false;});return run;}
function waitForAudioEnd(a,timeoutMs=20000){if(!a||a.ended||a.paused)return Promise.resolve(true);return new Promise(resolve=>{let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(timer);a.removeEventListener("ended",onEnd);a.removeEventListener("error",onErr);resolve(v);};const onEnd=()=>finish(true),onErr=()=>finish(false),timer=setTimeout(()=>finish(false),timeoutMs);a.addEventListener("ended",onEnd,{once:true});a.addEventListener("error",onErr,{once:true});});}
const AUDIO_COURSE_DIR = {b01:'b01',b02:'b02',b03:'b03',b04:'b04',b05:'b05',b06:'b06',b07:'b07',b08:'b08',b09:'b09',b10:'b10',b11:'b11',b12:'b12',b13:'b13',kt:'KT',thkc:'THKC'};

function localAudioPath(course,file){
  const c=String(course||'').toLowerCase();
  const dir=AUDIO_COURSE_DIR[c] || (c==='thkc'?'THKC':null);
  if(!dir) return null;
  let name=String(file||'').trim();
  if(!name) return null;
  // THKC dung file rieng.
  if(c==='thkc') name='THKC.mp3';
  const p=`./audio/${dir}/${name}`;
  return p;
}
async function unlockAudio(){
  if(audioUnlocked) return true;
  const files=['doilenh.mp3','baobai.mp3','batdau.mp3','qua30s.mp3'];
  let ok=true;
  for(const f of files){
    const src=`./audio/b01/${f}`;
    try{
      let a=audioMem.get(src);
      if(!a){a=new Audio();a.preload='auto';a.src=src;a.playsInline=true;audioMem.set(src,a);}
      a.muted=true;
      await a.play();
      a.pause();
      a.currentTime=0;
      a.muted=false;
    }catch(e){
      ok=false;
      reportAudioError(src,e,'Không mở được file MP3 khi khởi tạo');
    }
  }
  // Prime cac file DUNG XE cua B08/B12 ngay sau thao tac bam BAT DAU.
  // Hai file nay khong bat buoc de mo phien; neu co trong thu muc audio thi
  // se duoc nap truoc de tranh loi autoplay/cache lan dau khi TAG 82/123 xuat hien.
  for(const [course,file] of [['b08','dungxe.mp3'],['b12','dungxe.mp3']]){
    try{ await primeLocalAudio(course,file); }catch(e){
      reportAudioError(localAudioPath(course,file),e,'Prime B08/B12 DUNG XE that bai — se thu lai khi TAG xuat hien');
    }
  }
  audioUnlocked=ok;
  return ok;
}
async function primeLocalAudio(course,file){
  const src=localAudioPath(course,file);
  if(!src) throw new Error('INVALID_AUDIO_PATH');
  let a=audioMem.get(src);
  if(!a){
    a=new Audio();
    a.preload='auto';
    a.playsInline=true;
    a.src=src;
    audioMem.set(src,a);
  }
  a.load();
  await new Promise((resolve,reject)=>{
    if(a.readyState>=2){resolve();return;}
    let done=false;
    const finish=(err)=>{if(done)return;done=true;a.removeEventListener('canplay',onCan);a.removeEventListener('loadeddata',onCan);a.removeEventListener('error',onErr);if(err)reject(err);else resolve();};
    const onCan=()=>finish();
    const onErr=(e)=>finish(e?.error||new Error(a.error?.message||'MEDIA_ERROR'));
    a.addEventListener('canplay',onCan,{once:true});
    a.addEventListener('loadeddata',onCan,{once:true});
    a.addEventListener('error',onErr,{once:true});
    setTimeout(()=>finish(new Error('AUDIO_LOAD_TIMEOUT')),5000);
  });
  const oldMuted=a.muted;
  try{
    a.muted=true;
    await a.play();
    a.pause();
    a.currentTime=0;
  } finally {
    a.muted=oldMuted;
  }
  return true;
}
function preloadLocalAudio(){
  const list=[];
  for(const c of Object.keys(AUDIO_COURSE_DIR)){
    if(c==='thkc') continue;
    const dir=AUDIO_COURSE_DIR[c];
    for(const f of ['baobai.mp3','batdau.mp3','batdau.mp3','dung.mp3','chuaden.mp3','quavitri.mp3','dungxe.mp3','tutdoc.mp3','quagio.mp3','quatg1.mp3','quatg30.mp3','thieutoc.mp3','tunv.mp3','doilenh.mp3']) list.push(`./audio/${dir}/${f}`);
    if(c==='b01'){
      list.push('./audio/b01/qua30s.mp3');
    }
  }
  list.push('./audio/THKC/THKC.mp3','./audio/THKC/saiquytrinh.mp3','./audio/KT/hoanthanh.mp3','./audio/quatong.mp3','./audio/thitruot.mp3');
  [...new Set(list)].forEach(src=>{const a=new Audio();a.preload='auto';a.src=src;});
}
function reportAudioError(src, err, note=''){
  const code = err?.name || 'AudioError';
  const msg = `❌ LỖI ÂM THANH: ${src} — ${code}${note ? ` — ${note}` : ''}`;
  console.error(msg, err || '');
  try{
    set('status', msg);
    set('alert', msg);
    event('AUDIO_ERROR',{src,code,note});
  }catch(_){}
}
async function playDirectNow(course,file){
  let src=localAudioPath(course,file);
  if(file==='hoanthanh.mp3') src='./audio/KT/hoanthanh.mp3';
  if(file==='THKC.mp3') src='./audio/THKC/THKC.mp3';
  if(!src){
    reportAudioError(`./audio/${course}/${file}`, null, 'Sai đường dẫn hoặc chưa cấu hình thư mục audio');
    return false;
  }

  const seq=++audioPlaySeq;
  try{
    let a=audioMem.get(src);
    if(!a || a.error || a.networkState===HTMLMediaElement.NETWORK_NO_SOURCE){
      a=new Audio();
      a.preload='auto';
      a.playsInline=true;
      a.src=src;
      audioMem.set(src,a);
    }
    if(a.readyState===0 || a.error || a.networkState===HTMLMediaElement.NETWORK_NO_SOURCE){
      try{ a.load(); }catch(_){}
    }

    if(activeAudio && activeAudio!==a){
      // Không để audio thường chen ngang thông báo DỪNG XE ưu tiên của TAG 82/123.
      if(criticalAudio && activeAudio===criticalAudio && !criticalAudio.ended){
        event('AUDIO_PLAY_DEFERRED_FOR_CRITICAL',{requested:src,critical:criticalAudio.src});
        return false;
      }
      try{activeAudio.pause();activeAudio.currentTime=0;}catch(_){}
    }

    activeAudio=a;
    a.currentTime=0;
    a.muted=false;

    // Chờ MP3 thực sự sẵn sàng trước khi play, tránh Android gọi play()
    // ngay sau load() rồi bỏ âm thanh ngắn như dungxe.mp3.
    if(a.readyState<2){
      await new Promise((resolve,reject)=>{
        let done=false;
        const cleanup=()=>{
          a.removeEventListener('canplay',onCan);
          a.removeEventListener('loadeddata',onCan);
          a.removeEventListener('error',onErr);
          clearTimeout(timer);
        };
        const finish=(err)=>{
          if(done)return;
          done=true;
          cleanup();
          err?reject(err):resolve();
        };
        const onCan=()=>finish();
        const onErr=()=>finish(a.error||new Error('MEDIA_ERROR'));
        const timer=setTimeout(()=>finish(new Error('AUDIO_READY_TIMEOUT')),4000);
        a.addEventListener('canplay',onCan,{once:true});
        a.addEventListener('loadeddata',onCan,{once:true});
        a.addEventListener('error',onErr,{once:true});
      });
    }

    await a.play();

    if(seq!==audioPlaySeq){
      try{a.pause();a.currentTime=0;}catch(_){}
      return false;
    }

    set('status', `🔊 ĐANG PHÁT: ${src}`);
    return true;
  }catch(e){
    if(seq===audioPlaySeq){
      reportAudioError(src,e,`Kiểm tra file MP3/duong dan. readyState=${a?.readyState||0}, networkState=${a?.networkState||0}, mediaError=${a?.error?.code||0}`);
    }
    return false;
  }
}
async function playDirect(course,file){const key=`${String(course).toLowerCase()}/${String(file).toLowerCase()}`;return enqueueAudio(async()=>{const ok=await playDirectNow(course,file);if(ok){const src=file==='hoanthanh.mp3'?'./audio/KT/hoanthanh.mp3':localAudioPath(course,file);await waitForAudioEnd(src?audioMem.get(src):null);}return ok;},key);}
function play(course,file){return playDirect(course,file);}
async function playAndWait(course,file){
  const ok=await playDirect(course,file);
  if(!ok)return false;
  let src=localAudioPath(course,file);
  if(file==='hoanthanh.mp3')src='./audio/KT/hoanthanh.mp3';
  if(!src)return true;
  const a=audioMem.get(src);
  if(!a || a.ended)return true;
  return await new Promise(resolve=>{
    let done=false;
    let timer=0;
    const finish=(result)=>{
      if(done)return;
      done=true;
      clearTimeout(timer);
      a.removeEventListener('ended',onEnded);
      a.removeEventListener('error',onError);
      resolve(result);
    };
    const onEnded=()=>finish(true);
    const onError=()=>finish(false);
    a.addEventListener('ended',onEnded,{once:true});
    a.addEventListener('error',onError,{once:true});
    timer=setTimeout(()=>finish(true),15000);
  });
}

async function playCriticalDirectNow(course,file){
  let src=localAudioPath(course,file);
  if(!src){
    reportAudioError(`./audio/${course}/${file}`,null,'Sai đường dẫn audio ưu tiên');
    return false;
  }
  const priorityCourse=String(course||'').toLowerCase();
  // B08 đã ổn định với luồng criticalAudioMem. B12 dùng chính Audio element
  // đã được prime/unlock trong audioMem để tránh Android chặn Audio mới.
  const mem=(priorityCourse==='b12')?audioMem:criticalAudioMem;
  const seq=++criticalAudioSeq;
  try{
    let a=mem.get(src);
    if(!a || a.error || a.networkState===HTMLMediaElement.NETWORK_NO_SOURCE){
      a=new Audio();
      a.preload='auto';
      a.playsInline=true;
      a.src=src;
      mem.set(src,a);
    }
    if(priorityCourse!=='b12' && criticalAudio && criticalAudio!==a){
      try{criticalAudio.pause();criticalAudio.currentTime=0;}catch(_){ }
    }
    // TAG 82/123 audio is priority: stop any course audio still playing first.
    if(activeAudio && activeAudio!==a){
      try{activeAudio.pause();activeAudio.currentTime=0;}catch(_){ }
    }
    activeAudio=a;
    criticalAudio=a;
    try{a.pause();a.currentTime=0;}catch(_){ }
    a.muted=false;
    if(a.readyState<2){
      try{a.load();}catch(_){ }
      await new Promise((resolve,reject)=>{
        let done=false;
        const cleanup=()=>{
          a.removeEventListener('canplay',onCan);a.removeEventListener('loadeddata',onCan);a.removeEventListener('error',onErr);clearTimeout(timer);
        };
        const finish=(err)=>{if(done)return;done=true;cleanup();err?reject(err):resolve();};
        const onCan=()=>finish();
        const onErr=()=>finish(a.error||new Error('MEDIA_ERROR'));
        const timer=setTimeout(()=>finish(new Error('AUDIO_READY_TIMEOUT')),4000);
        a.addEventListener('canplay',onCan,{once:true});
        a.addEventListener('loadeddata',onCan,{once:true});
        a.addEventListener('error',onErr,{once:true});
      });
    }
    await a.play();
    if(seq!==criticalAudioSeq){try{a.pause();a.currentTime=0;}catch(_){ }return false;}
    set('status',`🔊 ƯU TIÊN TAG ${priorityCourse==='b12'?'123':'82'} — DUNGXE: ${src}`);
    event('AUDIO_CRITICAL_PLAY',{src,course,file,ok:true,mem:priorityCourse==='b12'?'audioMem':'criticalAudioMem'});
    return true;
  }catch(e){
    if(criticalAudio===mem.get(src)) criticalAudio=null;
    if(seq===criticalAudioSeq) reportAudioError(src,e,`Audio ưu tiên TAG kiểm tra. readyState=${mem.get(src)?.readyState||0}, networkState=${mem.get(src)?.networkState||0}, mediaError=${mem.get(src)?.error?.code||0}`);
    return false;
  }
}
async function playCriticalDirect(course,file){const key=`critical:${String(course).toLowerCase()}/${String(file).toLowerCase()}`;return enqueueAudio(async()=>{const ok=await playCriticalDirectNow(course,file);if(ok){const src=localAudioPath(course,file);const mem=String(course).toLowerCase()==='b12'?audioMem:criticalAudioMem;await waitForAudioEnd(src?mem.get(src):null);}return ok;},key);}
async function playWithDungXeFallback(course){
  const primaryCourse=String(course||'').toLowerCase();
  const primarySrc=localAudioPath(primaryCourse,'dungxe.mp3');
  const ok=await playCriticalDirect(primaryCourse,'dungxe.mp3');
  if(ok) return true;

  // Fallback theo yeu cau: neu DUNGXE cua B08/B12 khong phat duoc,
  // dung file dungxe.mp3 cua B03. Chi ap dung cho B08/B12.
  if(primaryCourse==='b08'||primaryCourse==='b12'){
    const fallbackSrc=localAudioPath('b03','dungxe.mp3');
    if(fallbackSrc && fallbackSrc!==primarySrc){
      event('AUDIO_FALLBACK_ATTEMPT',{
        course:primaryCourse,
        requested:'dungxe.mp3',
        primaryPath:primarySrc,
        fallbackPath:fallbackSrc
      });
      const fallbackOk=await playCriticalDirect('b03','dungxe.mp3');
      if(fallbackOk){
        set('status',`${primaryCourse.toUpperCase()} — DUNGXE: dùng dự phòng audio/b03/dungxe.mp3`);
        event('AUDIO_FALLBACK_USED',{
          course:primaryCourse,
          requested:'dungxe.mp3',
          primaryPath:primarySrc,
          fallbackPath:fallbackSrc,
          ok:true
        });
        return true;
      }
    }
  }
  return false;
}
async function playSharedAudioNow(file){
  const src=`./audio/${String(file||'').trim()}`;
  if(!file){reportAudioError('./audio/<empty>',null,'Thiếu tên file audio dùng chung');return false;}
  try{
    let a=audioMem.get(src);
    if(!a){a=new Audio();a.preload='auto';a.playsInline=true;a.src=src;audioMem.set(src,a);}
    if(activeAudio&&activeAudio!==a){try{activeAudio.pause();activeAudio.currentTime=0;}catch(_){} }
    activeAudio=a;a.currentTime=0;a.muted=false;await a.play();
    set('status',`🔊 ĐANG PHÁT: ${src}`);return true;
  }catch(e){reportAudioError(src,e,'Kiểm tra file MP3 và đường dẫn trong thư mục audio/');return false;}
}

async function playSharedAudio(file){return enqueueAudio(async()=>{const ok=await playSharedAudioNow(file);if(ok)await waitForAudioEnd(audioMem.get(`./audio/${String(file||'').trim()}`));return ok;},`shared:${String(file||'').toLowerCase()}`);}
async function playErrorSequence(course,primary,text=''){
  // Phát âm thanh lỗi chính hoàn tất rồi mới phát THI TRƯỢT.
  const src=localAudioPath(course,primary);
  const seqBefore=audioPlaySeq;
  const ok=await playDirect(course,primary,text);
  if(!ok)return false;
  const a=src?audioMem.get(src):null;
  if(a && !a.ended){
    await new Promise(resolve=>{
      let settled=false;
      const finish=()=>{
        if(settled)return;
        settled=true;
        a.removeEventListener('ended',finish);
        a.removeEventListener('error',finish);
        resolve();
      };
      a.addEventListener('ended',finish,{once:true});
      a.addEventListener('error',finish,{once:true});
      const watchdog=setInterval(()=>{
        if(settled){clearInterval(watchdog);return;}
        if(audioPlaySeq!==seqBefore+1){clearInterval(watchdog);finish();}
      },100);
    });
  }
  if(audioPlaySeq!==seqBefore+1)return false;
  return playSharedAudio('thitruot.mp3');
}
async function apiPost(body){
  if(!SAHINH_API_URL) throw Error('Chua cau hinh URL Google Apps Script de dang nhap giao vien');
  const r=await fetch(SAHINH_API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});
  if(!r.ok) throw Error('API HTTP '+r.status);
  return await r.json();
}
let officialProgressTicker=0, officialHardDeadline=0;
let officialPenaltyRuleState=null;
const officialMinus5Spoken=new Set();
const OFFICIAL_PENALTY_RULE_KEYS={POS_B02_QUA_VI_TRI:'POS_B02_QUA_VI_TRI',POS_B02_CHUA_DEN:'POS_B02_CHUA_DEN',POS_B03_CHUA_DEN:'POS_B03_CHUA_DEN',POS_B10_QUA_VI_TRI:'POS_B10_QUA_VI_TRI',POS_B10_CHUA_DEN:'POS_B10_CHUA_DEN',SPEED_B11_LOW:'SPEED_B11_LOW',TIMEOUT_B04:'TIMEOUT_B04',TIMEOUT_B06:'TIMEOUT_B06',TIMEOUT_B08:'TIMEOUT_B08',TIMEOUT_B12:'TIMEOUT_B12'};
function officialPenaltyRuleKey(type,data={}){const c=String(data.course||'').toLowerCase(),r=String(data.result||'').toUpperCase();if(type==='POSITION_COMPARE'){if(c==='b02'&&r==='QUA_VI_TRI')return 'POS_B02_QUA_VI_TRI';if(c==='b02'&&r==='CHUA_DEN')return 'POS_B02_CHUA_DEN';if(c==='b03'&&r==='CHUA_DEN')return 'POS_B03_CHUA_DEN';if(c==='b10'&&r==='QUA_VI_TRI')return 'POS_B10_QUA_VI_TRI';if(c==='b10'&&r==='CHUA_DEN')return 'POS_B10_CHUA_DEN';}if(type==='SPEED_RESULT'&&c==='b11')return 'SPEED_B11_LOW';if(['TIMED_WARNING_ONLY','POSITION_RULE_120S_TIMEOUT','COURSE_COMPLETED'].includes(type)){if(c==='b04')return 'TIMEOUT_B04';if(c==='b06')return 'TIMEOUT_B06';if(c==='b08')return 'TIMEOUT_B08';if(c==='b12')return 'TIMEOUT_B12';}return '';}
async function loadOfficialPenaltyRuleState(){const r=await apiPost({action:'getexampenaltyrules',token:window.currentTeacher?.token}),d=r.data||r;if(!(r.success===true||r.ok===true)||d.ok===false)throw Error(d.message||r.message||'Không tải được cấu hình lỗi trừ điểm từ ADMIN');officialPenaltyRuleState=d.rules||{};return officialPenaltyRuleState;}

function renderOfficialStudentInfo(){if(activeExamMode!=='official'||!selectedCandidate)return;const el=$('candidateInfo');if(!el)return;el.style.whiteSpace='pre-line';const remaining=officialHardDeadline?Math.max(0,Math.ceil((officialHardDeadline-Date.now())/1000)):null;const timer=remaining===null?'':`\nThời gian còn lại: ${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;el.textContent=`SBD: ${selectedCandidate.sbd||''}\nHọ và tên: ${selectedCandidate.hoTen||'Chưa có'}\nKhóa học: ${selectedCandidate.khoaHoc||'Chưa có'}\nNgày sinh: ${selectedCandidate.ngaySinh||'Chưa có'}\nSố CCCD: ${selectedCandidate.cccd||'Chưa có'}\nTrạng thái: ${officialExamLocked?'DA THI':(activeOfficialExamId?'DANG THI':(selectedCandidate.status||'CHUA THI'))}${timer}`;if(selectedCandidate.photoData){const img=document.createElement('img');img.src=selectedCandidate.photoData;img.alt='Ảnh chân dung học viên';img.className='official-candidate-photo';img.loading='eager';img.style.cssText='display:block;width:112px;height:140px;object-fit:cover;border:1px solid #cbd5e1;border-radius:8px;margin:10px 0';el.appendChild(img);}}
function stopOfficialProgress(){if(officialProgressTicker){clearInterval(officialProgressTicker);officialProgressTicker=0;}}
function startOfficialProgress(){stopOfficialProgress();officialHardDeadline=Date.now()+18*60*1000;renderOfficialStudentInfo();renderOfficialScore();officialProgressTicker=setInterval(async()=>{renderOfficialStudentInfo();if(!activeOfficialExamId||!engine||officialExamLocked)return;if(Date.now()>=officialHardDeadline){event('EXAM_COMPLETED',{result:'TIME_LIMIT_18_MIN_UNKNOWN',unknownResult:true,elapsedMs:18*60*1000,autoEnded:true,completedAt:new Date().toISOString()});return;}try{await apiPost({action:'examprogress',token:window.currentTeacher?.token,examId:activeOfficialExamId,detail:{result:'DANG THI - DANG CAP NHAT',elapsedMs:Math.max(0,18*60*1000-(officialHardDeadline-Date.now())),events:(engine?.events||[]).slice(-500),score:currentOfficialScore(),penaltyCount:countOfficialMinus5Events(engine?.events||[]),lastUpdate:new Date().toISOString()}});}catch(e){console.warn('Exam progress sync failed',e);}},4000);}
const OFFICIAL_DIRECT_FAIL_EVENTS=new Set(['B01_TAG_02_TIMEOUT','B03_TIMEOUT_30S','B03_ROLLBACK','B08_NO_GHEP_XE','B12_NO_GHEP_XE','OFFICIAL_WRONG_SEQUENCE']);
function isOfficialDirectFail(type,data={}){return OFFICIAL_DIRECT_FAIL_EVENTS.has(type)||(type==='POSITION_COMPARE'&&String(data.course||'').toLowerCase()==='b03'&&String(data.result||'').toUpperCase()==='QUA_VI_TRI');}
const OFFICIAL_MINUS5_EVENTS=new Set(['POSITION_COMPARE','TIMED_WARNING_ONLY','POSITION_RULE_120S_TIMEOUT','SPEED_RESULT','COURSE_COMPLETED']);
function isOfficialMinus5(type,data={}){
  const c=String(data.course||'').toLowerCase();let valid=false;
  if(type==='POSITION_COMPARE') valid=(['b02','b10'].includes(c)&&['QUA_VI_TRI','CHUA_DEN'].includes(String(data.result||'').toUpperCase()))||(c==='b03'&&String(data.result||'').toUpperCase()==='CHUA_DEN');
  else if(type==='SPEED_RESULT') valid=c==='b11'&&Number(data.speedKmh)<(Number(data.effectiveMinSpeedKmh)||23.75);
  else if(type==='TIMED_WARNING_ONLY') valid=['b04','b06','b08','b12'].includes(c)&&Number(data.limitMs||120000)>=120000;
  else if(type==='POSITION_RULE_120S_TIMEOUT') valid=['b08','b12'].includes(c);
  else if(type==='COURSE_COMPLETED') valid=['b08','b12'].includes(c)&&String(data.result||'').toUpperCase()==='TIMEOUT';
  if(!valid)return false;
  const key=officialPenaltyRuleKey(type,data);
  return !!key&&!!officialPenaltyRuleState&&officialPenaltyRuleState[key]===true;
}
function countOfficialMinus5Events(events){
  const seen=new Set();let count=0;
  for(const e of (events||[])){
    if(!OFFICIAL_MINUS5_EVENTS.has(e.type)||!isOfficialMinus5(e.type,e))continue;
    const c=String(e.course||'').toLowerCase();
    const category=e.type==='POSITION_COMPARE'?'POSITION_'+String(e.result||''):(['TIMED_WARNING_ONLY','POSITION_RULE_120S_TIMEOUT','COURSE_COMPLETED'].includes(e.type)?'TIMEOUT':e.type);const key=c+'|'+category;
    if(seen.has(key))continue;seen.add(key);count++;
  }
  return count;
}
function countOfficialDirectFailEvents(events){const seen=new Set();for(const e of (events||[])){if(!isOfficialDirectFail(e.type,e))continue;seen.add(e.type+'|'+String(e.course||'')+'|'+String(e.tag||e.checkTag||'')+'|'+String(e.afterMs||''));}return seen.size;}
function officialSbdSpeechDigits(value){
  const raw=String(value??'').trim();
  if(!raw)return '';
  // SBD số có 1 chữ số luôn đọc đủ 2 chữ số: 3 -> 'không ba'.
  const normalized=/^\d+$/.test(raw)?raw.padStart(2,'0'):raw;
  const digitWords=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
  return /^\d+$/.test(normalized)?normalized.split('').map(ch=>digitWords[Number(ch)]).join(' '):normalized;
}
function officialMinus5SpeechText(type,entry={}){
  const c=String(entry.course||'').toUpperCase();let reason=String(entry.faultText||entry.message||entry.errorText||'').trim();
  if(type==='POSITION_COMPARE')reason=String(entry.result||'').toUpperCase()==='QUA_VI_TRI'?'Đi quá vị trí':'Dừng xe chưa đến vị trí';
  else if(type==='SPEED_RESULT')reason='Tốc độ chưa đạt yêu cầu';
  else if(['TIMED_WARNING_ONLY','POSITION_RULE_120S_TIMEOUT','COURSE_COMPLETED'].includes(type))reason='Quá thời gian quy định';
  if(!reason||reason===type)reason='Vi phạm quy định bài thi';
  const sbd=officialSbdSpeechDigits(selectedCandidate?.sbd);
  // Mẫu chuẩn cho lỗi dừng xe chưa đến vị trí; các lỗi -5 khác giữ thông báo riêng.
  if(type==='POSITION_COMPARE'&&String(entry.result||'').toUpperCase()==='CHUA_DEN')
    return `Thí sinh số báo danh, ${sbd||'không rõ'}, dừng xe chưa đến vị trí.`;
  return `${sbd?`Thí sinh số báo danh, ${sbd}. `:''}${c?`Bài ${c}. `:''}${reason}.`;
}
function announceOfficialMinus5(type,entry={}){
  const c=String(entry.course||'').toLowerCase();
  const category=type==='POSITION_COMPARE'?'POSITION_'+String(entry.result||''):(['TIMED_WARNING_ONLY','POSITION_RULE_120S_TIMEOUT','COURSE_COMPLETED'].includes(type)?'TIMEOUT':type);
  const key=c+'|'+category;if(officialMinus5Spoken.has(key))return;officialMinus5Spoken.add(key);
  const speak=()=>{
    if('speechSynthesis'in window&&typeof SpeechSynthesisUtterance!=='undefined'){
      try{const u=new SpeechSynthesisUtterance(officialMinus5SpeechText(type,entry));u.lang='vi-VN';u.rate=0.88;u.pitch=1;window.speechSynthesis.speak(u);}
      catch(e){console.warn('Minus-5 speech failed',e);}
    }else console.warn('Thiết bị không hỗ trợ phát thông báo lỗi trừ 5 điểm');
  };
  // Nếu có MP3 lỗi riêng thì phát trước, sau đó luôn đọc SBD + lỗi trừ điểm bằng giọng Việt.
  if(entry.faultAudio){Promise.resolve(playSharedAudio(entry.faultAudio)).catch(e=>console.warn('Minus-5 audio failed',e)).finally(speak);}
  else speak();
}
function currentOfficialScore(){return Math.max(0,100-5*countOfficialMinus5Events(engine?.events||[])-25*countOfficialDirectFailEvents(engine?.events||[]));}
function renderOfficialScore(){
  const panel=$('officialScorePanel');
  if(panel)panel.classList.toggle('hidden',activeExamMode!=='official');
  const score=currentOfficialScore();set('officialScoreValue',String(score));
  set('officialPenaltyCount',String(countOfficialMinus5Events(engine?.events||[])));
  const fill=$('officialScoreFill');if(fill)fill.style.width=`${score}%`;
  const value=$('officialScoreValue');if(value){value.classList.toggle('score-low',score<80);value.classList.toggle('score-good',score>=80);}
}
function event(type,data={}){
  if(!engine)return;
  const nowIso=new Date().toISOString();
  const entry={at:nowIso,appVersion:DEPLOY_VERSION,mode:activeExamMode||'practice',deviceVehicleId:getLocalVehicleId(),eventId:(window.crypto&&crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random().toString(16).slice(2)}`),type,...data};
  if(activeExamMode==='official'){
    const direct=isOfficialDirectFail(type,entry),minus5=isOfficialMinus5(type,entry);
    if(direct){entry.directFail=true;entry.isError=true;entry.errorCategory='LOAI_TRUC_TIEP';entry.penalty=Number(entry.penalty||25);entry.message=entry.message||entry.faultText||entry.reason||'Lỗi loại trực tiếp';}
    else if(minus5){entry.isError=true;entry.errorCategory='TRU_DIEM';entry.penalty=5;entry.diemTru=5;entry.scorePenaltyApplied=true;entry.message=entry.message||entry.faultText||entry.errorText||type;}
    else if(officialPenaltyRuleKey(type,entry)&&!isOfficialMinus5(type,entry)){entry.isError=true;entry.errorCategory='TRU_DIEM';entry.penalty=0;entry.diemTru=0;entry.scorePenaltyApplied=false;entry.message=entry.message||entry.faultText||entry.errorText||type;}
    else if(entry.error||entry.isError||entry.error_code||entry.error_message||entry.faultText||entry.faultAudio){entry.isError=true;entry.errorCategory=entry.errorCategory||'LOI_KHAC';entry.penalty=Number(entry.penalty||entry.diemTru||0);entry.message=entry.message||entry.faultText||entry.errorText||entry.error_message||type;}
  }
  engine.events.push(entry);persist();
  // Ghi từng sự kiện ngay khi phát sinh; API sẽ hợp nhất theo eventId để không mất dữ liệu khi đồng bộ định kỳ.
  if(activeExamMode==='official'&&activeOfficialExamId&&!officialExamLocked){
    apiPost({action:'logexamevent',token:window.currentTeacher?.token,examId:activeOfficialExamId,event:entry})
      .then(r=>{const d=r.data||r;if(!(r.success===true||r.ok===true)||d.ok===false)console.warn('Real-time event log rejected',d.message||r.message||'');})
      .catch(e=>console.warn('Real-time event log failed; periodic/full result sync remains enabled',e));
    if(isOfficialMinus5(type,entry)){
      renderOfficialScore();
      set('status',`⚠️ ${String(entry.course||'').toUpperCase()} — ${entry.message||entry.faultText||type} — TRỪ 5 ĐIỂM — CÒN ${currentOfficialScore()} ĐIỂM`);
      announceOfficialMinus5(type,entry);
    }
    if(isOfficialDirectFail(type,entry)){
      const score=currentOfficialScore();set('status',`⛔ LOẠI TRỰC TIẾP — ${String(entry.course||'').toUpperCase()||type} — CÒN 0 ĐIỂM`);
      (async()=>{if(entry.faultText&&'speechSynthesis'in window){try{window.speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(entry.faultText);u.lang='vi-VN';u.rate=0.9;await new Promise(resolve=>{u.onend=resolve;u.onerror=resolve;window.speechSynthesis.speak(u);setTimeout(resolve,5000);});}catch(_){}}else if(entry.faultAudio){await playSharedAudio(entry.faultAudio);}await playSharedAudio('thitruot.mp3');})();
      completeOfficialExam({result:'LOAI_TRUC_TIEP',reason:type,directFail:true,directFailReason:entry.message,directFailCourse:entry.course||'',score:0,penalty:-25,elapsedMs:officialHardDeadline?Math.max(0,18*60*1000-(officialHardDeadline-Date.now())):0,completedAt:nowIso,events:engine.events.slice(-500)}).catch(e=>console.error('Save direct-fail result failed',e));return;
    }
  }
  if(type==='EXAM_COMPLETED'&&activeExamMode==='official'&&activeOfficialExamId)completeOfficialExam({...entry,...data,score:currentOfficialScore(),events:engine.events.slice(-500)}).catch(e=>console.error('Save exam result failed',e));
}
async function completeOfficialExam(data){if(officialExamLocked)return;officialExamLocked=true;try{const finalEvents=Array.isArray(data.events)?data.events.slice(-500):(engine?.events||[]).slice(-500);const finalScore=Number.isFinite(Number(data.score))?Number(data.score):currentOfficialScore();const r=await apiPost({action:'completeexam',token:window.currentTeacher?.token,examId:activeOfficialExamId,result:{result:data.result||'HOAN_THANH',unknownResult:!!data.unknownResult||String(data.result||'').toUpperCase()==='TIME_LIMIT_18_MIN_UNKNOWN',elapsedMs:data.elapsedMs||0,completedAt:data.completedAt||new Date().toISOString(),score:(!!data.unknownResult||String(data.result||'').toUpperCase()==='TIME_LIMIT_18_MIN_UNKNOWN')?null:(String(data.result||'').toUpperCase()==='LOAI_TRUC_TIEP'?0:finalScore),directFail:!!data.directFail||String(data.result||'').toUpperCase()==='LOAI_TRUC_TIEP',directFailReason:data.directFailReason||data.reason||'',directFailCourse:data.directFailCourse||'',events:finalEvents}});const d=r.data||r;if(!(r.success===true||r.ok===true)||d.ok===false)throw Error(d.message||r.message||'Không lưu được kết quả thi');if(engine){engine.result='STOPPED';persist();}stopTotal18Ticker();stopOfficialProgress();officialHardDeadline=0;stopCamera();const directFail=String(data.result||'').toUpperCase()==='LOAI_TRUC_TIEP',unknownResult=!!data.unknownResult||String(data.result||'').toUpperCase()==='TIME_LIMIT_18_MIN_UNKNOWN';set('status',directFail?'⛔ LOẠI TRỰC TIẾP — ĐÃ CHỐT KẾT QUẢ':(unknownResult?'ĐÃ THI — HẾT 18 PHÚT — CHƯA RÕ KẾT QUẢ':'ĐÃ THI — ĐÃ KHÓA LƯỢT THI'));alertMsg(directFail?'LOẠI TRỰC TIẾP. ĐÃ GHI NHẬN LỖI VÀ CHỐT KẾT QUẢ KHÔNG ĐẠT.':(unknownResult?'ĐÃ HẾT 18 PHÚT. HỌC VIÊN ĐƯỢC CHUYỂN SANG TRẠNG THÁI ĐÃ THI; KẾT QUẢ CHƯA XÁC ĐỊNH.':'ĐÃ LƯU KẾT QUẢ. HỌC VIÊN ĐÃ CHUYỂN SANG ĐÃ THI; CHỈ ADMIN MỚI MỞ KHÓA.'),7000);const sb=$('startBtn'),rb=$('retryBtn');if(sb){sb.disabled=true;sb.textContent='🔒 HỌC VIÊN ĐÃ THI';}if(rb)rb.classList.add('hidden');const info=$('candidateInfo');if(info){info.style.whiteSpace='pre-line';info.textContent=`SBD: ${selectedCandidate?.sbd||''}\nHọ và tên: ${selectedCandidate?.hoTen||'Chưa có'}\nKhóa học: ${selectedCandidate?.khoaHoc||'Chưa có'}\nNgày sinh: ${selectedCandidate?.ngaySinh||'Chưa có'}\nSố CCCD: ${selectedCandidate?.cccd||'Chưa có'}\nTrạng thái: ${unknownResult?'DA THI — CHƯA RÕ KẾT QUẢ':'DA THI — liên hệ ADMIN để mở khóa'}.`;}}catch(e){officialExamLocked=false;set('status','LỖI LƯU KẾT QUẢ — CẦN KẾT NỐI MẠNG');alertMsg('CẢNH BÁO: CHƯA XÁC NHẬN LƯU KẾT QUẢ. Giữ nguyên kết nối mạng và báo ADMIN. '+(e.message||''),8000);}}
function setExamMode(mode){stopOfficialProgress();officialHardDeadline=0;officialPenaltyRuleState=null;officialMinus5Spoken.clear();activeExamMode=mode;selectedCandidate=null;activeOfficialExamId=null;officialExamLocked=false;const isOfficial=mode==='official';$('practiceModeBtn')?.classList.toggle('active',!isOfficial);$('officialExamModeBtn')?.classList.toggle('active',isOfficial);$('officialExamPanel')?.classList.toggle('hidden',!isOfficial);renderOfficialScore();$('candidateInfo').textContent=isOfficial?'Tra cứu học viên trước khi bắt đầu thi.':'Đang ở chế độ luyện tập.';$('candidateError').textContent='';const sb=$('startBtn');if(sb){sb.disabled=isOfficial;sb.textContent=isOfficial?'▶ XÁC NHẬN — VÀO THI':'▶ BẮT ĐẦU';sb.classList.remove('running');}if(isOfficial&&String(window.currentTeacher?.quyen||'').toUpperCase()==='ADMIN')$('adminUnlockPanel')?.classList.remove('hidden');else $('adminUnlockPanel')?.classList.add('hidden');}
async function lookupOfficialCandidate(){const sbd=$('candidateSbd').value.trim();$('candidateError').textContent='';if(!sbd){$('candidateError').textContent='Nhập số báo danh.';return;}try{const r=await apiPost({action:'lookupstudent',token:window.currentTeacher?.token,sbd}),d=r.data||r;if(!(r.success===true||r.ok===true)||d.ok===false){selectedCandidate=null;if(d.student){const st=d.student;$('candidateInfo').style.whiteSpace='pre-line';$('candidateInfo').textContent=`SBD: ${st.sbd||''}\nHọ và tên: ${st.hoTen||'Chưa có'}\nKhóa học: ${st.khoaHoc||'Chưa có'}\nNgày sinh: ${st.ngaySinh||'Chưa có'}\nSố CCCD: ${st.cccd||'Chưa có'}\nTrạng thái thi: ${st.status||'CHUA THI'}\nQuyền thi: ${st.permission||'Chưa xác định'}`;}else $('candidateInfo').textContent='Chưa có thông tin học viên.';$('candidateError').textContent=d.message||'Không thể tra cứu.';$('startBtn').disabled=true;return;}selectedCandidate=d.student;$('candidateInfo').style.whiteSpace='pre-line';$('candidateInfo').textContent=`SBD: ${d.student.sbd||''}\nHọ và tên: ${d.student.hoTen||'Chưa có'}\nKhóa học: ${d.student.khoaHoc||'Chưa có'}\nNgày sinh: ${d.student.ngaySinh||'Chưa có'}\nSố CCCD: ${d.student.cccd||'Chưa có'}\nTrạng thái: ${d.student.status||''}`;$('startBtn').disabled=false;$('startBtn').textContent='▶ XÁC NHẬN — VÀO THI';renderOfficialStudentInfo();}catch(e){$('candidateError').textContent='Không kết nối được máy chủ. Thi chính thức cần có mạng.';}}
async function adminUnlockCandidate(){const sbd=$('adminResetSbd').value.trim();if(!sbd){$('adminResetMessage').textContent='Nhập số báo danh.';return;}if(!confirm('Mở khóa cho học viên này để thi lại? Kết quả thi cũ vẫn được giữ.'))return;try{const r=await apiPost({action:'adminresetstudent',token:window.currentTeacher?.token,sbd}),d=r.data||r;$('adminResetMessage').textContent=d.message||(d.ok?'Đã mở khóa.':'Không thực hiện được.');if(d.ok){$('candidateSbd').value=sbd;await lookupOfficialCandidate();}}catch(e){$('adminResetMessage').textContent='Lỗi kết nối máy chủ: '+(e.message||e);}}

function confirmVehicleStationary(engineRef,d,t){
  const r=engineRef?.current;if(!r||!d?.center||!Number.isFinite(Number(d.area)))return false;
  const tag=Number(d.id),area=Number(d.area),x=Number(d.center.x),y=Number(d.center.y);
  if(r.stopCandidateTag!==tag||(r.stopLastSeenAt&&t-r.stopLastSeenAt>STOP_MAX_GAP_MS)){r.stopSamples=[];r.stopCandidateTag=tag;}
  r.stopLastSeenAt=t;r.stopSamples.push({t,x,y,area});r.stopSamples=r.stopSamples.filter(v=>t-v.t<=STOP_WINDOW_MS);
  if(r.stopSamples.length<STOP_MIN_SAMPLES)return false;
  const a=r.stopSamples,span=Math.hypot(Math.max(...a.map(v=>v.x))-Math.min(...a.map(v=>v.x)),Math.max(...a.map(v=>v.y))-Math.min(...a.map(v=>v.y)));
  const vals=a.map(v=>v.area),mean=vals.reduce((x,y)=>x+y,0)/vals.length,variation=mean?(Math.max(...vals)-Math.min(...vals))/mean:1,duration=a[a.length-1].t-a[0].t;
  set('stable',`${(duration/1000).toFixed(1)}s`);
  if(duration<STOP_WINDOW_MS||span>STOP_MAX_CENTER_SPAN||variation>STOP_MAX_AREA_VARIATION)return false;
  event('VEHICLE_STATIONARY_CONFIRMED',{course:r.key,tag,samples:a.length,durationMs:Math.round(duration),centerSpanPx:Number(span.toFixed(1)),areaVariationPct:Number((variation*100).toFixed(2)),method:'camera-relative-tag-motion'});
  r.stopSamples=[];return true;
}
function resetStopCandidate(engineRef,reason='TAG_LOST'){const r=engineRef?.current;if(!r||!r.stopSamples?.length)return;r.stopSamples=[];r.stopLastSeenAt=0;r.stopCandidateTag=null;set('stable','0.0s');event('VEHICLE_STOP_CONFIRM_RESET',{course:r.key,reason});}

function persist(){if(engine)localStorage.setItem('sahinh_exam_v2',JSON.stringify(engine));}
function alertMsg(text,ms=3500){const e=$('alert');e.textContent=text;e.classList.remove('hidden');clearTimeout(alertMsg.t);alertMsg.t=setTimeout(()=>e.classList.add('hidden'),ms)}
function clearOverlay(){if(!overlayCtx)return;overlayCtx.clearRect(0,0,overlay.width,overlay.height)}
function selectNearestTag(ds,nowMs=performance.now()){
  if(!Array.isArray(ds)||!ds.length){nearestHeld=null;return [];}
  // Cac TAG cung kich thuoc: dien tich chieu lon hon thuong gan camera hon.
  // Chua co thong so hieu chuan camera/depth de solve pose 3D chinh xac.
  const ranked=ds.filter(d=>Number(d?.area)>0).map(d=>({...d,area:Number(d.area),proximity:Number(d.area)})).sort((a,b)=>b.proximity-a.proximity);
  if(!ranked.length)return [];
  let best=ranked[0];
  const held=ranked.find(d=>Number(d.id)===Number(nearestHeld?.id));
  if(held&&Number(held.id)!==Number(best.id)&&best.proximity<held.proximity*1.12)best=held;
  if(!nearestHeld||Number(nearestHeld.id)!==Number(best.id))nearestSwitchAt=nowMs;
  nearestHeld={...best};return [nearestHeld];
}

function drawDetections(ds){
  if(!overlayCtx||!video.videoWidth)return;
  overlay.width=video.videoWidth;overlay.height=video.videoHeight;clearOverlay();
  overlayCtx.lineWidth=Math.max(3,video.videoWidth/500);overlayCtx.font='bold 26px system-ui';
  for(const d of ds){const pts=d.corners;if(pts.length===4){overlayCtx.beginPath();overlayCtx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<4;i++)overlayCtx.lineTo(pts[i][0],pts[i][1]);overlayCtx.closePath();overlayCtx.strokeStyle='#00e5ff';overlayCtx.stroke();}overlayCtx.fillStyle='#00e5ff';overlayCtx.fillText(String(d.id),d.center.x+10,d.center.y-10)}
}

async function openCamera(){
  if(!window.isSecureContext){set('cameraMsg','Camera cần HTTPS.');return false}
  if(!navigator.mediaDevices?.getUserMedia){set('cameraMsg','Trình duyệt không hỗ trợ camera.');return false}
  try{
    if(video.srcObject)return true;
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{exact:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})}
    catch(_){stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false})}
    video.srcObject=stream;await video.play();set('cameraMsg','');$('cameraMsg').style.display='none';set('status','CAMERA OK');return true;
  }catch(e){set('cameraMsg','Không mở được camera sau: '+(e.message||e.name));set('status','LỖI CAMERA');return false}
}
function stopCamera(){if(video?.srcObject){video.srcObject.getTracks().forEach(t=>t.stop());video.srcObject=null}if($('cameraMsg')){$('cameraMsg').style.display='grid';set('cameraMsg','Camera đã dừng')}if(engine?.result==='RUNNING'){event('CAMERA_STOPPED')}set('status','CHỜ THI')}

const LOCAL_VEHICLE_ID_KEY='sahinh_vehicle_local_id_v1';
const POSITION_REFERENCE_PREFIX='sahinh_position_reference_v1_';
const B11_DISTANCE_PREFIX='sahinh_b11_distance_v1_';
const B11_DEFAULT_DISTANCE_M=30;
const B11_DISTANCE_MIGRATION_KEY='sahinh_b11_distance_migrated_v218';
const B11_DISTANCE_MIGRATION_V230_KEY='sahinh_b11_distance_migrated_v230';
try{
  const distanceKey=getB11DistanceKey();
  if(!localStorage.getItem(B11_DISTANCE_MIGRATION_KEY)){
    if(!localStorage.getItem(distanceKey)) localStorage.setItem(distanceKey,String(B11_DEFAULT_DISTANCE_M));
    localStorage.setItem(B11_DISTANCE_MIGRATION_KEY,'1');
  }
  // Chạy đúng một lần: V2.30 cũ đã tự ghi mặc định 50m, trái baseline 30m/UI 30m.
  // Sau lần chuyển này, mọi giá trị do giáo viên tự lưu (kể cả 50m) đều được giữ.
  if(localStorage.getItem(B11_DISTANCE_MIGRATION_V230_KEY)!=='1'){
    if(Number(localStorage.getItem(distanceKey))===50) localStorage.setItem(distanceKey,String(B11_DEFAULT_DISTANCE_M));
    localStorage.setItem(B11_DISTANCE_MIGRATION_V230_KEY,'1');
  }
}catch(_){}

function getB11DistanceKey(vehicleId=getLocalVehicleId()){
  return `${B11_DISTANCE_PREFIX}${vehicleId}`;
}
function getLocalB11Distance(){
  const raw=Number(localStorage.getItem(getB11DistanceKey()));
  return Number.isFinite(raw)&&raw>0 ? raw : B11_DEFAULT_DISTANCE_M;
}
function saveLocalB11Distance(value){
  const meters=Number(value);
  if(!Number.isFinite(meters)||meters<=0||meters>1000) throw new Error('Khoảng cách Bài 11 phải từ 0,1 đến 1000 m.');
  const vehicleId=getLocalVehicleId();
  localStorage.setItem(getB11DistanceKey(vehicleId),String(meters));
  if(engine?.current?.key==='b11' && engine.current.state===0) engine.current.distanceMeters=meters;
  renderB11DistanceTool();
  event('B11_DISTANCE_SAVED_LOCAL',{vehicleId,distanceMeters:meters,storage:'localStorage'});
  return meters;
}
function renderB11DistanceTool(){
  const input=$('b11DistanceInput'), badge=$('b11DistanceCurrent'), status=$('b11DistanceStatus');
  const meters=getLocalB11Distance();
  if(input && document.activeElement!==input) input.value=meters;
  if(badge) badge.textContent=`Xe ${getLocalVehicleId()} · ${meters} m`;
  if(status) status.textContent='Lưu cục bộ trên điện thoại này, chỉ dùng cho xe này.';
}

const POSITION_RULE_COURSES=new Set(['b02','b03','b10']);

function getLocalVehicleId(){
  let id=localStorage.getItem(LOCAL_VEHICLE_ID_KEY);
  if(!id){
    const bytes=new Uint8Array(4);
    if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(bytes);
    else for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);
    const hex=Array.from(bytes).map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
    id=`XE-${hex}`;
    localStorage.setItem(LOCAL_VEHICLE_ID_KEY,id);
  }
  return id;
}

function isPositionRuleCourse(course){
  return POSITION_RULE_COURSES.has(course);
}

function getPositionReferenceKey(course,vehicleId=getLocalVehicleId()){
  return `${POSITION_REFERENCE_PREFIX}${course}_${vehicleId}`;
}

function loadPositionReference(course,vehicleId=getLocalVehicleId()){
  try{
    let raw=localStorage.getItem(getPositionReferenceKey(course,vehicleId));

    // Migrate the old B02-only key once.
    if(!raw&&course==='b02'){
      const old=localStorage.getItem('sahinh_b02_reference_area');
      if(old&&Number(old)>0){
        const migrated={
          course:'b02',
          vehicleId,
          tag:22,
          area:Number(old),
          tolerancePct:5,
          minAllowed:Number(old)*0.95,
          maxAllowed:Number(old)*1.05,
          updatedAt:new Date().toISOString(),
          migratedFrom:'sahinh_b02_reference_area'
        };
        localStorage.setItem(getPositionReferenceKey('b02',vehicleId),JSON.stringify(migrated));
        raw=JSON.stringify(migrated);
      }
    }

    const data=raw?JSON.parse(raw):null;
    return data&&Number(data.area)>0?data:null;
  }catch(_){
    return null;
  }
}

function savePositionReference(course,tag,area){
  const vehicleId=getLocalVehicleId();
  const data={
    course,
    vehicleId,
    tag:Number(tag),
    area:Number(area),
    tolerancePct:5,
    minAllowed:Number(area)*0.95,
    maxAllowed:Number(area)*1.05,
    updatedAt:new Date().toISOString()
  };
  localStorage.setItem(getPositionReferenceKey(course,vehicleId),JSON.stringify(data));
  return data;
}

function renderPositionMonitor(course,currentArea=0,ev=null,phase=''){
  const panel=$('positionMonitor');
  if(!panel)return;
  panel.classList.remove('hidden');
  const ref=Number(engine?.current?.positionReferenceArea||0);
  const current=Number(currentArea||0);
  if(!ev&&ref>0&&current>0)ev=comparePositionReference(course,current);
  const delta=ref>0&&current>0?current-ref:0;
  set('positionCourseTag',`${String(course||'').toUpperCase()} · TAG ${engine?.current?.d?.check||'--'}`);
  set('positionReferenceValue',ref>0?`${Math.round(ref)} px²`:'ADMIN CHƯA XÁC NHẬN');
  set('positionCurrentValue',current>0?`${Math.round(current)} px²`:'Đang chờ camera');
  set('positionDeltaValue',ref>0&&current>0?`${delta>=0?'+':''}${Math.round(delta)} px² (${(delta/ref*100).toFixed(1)}%)`:'--');
  const status=$('positionVisualStatus');
  if(!status)return;
  status.classList.remove('is-correct','is-early','is-late');
  if(ev?.result==='DUNG_VI_TRI'){
    status.textContent='✅ XE ĐÃ DỪNG ĐÚNG VỊ TRÍ';status.classList.add('is-correct');
  }else if(ev?.result==='CHUA_DEN'){
    status.textContent='🟡 XE CHƯA ĐẾN VỊ TRÍ CHUẨN';status.classList.add('is-early');
  }else if(ev?.result==='QUA_VI_TRI'){
    status.textContent='⛔ XE ĐÃ QUÁ VỊ TRÍ CHUẨN';status.classList.add('is-late');
  }else if(phase==='STOP'){
    status.textContent='🟠 ĐÃ PHÁT HIỆN XE DỪNG — CHỜ ADMIN XÁC NHẬN MỐC';
  }else{
    status.textContent='🔎 CAMERA ĐANG THEO DÕI TAG KIỂM TRA';
  }
}

function comparePositionReference(course,currentArea){
  const ref=Number(engine?.current?.positionReferenceArea||0);
  if(!(ref>0)||!(currentArea>0))return null;
  const min=ref*0.95;
  const max=ref*1.05;
  if(currentArea<min)return {result:'CHUA_DEN',ref,currentArea,min,max,audio:'chuaden.mp3'};
  if(currentArea>max)return {result:'QUA_VI_TRI',ref,currentArea,min,max,audio:'quavitri.mp3'};
  return {result:'DUNG_VI_TRI',ref,currentArea,min,max,audio:null};
}

function showLocalVehicleProfile(){
  const el=$('vehicleProfileBadge');
  if(el)el.textContent=`XE CỤC BỘ: ${getLocalVehicleId()}`;
}

function showPositionConfirm(show,course=''){
  const btn=$('confirmPositionBtn');
  if(!btn)return;
  if(show){
    btn.classList.remove('hidden');
    btn.disabled=false;
    btn.textContent=course
      ? `🔐 ADMIN XÁC NHẬN MỐC — ${String(course).toUpperCase()}`
      : '🔐 ADMIN XÁC NHẬN MỐC';
  }else{
    btn.classList.add('hidden');
    btn.disabled=false;
    btn.textContent='🔐 ADMIN XÁC NHẬN MỐC';
  }
}

function capturePositionReference(){
  const btn=$('confirmPositionBtn');
  if(btn?.disabled)return;
  if(!engine||engine.result!=='RUNNING'||!engine.current)return;
  const r=engine.current;
  if(!isPositionRuleCourse(r.key))return;
  if(r.positionConfirmedByUser){
    showPositionConfirm(false);
    return;
  }

  // Khóa nút ngay lập tức để tránh chạm nhiều lần.
  if(btn){btn.disabled=true;btn.textContent='⏳ ĐANG XÁC NHẬN...';}

  const area=Number(r.cachedArea||0);
  const tag=Number(r.d.check||0);
  if(!(area>0)||!(tag>0)){
    if(btn){btn.disabled=false;btn.textContent=`🔐 ADMIN XÁC NHẬN MỐC — ${r.key.toUpperCase()}`;}
    set('status',`⚠️ ${r.key.toUpperCase()} — CHƯA CÓ DIỆN TÍCH TAG KIỂM TRA`);
    alertMsg('Chưa có diện tích TAG kiểm tra ổn định để xác nhận vị trí.',3500);
    return;
  }

  r.positionReferenceArea=area;
  r.positionReferenceTag=tag;
  r.positionResult='DUNG_VI_TRI';
  r.positionCorrect=true;
  r.positionConfirmedByUser=true;

  savePositionReference(r.key,tag,area);
  r.positionResult='DUNG_VI_TRI';
  r.positionCorrect=true;
  r.audio('dung.mp3');
  renderPositionMonitor(r.key,area,{result:'DUNG_VI_TRI'},'ADMIN_CONFIRMED');
  event('POSITION_REFERENCE_CONFIRMED',{
    course:r.key,
    vehicleId:getLocalVehicleId(),
    storage:'localStorage',
    tag,
    area:Math.round(area),
    tolerancePct:5,
    minAllowed:Math.round(area*0.95),
    maxAllowed:Math.round(area*1.05),
    userConfirmed:true
  });

  set('status',`🔐 ADMIN ĐÃ LƯU MỐC CHUẨN ${r.key.toUpperCase()} — ±5%`);
  alertMsg(`✅ ${r.key.toUpperCase()} — ĐÃ XÁC NHẬN ĐÚNG VỊ TRÍ`,3000);
  showPositionConfirm(false);
}
class CourseRule{
 constructor(key){this.key=key;this.d={...COURSE_DEFS[key]};this.practiceRepeatFirstStartAt=0;this.practiceRepeat120DeadlineAt=0;this.practiceRepeat120Warned=false;this.reset()}
 reset(){
  this.state=0;
  this.is_finished=false;
  this.startedAt=0;
  this.areaHistory=[];
  this.cachedArea=0;
  this.warnedTimeout=false;
  this.warnedRollback=false;
  this.stopFrameCount=0;
  this.stopSamples=[];this.stopLastSeenAt=0;this.stopCandidateTag=null;
  this.lastCx=-1;
  this.lastCy=-1;
  this.delayAt=0;
  this.distanceMeters=this.key==='b11'?getLocalB11Distance():(this.d.distanceMeters||30);
  this.result=null;
  this.commandPlayed=false;
  this.total18StartAt=0;
  this.total18DeadlineAt=0;
  this.positionChecked=false;
  this.positionCorrect=false;
  this.positionConfirmedByUser=false;
  this.stopConfirmed=false;
  this.positionReferenceArea=0;
  this.repeatStartTagCount=0;
  this.repeatStartWaitingReturn=false;
  this.repeatStartAt=0;
  this.repeatStartDeadlineAt=0;
  this.repeatStartDone=false;
  this.repeatStartLastSeenAt=0;
  this.repeat120Active=false;
  this.checkAudioRetryAt=0;
  this.ktBatdauAt=0;
  this.ktFinishAt=0;
  this.ktFinishStarted=false;
  this.ktFinalizing=false;
  this.checkAudioPlayed=false;
  this.checkAudioPending=false;
  this.practiceRepeatBlockedStart=false;
  this.practiceRepeatClearAt=0;
  this.positionReferenceTag=0;
  this.positionResult=null;
  this.positionCorrect=false;
  try{
    if(isPositionRuleCourse(this.key)){
      const ref=loadPositionReference(this.key);
      if(ref){
        this.positionReferenceArea=Number(ref.area);
        this.positionReferenceTag=Number(ref.tag||this.d.check||0);
      }
    }
  }catch(_){}
}
 init(t){
  this.reset();
  this.loadCalib();
  if(this.key==='b01'){
    this.startedAt=t;
    this.state=1;
    this.audio('doilenh.mp3');
  }else{
    // TAG BÁO BÀI đã được ExamEngine.announce() xác nhận.
    // Chỉ tại đây mới phát baobai.mp3. Không phát batdau.mp3 ở bước này.
    const announcePlay=this.audio('baobai.mp3');
    event('COURSE_ANNOUNCE_AUDIO',{
      course:this.key,
      announceTag:this.d.announce,
      audio:'baobai.mp3'
    });
    // Bài KT/Bài 14 phải phát baobai.mp3 ngay khi nhận TAG 14.
    // Nếu lần gọi đầu thất bại tạm thời, thử lại một lần sau 120ms.
    if(this.key==='KT'){
      Promise.resolve(announcePlay).then(ok=>{
        if(!ok)setTimeout(()=>this.audio('baobai.mp3'),120);
      }).catch(()=>setTimeout(()=>this.audio('baobai.mp3'),120));
    }

    if(isPositionRuleCourse(this.key)){
      if(this.positionReferenceArea>0){
        set('status',`${this.key.toUpperCase()} — MỐC XE ${getLocalVehicleId()}: ${Math.round(this.positionReferenceArea)} — ±5%`);
      }
      showPositionConfirm(false);
    }
  }
  if(this.key==='b11'){
    const meters=getLocalB11Distance();
    this.distanceMeters=meters;
    set('status',`B11 — KHOẢNG CÁCH CỤC BỘ ${meters} m · TAG 112 → 113`);
    renderB11DistanceTool();
    event('B11_DISTANCE_LOADED_LOCAL',{vehicleId:getLocalVehicleId(),distanceMeters:meters});
  }
  event('COURSE_INIT',{course:this.key,localVehicleId:getLocalVehicleId()});
}
 loadCalib(){try{const c=JSON.parse(localStorage.getItem('sahinh_calib_'+this.key)||'null');if(c){if(c.areaMin)this.d.areaMin=c.areaMin;if(c.areaMax)this.d.areaMax=c.areaMax;}}catch(_){} }
 audio(file,text){return play(this.key,file,text)}
 elapsed(t=Date.now()){return this.startedAt?((t-this.startedAt)/1000):0}
 matchesStart(tag){ return tag===this.d.start || tag===this.d.backupStart; }
 process(tag,area,visible,center,t){
   const sec=t/1000;
   if(this.key==='b01')return this.b01(tag,visible,t);
   if(isPositionRuleCourse(this.key))return this.positionRule(tag,area,visible,t);
   if(this.key==='b08'||this.key==='b12')return this.repeatTimedNoPosition(tag,visible,t);
   if(this.key==='b04'||this.key==='b06')return this.simpleTimed(tag,visible,t);
   if(['b05','b07','b09','b13'].includes(this.key))return this.instant(tag,visible,t);
   if(this.key==='b10')return this.b10(tag,area,visible,center,t);
   if(this.key==='b11')return this.b11(tag,visible,t);
   if(this.key==='KT')return this.kt(tag,visible,t);
   return null;
 }
 // B01 dùng chung cho MODE THI CHÍNH THỨC và MODE LUYỆN TẬP:
 // sau lệnh xuất phát, đếm 30s độc lập TAG 01; TAG 02 kết thúc; quá hạn phát qua30s.mp3.
 b01(tag,visible,t){
   if(this.state===1){
     if(t-this.startedAt<20000)return 'LOCKED_20S';
     if(!this.commandPlayed){
       this.commandPlayed=true;
       this.state=2;
       this.startedAt=t;
       // ĐỒNG HỒ TỔNG 18 PHÚT BẮT ĐẦU NGAY CÙNG LÚC GỌI PHÁT baobai.mp3.
       // Không chờ Promise của audio; mốc thời gian dùng chính tick t này.
       const totalStarted=engine&&engine.startTotal18();
       const p=this.audio('baobai.mp3');
       if(totalStarted){
         set('startBtn','⏳ ĐANG THI — 18 PHÚT TOÀN BÀI');
         set('totalTimer','18:00');set('totalTimerBig','18:00');set('totalClockHint','Bắt đầu khi phát báo bài B01');
         event('B01_BA0BAI_COMMAND',{
           afterMs:Math.max(0,Math.round(t-this.initAtForCommand)),
           totalLimitMs:18*60*1000,
           timerStartsSameTick:true
         });
       }
       Promise.resolve(p).catch(()=>{});
     }
   }
   if(this.state===2){
     if(tag===2&&visible){
       this.audio('batdau.mp3');
       event('B01_TAG_02_START',{tag});
       this.finish('PASS','Bài 01 hoàn thành');
       return 'FINISHED';
     }
     if(t-this.startedAt>=30000){
       this.audio('qua30s.mp3');
       event('B01_TAG_02_TIMEOUT',{afterMs:30000});
       this.finish('TIMEOUT','Không thấy TAG 02 trong 30 giây');
       return 'TIMEOUT_30S';
     }
   }
   return 'WAITING';
 }
 simpleTimed(tag,visible,t){
  if(this.state===0&&this.matchesStart(tag)&&visible){
    this.audio('batdau.mp3');
    this.state=1;
    this.startedAt=t;
    return 'TIMED_START';
  }
  if(this.state===1){
    if(this.d.end&&tag===this.d.end&&visible){
      if(this.key==='b04'){
        // B04: TAG 42 chi ket thuc bo dem 120 giay; tuyet doi khong phat audio.
        this.state=2;
        this.warnedTimeout=true;
        this.timerStoppedAt=t;
        set('courseTimer','00s');
        hideSecondaryTimer();
        event('B04_TIMER_STOP_BY_TAG42',{
          course:'b04',tag:Number(tag),elapsedMs:Math.max(0,t-this.startedAt),
          audioPlayed:false,reason:'TAG42_ONLY_STOPS_120S_TIMER',
          appVersion:DEPLOY_VERSION
        });
        set('status','B04 — TAG 42 ĐÃ NHẬN — DỪNG ĐỒNG HỒ 120s');
        return 'B04_TIMER_STOP_NO_AUDIO';
      }
      this.finish('PASS','Hoàn thành bài');
      return 'TIMED_END';
    }
    if(t-this.startedAt>=this.d.limit*1000&&!this.warnedTimeout){
      this.warnedTimeout=true;
      // B04/B06: chỉ cảnh báo, không kết thúc bài.
      if(this.key==='b04'||this.key==='b06'){
        this.audio('quatg1.mp3');
        event('TIMED_WARNING_ONLY',{course:this.key,endTag:this.d.end,limitMs:this.d.limit*1000,audio:'quatg1.mp3',continueExam:true});
        set('status',`${this.key.toUpperCase()} — HẾT ${this.d.limit}s — CẢNH BÁO, TIẾP TỤC THI`);
      }else{
        this.audio('quagio.mp3');
        this.finish('TIMEOUT','Quá thời gian');
      }
    }
  }
  return 'WAITING';
}
 instant(tag,visible,t){if(this.state===0&&this.matchesStart(tag)&&visible){this.audio('batdau.mp3');this.finish('PASS','Hoàn thành bài');this.state=1}}
 positionRule(tag,area,visible,t){
   const exactStartTag=(tag===this.d.start);
   const exactCheckTag=(tag===this.d.check);

   // B03 dùng chung cho MODE THI CHÍNH THỨC và MODE LUYỆN TẬP:
   // nhận TAG 32 một lần là bắt đầu 30s; sau đó chỉ TAG 04 kết thúc bộ đếm.
   // TAG 04 dừng đồng hồ; không phụ thuộc TAG 32 còn nằm trong khung hình.
   if(this.key==='b03' && this.state===2 && this.delayAt>0 && tag===4 && visible){
     const elapsed=Math.max(0,Math.round(t-this.delayAt));
     this.delayAt=0;
     set('courseTimer','00s');
     hideSecondaryTimer();
     event('B03_TIMER_STOP_BY_TAG04',{tag:4,afterMs:elapsed});
     set('status','B03 — ĐÃ NHẬN TAG 04 — DỪNG ĐẾM 30s');
     return 'B03_TIMER_STOP';
   }

   // B03 vẫn dùng quy tắc vị trí tại TAG 32, đồng thời giám sát tụt dốc.
   if(this.key==='b03' && this.state>=1 && exactCheckTag && visible && Number(area)>0){
     this.areaHistory.push(Number(area));
     if(this.areaHistory.length>15)this.areaHistory.shift();
     this.cachedArea=Number(area);
     this.rollback(area);
   }

   // IMPORTANT:
   // TAG báo bài (ví dụ 02/03/08/10/12) chỉ phát baobai.mp3 trong init().
   // TAG vào bài (21/31/81/101/121) mới được phép phát batdau.mp3.
   if(this.state===0&&exactStartTag&&visible){
     this.audio('batdau.mp3');
     event('COURSE_START_AUDIO',{
       course:this.key,
       startTag:tag,
       announceTag:this.d.announce,
       audio:'batdau.mp3'
     });

     this.state=1;
     this.startedAt=t;

  if(this.key==='b03'){
       this.areaHistory=[];
       this.warnedTimeout=false;
       this.warnedRollback=false;
       this.delayAt=0;
       this.stopConfirmed=false;
       this.positionResult=null;
       this.positionCorrect=false;
     }

     const isRepeatTimed=false; // B08/B12 duoc xu ly rieng trong repeatTimedNoPosition().
     if(isRepeatTimed){
       this.repeatStartTagCount=1;
       this.repeatStartWaitingReturn=true;
       this.repeatStartAt=t;
       this.repeatStartDeadlineAt=t+120000;
       this.repeatStartDone=false;
       this.repeatStartLastSeenAt=t;

       set('status',`${this.key.toUpperCase()} — BƯỚC 1/3 — CHỜ TAG ${this.d.check}, SAU ĐÓ TAG ${this.d.start} LẦN 2`);
       event('POSITION_RULE_START',{
         course:this.key,
         startTag:tag,
         checkTag:this.d.check,
         timed120s:true,
         deadlineMs:120000
       });
     }else{
       set('status',`${this.key.toUpperCase()} — VÀO BÀI — CHỜ TAG ${this.d.check}`);
       event('POSITION_RULE_START',{
         course:this.key,
         startTag:tag,
         checkTag:this.d.check,
         timed120s:false
       });
     }
     return 'POSITION_START';
   }

   if(this.state===1){
     if(exactCheckTag&&visible){
       this.cachedArea=area;
     }
   }

   return 'WAITING';
 }
 repeatTimedNoPosition(tag,visible,t){
   if(this.is_finished||this.repeatStartDone||this.repeatSequenceStep===4)return 'FINISHED';
   const exactStartTag=(tag===this.d.start);
   const exactCheckTag=(tag===this.d.check);
   // Luyện tập: sau mỗi chu kỳ hoàn thành, chờ TAG vào bài rời khung hình
   // trước khi cho phép bắt đầu chu kỳ kế tiếp, tránh nhận lặp cùng một lần quét.
   if(activeExamMode==='practice'&&this.practiceRepeatBlockedStart){
     if(exactStartTag&&visible){this.practiceRepeatClearAt=0;return 'WAITING';}
     if(!this.practiceRepeatClearAt)this.practiceRepeatClearAt=t;
     if(t-this.practiceRepeatClearAt<800)return 'WAITING';
     this.practiceRepeatBlockedStart=false;
     this.practiceRepeatClearAt=0;
     set('status',`${this.key.toUpperCase()} — SẴN SÀNG LẶP LẠI — CHỜ TAG ${this.d.start}`);
     event('PRACTICE_REPEAT_READY',{course:this.key,startTag:this.d.start,unlimited:true});
   }

   // B08/B12: KHÔNG kiểm tra vị trí. TAG kiểm tra chỉ dùng để phát DỪNG XE.
   // Sau TAG vào bài lần 1, bộ đếm 120s chờ TAG vào bài lần 2.
   if(this.state===0&&exactStartTag&&visible){
     this.audio('batdau.mp3');
     this.state=1;
     this.startedAt=t;
     this.repeatStartTagCount=1;
     this.repeatSequenceStep=1; // 1=TAG vào bài lần 1, 2=TAG dừng xe, 3=TAG vào bài lần 2/kết thúc
     this.repeatStartWaitingReturn=true;
     this.repeatStartAt=t;
     // Luyện tập B08/B12: 120 giây chỉ bắt đầu đúng một lần,
     // tại lần đầu tiên nhận TAG 81/121 trong phiên của bài.
     // Các chu kỳ lặp sau vẫn nhận TAG không giới hạn nhưng không khởi động lại 120s.
     if(activeExamMode==='practice'){
       if(!this.practiceRepeatFirstStartAt){
         this.practiceRepeatFirstStartAt=t;
         this.practiceRepeat120DeadlineAt=t+120000;
         this.practiceRepeat120Warned=false;
         event('PRACTICE_REPEAT_FIRST_START_TIMER',{course:this.key,startTag:tag,deadlineMs:120000,startsOnce:true});
       }
       this.repeatStartDeadlineAt=this.practiceRepeat120Warned?0:this.practiceRepeat120DeadlineAt;
       this.repeat120Active=this.repeatStartDeadlineAt>t;
     }else{
       this.repeatStartDeadlineAt=t+120000;
       this.repeat120Active=true;
     }
     this.repeatStartDone=false;
     this.repeatStartLastSeenAt=t;
     this.checkAudioPlayed=false;
     this.checkAudioPending=false;
     this.checkAudioRetryAt=0;

     set('status',`${this.key.toUpperCase()} — VÀO BÀI — 120s — CHỜ TAG ${this.d.start} LẦN 2`);
     set('courseTimer','120s');
     showSecondaryTimer('⏱ THỜI GIAN PHỤ — 120 GIÂY',120000,`${this.key.toUpperCase()} — chuỗi bắt buộc: TAG ${this.d.start} lần 1 → TAG ${this.d.check} → TAG ${this.d.start} lần 2`);
     event('REPEAT_120S_NO_POSITION_START',{
       course:this.key,
       startTag:tag,
       checkTag:this.d.check,
       timed120s:true,
       positionCheck:false,
       deadlineMs:120000
     });
     return 'REPEAT_START';
   }

   if(this.state===1){
     // TAG kiểm tra (82/123) chỉ phát DỪNG XE một lần, tuyệt đối không so sánh diện tích.
     // Chỉ chốt cờ khi phát audio thành công; nếu lần đầu lỗi/tạm thời chưa phát được,
     // các frame tiếp theo còn thấy đúng TAG sẽ tự thử lại.
     if(exactCheckTag&&visible&&!this.checkAudioPlayed&&!this.checkAudioPending&&
        t>=Number(this.checkAudioRetryAt||0)){
       this.checkAudioPending=true;
       this.cachedArea=Number(this.cachedArea||0);
       event('CHECK_TAG_DETECTED',{course:this.key,checkTag:tag,audio:'dungxe.mp3',audioPath:`./audio/${this.key}/dungxe.mp3`});
       const playResult=playWithDungXeFallback(this.key);
       Promise.resolve(playResult).then(ok=>{
         this.checkAudioPending=false;
         if(ok){
           this.checkAudioPlayed=true;
           this.repeatSequenceStep=2;
           event('REPEAT_SEQUENCE_STEP',{course:this.key,step:2,tag:this.d.check,meaning:'TAG dừng xe đã phát thành công'});
           set('status',`${this.key.toUpperCase()} — TAG ${tag} — ĐÃ PHÁT dungxe.mp3`);
           event('REPEAT_CHECK_TAG_STOP_AUDIO',{
             course:this.key,
             checkTag:tag,
             area:this.cachedArea>0?Math.round(this.cachedArea):null,
             positionCheck:false,
             audio:'dungxe.mp3',
             audioPath:`./audio/${this.key}/dungxe.mp3`,
             playOk:true
           });
         }else{
           this.checkAudioRetryAt=t+500;
           event('REPEAT_CHECK_TAG_STOP_AUDIO_RETRY',{
             course:this.key,
             checkTag:tag,
             audio:'dungxe.mp3',
             audioPath:`./audio/${this.key}/dungxe.mp3`,
             playOk:false,
             retryAfterMs:500
           });
         }
       }).catch(err=>{
         this.checkAudioPending=false;
         this.checkAudioRetryAt=t+500;
         reportAudioError(`./audio/${this.key}/dungxe.mp3`,err,'B08/B12 TAG kiểm tra — sẽ tự thử lại sau 500ms khi TAG vẫn còn');
       });
       set('status',`${this.key.toUpperCase()} — TAG ${tag} — PHÁT dungxe.mp3...`);
       return 'CHECK_STOP_AUDIO';
     }

     // TAG vào bài lần 2 chỉ được chốt khi TAG lần 1 đã rời khung hình ổn định.
     // Không được coi việc mất TAG trong 1-2 frame là đã rời khung.
     if(exactStartTag&&visible){
       this.repeatStartLastSeenAt=t;
       if(this.repeatStartWaitingReturn)return 'WAITING';
       // Chỉ cho phép bước 3 sau khi TAG kiểm tra (82/123) đã phát dungxe.mp3 thành công.
       // Không nhận thêm bước 4/5 hoặc TAG lặp ngoài thứ tự.
       if(this.repeatSequenceStep!==2){
         event('REPEAT_SEQUENCE_REJECT',{course:this.key,tag,expectedStep:2,actualStep:this.repeatSequenceStep||1,reason:'Chưa hoàn tất TAG kiểm tra'});
         return 'WAITING';
       }
       this.repeatSequenceStep=4; // khóa ngay khi nhận TAG lần 2; không phát âm thanh kết thúc
       this.repeatStartTagCount=2;
       this.repeatStartDone=true;
       this.repeatStartDeadlineAt=0;
       this.repeat120Active=false;
       set('courseTimer','00s');
       hideSecondaryTimer();
       event('REPEAT_120S_STOP',{course:this.key,reason:'SECOND_START_TAG_DETECTED',tag,elapsedMs:Math.max(0,t-(this.repeatStartAt||t)),audioPlayed:false,appVersion:DEPLOY_VERSION});
       event('REPEAT_SECOND_START_TAG',{
         course:this.key,
         startTag:tag,
         checkTag:this.d.check,
         elapsedMs:Math.max(0,t-(this.repeatStartAt||t)),
         positionCheck:false,
         audioPlayed:false
       });
       set('status',`${this.key.toUpperCase()} — TAG ${tag} LẦN 2 — ĐÃ DỪNG ĐỒNG HỒ 120s`);
       event('REPEAT_SEQUENCE_STEP',{course:this.key,step:3,tag,meaning:'TAG vào bài lần 2 đã dừng đồng hồ 120 giây; không phát hoanthanh.mp3'});
       if(activeExamMode==='practice'){
         // Luyện tập B08/B12 không giới hạn số lần: hoàn tất một chu kỳ rồi
         // đưa riêng quy tắc bài về trạng thái chờ TAG đầu, không kết thúc lượt luyện tập.
         event('PRACTICE_REPEAT_CYCLE_COMPLETED',{course:this.key,cycleStartTag:this.d.start,checkTag:this.d.check,unlimited:true});
         // Reset trạng thái chu kỳ nhưng giữ nguyên đồng hồ 120s tính từ
         // TAG 81/121 đầu tiên của bài trong phiên luyện tập này.
         const firstStartAt=this.practiceRepeatFirstStartAt;
         const firstDeadline=this.practiceRepeat120DeadlineAt;
         const firstWarned=this.practiceRepeat120Warned;
         const timerActive=this.repeat120Active;
         this.reset();
         this.practiceRepeatFirstStartAt=firstStartAt;
         this.practiceRepeat120DeadlineAt=firstDeadline;
         this.practiceRepeat120Warned=firstWarned;
         this.repeatStartDeadlineAt=firstDeadline;
         this.repeat120Active=!!timerActive&&!firstWarned;
         this.practiceRepeatBlockedStart=true;
         this.practiceRepeatClearAt=0;
         if(this.repeat120Active){
           const remain=Math.max(0,firstDeadline-performance.now());
           set('courseTimer',`${Math.ceil(remain/1000)}s`);
           showSecondaryTimer('⏱ THỜI GIAN PHỤ — 120 GIÂY',remain,`${this.key.toUpperCase()} — thời gian tính từ TAG đầu tiên; chu kỳ TAG được lặp không giới hạn`);
         }else{
           set('courseTimer','--');
           hideSecondaryTimer();
         }
         set('status',`${this.key.toUpperCase()} — HOÀN THÀNH 1 LƯỢT — CHỜ TAG ${this.d.start} RỜI KHUNG ĐỂ LẶP LẠI`);
         return 'PRACTICE_REPEAT_READY';
       }
       this.finish('PASS',`${this.key.toUpperCase()} — đã nhận TAG vào bài lần 2`);
       return 'TIMER_STOP_NO_AUDIO';
     }
   }
   return 'WAITING';
 }
 b11(tag,visible,t){
  if(this.state===1&&t-this.startedAt>=this.d.limit*1000){
    if(!this.warnedTimeout){this.audio('quagio.mp3');this.warnedTimeout=true;this.finish('TIMEOUT','Quá thời gian bài 11')}
    return;
  }
  if(this.state===0&&tag===this.d.start&&visible){
    this.distanceMeters=getLocalB11Distance();
    this.audio('batdau.mp3');
    this.startedAt=t;
    this.state=1;
    set('status',`B11 — TAG 112 — ĐANG ĐO TỐC ĐỘ · ${this.distanceMeters} m`);
    event('B11_SPEED_START',{startTag:112,endTag:113,distanceMeters:this.distanceMeters,vehicleId:getLocalVehicleId(),appVersion:DEPLOY_VERSION});
    return 'SPEED_START';
  }
  if(this.state===1&&tag===this.d.end&&visible){
    const duration=Math.max(.1,(t-this.startedAt)/1000);
    const speed=(this.distanceMeters/duration)*3.6;
    const speedKmh=Number(speed.toFixed(1));
    const requiredSpeedKmh=25;
    const speedTolerancePercent=5;
    const effectiveMinSpeedKmh=requiredSpeedKmh*(1-speedTolerancePercent/100);
    const speedPass=speed>=effectiveMinSpeedKmh;
    this.result=speedPass?'PASS':'LOW_SPEED';
    this.audio(speedPass?'tunv.mp3':'thieutoc.mp3',speedPass?'Tunv':'Sai tốc độ quy định');
    set('status',`B11 — TAG 113 · ${this.distanceMeters} m · ${speedKmh} km/h`);
    event('SPEED_RESULT',{course:'b11',startTag:112,endTag:113,distanceMeters:Number(this.distanceMeters),speedKmh,duration:Number(duration.toFixed(2)),vehicleId:getLocalVehicleId(),thresholdKmh:requiredSpeedKmh,tolerancePercent:speedTolerancePercent,effectiveMinSpeedKmh,formula:'distance_m / elapsed_s * 3.6',appVersion:DEPLOY_VERSION,storage:'localStorage'});
    this.finish(this.result,speedPass?`Đạt tốc độ (sai số ${speedTolerancePercent}%)`:`Sai tốc độ (dưới ${effectiveMinSpeedKmh.toFixed(2)} km/h)`);
    this.state=2;
    return 'SPEED_DONE';
  }
  return 'WAITING';
}
 kt(tag,visible,t){
  // BÀI 14 / KT: TAG 141 bắt đầu kết thúc. Reset tổng thể do ExamEngine
  // điều khiển độc lập sau 3 giây; âm thanh không được phép khóa luồng reset.
  if(this.state===0&&this.matchesStart(tag)&&visible){
    this.startedAt=t;
    this.state=1;
    this.ktBatdauAt=t;
    this.ktFinishAt=t+3000;
    this.ktFinishStarted=false;
    this.ktFinalizing=false;
    event('KT_TAG_141_START',{tag:141,delayToCompleteMs:3000,audio:'batdau.mp3'});
    const startPlay=this.audio('batdau.mp3');
    Promise.resolve(startPlay).then(ok=>{
      if(!ok)setTimeout(()=>this.audio('batdau.mp3'),120);
    }).catch(()=>setTimeout(()=>this.audio('batdau.mp3'),120));
    set('status','KT — TAG 141 — BẮT ĐẦU — 3s');
    return 'KT_START';
  }
  if(this.state===1&&t>=this.ktFinishAt&&!this.ktFinishStarted&&!this.ktFinalizing){
    this.ktFinishStarted=true;
    this.ktFinalizing=true;
    event('KT_HOANTHANH_START',{afterMs:Math.round(t-this.ktBatdauAt),repeat:2,audio:'hoanthanh.mp3',resetIndependent:true});
    // Đánh dấu kết thúc ngay tại mốc 3 giây, không đợi MP3.
    this.finish('FINAL','Hoàn thành sa hình');
    this.state=2;
    // Chỉ phát âm thanh thông báo; tuyệt đối không sửa trạng thái sau khi reset.
    (async()=>{
      const first=await playAndWait('KT','hoanthanh.mp3');
      event('KT_HOANTHANH_PLAY_1',{ok:first,audio:'./audio/KT/hoanthanh.mp3'});
      const second=await playAndWait('KT','hoanthanh.mp3');
      event('KT_HOANTHANH_PLAY_2',{ok:second,audio:'./audio/KT/hoanthanh.mp3'});
    })().catch(err=>{
      event('KT_HOANTHANH_AUDIO_ERROR',{message:String(err?.message||err),resetIndependent:true});
    });
    return 'KT_FINISH_AUDIO';
  }
  return 'WAITING';
 }
 startB03TimerOnTag32(t=performance.now()){
   if(this.key!=='b03'||this.is_finished||this.stopConfirmed)return false;
   // TAG 32 chi la tin hieu kich hoat mot lan. Sau khi bat dau,
   // bo dem khong phu thuoc TAG 32 con nam trong khung hinh.
   this.stopConfirmed=true;
   this.positionChecked=true;
   this.positionReferenceTag=Number(this.d.check||32);
   this.delayAt=t;
   this.state=2;
   this.audio('dungxe.mp3');
   event('B03_STOP_CONFIRMED',{
     tag:32,
     area:Math.round(Number(this.cachedArea||0)),
     timerMs:30000,
     trigger:'TAG32_FIRST_DETECTION',
     tagPresenceRequiredAfterStart:false
   });
   set('status','B03 — ĐÃ NHẬN TAG 32 — BẮT ĐẦU ĐẾM 30s, CHỜ TAG 04');
   return true;
 }
 checkTarget(area,t=performance.now()){
   if(this.is_finished)return;

   if(this.key==='b03'){
     const a=Number(area||this.cachedArea||0);
     if(!(a>0))return;
     this.cachedArea=a;

     // Timer B03 da duoc kich hoat ngay khi nhan TAG 32 trong handle().
     renderPositionMonitor(this.key,a,null,'STOP');

     if(!this.positionConfirmedByUser)showPositionConfirm(true,this.key);

     // B03 vẫn có luật vị trí ±5% như điểm dừng: CHƯA ĐẾN / ĐÚNG VỊ TRÍ / QUÁ VỊ TRÍ.
     if(this.positionReferenceArea>0){
       const ev=comparePositionReference(this.key,a);
       if(ev){
         const changed=this.positionResult!==ev.result;
         this.positionResult=ev.result;
         this.positionCorrect=(ev.result==='DUNG_VI_TRI');

         if(changed){
           if(ev.result==='QUA_VI_TRI'){
             this.playErrorSequence('quavitri.mp3','Quá vị trí');
           }else if(ev.result==='CHUA_DEN'){
             this.audio('chuaden.mp3');
           }else if(ev.result==='DUNG_VI_TRI'){
             this.audio('dung.mp3');
           }
           renderPositionMonitor(this.key,a,ev);

           set('status',
             ev.result==='DUNG_VI_TRI'
               ? `✅ B03 — ĐÚNG VỊ TRÍ (${Math.round(ev.currentArea)})`
               : ev.result==='CHUA_DEN'
                 ? `⚠️ B03 — CHƯA ĐẾN VỊ TRÍ (${Math.round(ev.currentArea)})`
                 : `⛔ B03 — QUÁ VỊ TRÍ (${Math.round(ev.currentArea)}) — THI TRƯỢT`
           );

           event('POSITION_COMPARE',{
             course:this.key,
             refArea:Math.round(ev.ref),
             currentArea:Math.round(ev.currentArea),
             minAllowed:Math.round(ev.min),
             maxAllowed:Math.round(ev.max),
             tolerancePct:5,
             result:ev.result,
             audio:ev.audio||'none',
             followedBy:ev.result==='QUA_VI_TRI'?'thitruot.mp3':null
           });
         }
       }
     }else{
       renderPositionMonitor(this.key,a,null,'STOP');
       set('status',`B03 — DIỆN TÍCH HIỆN TẠI: ${Math.round(a)} — CHỜ ADMIN XÁC NHẬN MỐC`);
     }
     return;
   }

   if(isPositionRuleCourse(this.key)){
     const a=this.cachedArea>0?this.cachedArea:area;
     const checkTag=Number(this.d.check||0);

     // TAG kiểm tra + ổn định: phát DỪNG XE một lần.
     if(!this.stopConfirmed){
       this.stopConfirmed=true;
       this.positionChecked=true;
       this.positionReferenceTag=checkTag;
       this.audio('dungxe.mp3');
       event('POSITION_STOP_CONFIRMED',{
         course:this.key,
         tag:checkTag,
         area:Math.round(a),
         stableMs:STABLE_MS
       });
     }

     renderPositionMonitor(this.key,a,null,'STOP');

     // ADMIN xác nhận và lưu diện tích chuẩn trên chính điện thoại này.
     if(!this.positionConfirmedByUser)showPositionConfirm(true,this.key);

     // Nếu chưa có mốc: chờ người dùng nhấn nút.
     if(this.positionReferenceArea>0){
       const ev=comparePositionReference(this.key,a);
       if(ev){
         const changed=this.positionResult!==ev.result;
         this.positionResult=ev.result;
         this.positionCorrect=(ev.result==='DUNG_VI_TRI');

         if(changed){
           if(ev.audio)this.audio(ev.audio);
           else if(ev.result==='DUNG_VI_TRI')this.audio('dung.mp3');
           renderPositionMonitor(this.key,a,ev);

           set('status',
             ev.result==='DUNG_VI_TRI'
               ? `✅ ${this.key.toUpperCase()} — ĐÚNG VỊ TRÍ (${Math.round(ev.currentArea)})`
               : ev.result==='CHUA_DEN'
                 ? `⚠️ ${this.key.toUpperCase()} — CHƯA ĐẾN VỊ TRÍ (${Math.round(ev.currentArea)})`
                 : `⚠️ ${this.key.toUpperCase()} — QUÁ VỊ TRÍ (${Math.round(ev.currentArea)})`
           );

           event('POSITION_COMPARE',{
             course:this.key,
             refArea:Math.round(ev.ref),
             currentArea:Math.round(ev.currentArea),
             minAllowed:Math.round(ev.min),
             maxAllowed:Math.round(ev.max),
             tolerancePct:5,
             result:ev.result,
             audio:ev.audio||'none'
           });
         }
       }
     }else{
       renderPositionMonitor(this.key,a,null,'STOP');
       set('status',`${this.key.toUpperCase()} — DIỆN TÍCH HIỆN TẠI: ${Math.round(a)} — CHỜ ADMIN XÁC NHẬN MỐC`);
     }
     return;
   }
 }
 rollback(area){
   const a=Number(area||0);
   if(!(a>0)||this.areaHistory.length<5||this.warnedRollback)return;
   const prior=this.areaHistory.slice(0,-1);
   if(!prior.length)return;
   const avg=prior.reduce((sum,v)=>sum+v,0)/prior.length;
   // Dấu hiệu tụt dốc: diện tích TAG 32 giảm mạnh so với trung bình các mẫu trước đó.
   if(a<avg*0.9){
     this.warnedRollback=true;
     this.playErrorSequence('tutdoc.mp3','Tụt dốc');
     event('B03_ROLLBACK',{tag:this.d.check,area:Math.round(a),averagePriorArea:Math.round(avg),threshold:Math.round(avg*0.9)});
     set('status','⛔ B03 — PHÁT HIỆN TỤT DỐC — THI TRƯỢT');
   }
 }
 areaResult(a){let result='PASS';if(a<this.d.areaMin){result='EARLY';this.audio('chuaden.mp3')}else if(a<=this.d.areaMax){this.audio('dung.mp3')}else{result='LATE';this.audio('quavitri.mp3')}this.result=result;event('TARGET_RESULT',{course:this.key,area:Math.round(a),areaMin:this.d.areaMin,areaMax:this.d.areaMax,result});}
 finish(result='PASS',message='Hoàn thành'){if(this.is_finished)return;this.result=result;this.is_finished=true;event('COURSE_COMPLETED',{course:this.key,result,message});set('status',result==='PASS'||result==='FINAL'?'ĐẠT':'CẢNH BÁO');}
}

class ExamEngine{
 constructor(){this.rules=ORDER.map(k=>new CourseRule(k));this.ruleByKey=Object.fromEntries(this.rules.map(r=>[r.key,r]));this.current=null;this.index=-1;this.lastAnnounce=-1;this.lastChecked=-1;this.lastCx=-1;this.lastCy=-1;this.lastArea=0;this.stableAt=0;this.result='RUNNING';this.startedAt=Date.now();this.initAtForCommand=this.startedAt;this.events=[];this.emergencySpot=this.nextEmergencySpot();this.emergencyTriggered=false;this.emergencyPendingAt=0;this.tagLockUntil=0;this.totalElapsed=0;this.total18StartAt=0;this.total18DeadlineAt=0;this.tag141Seen=false; this.tag141ResetAt=0; this.tag141ResetDone=false; this.tag141Latched=false; this.tag141AbsentAt=0;this.total18Expired=false;this.total18NextReminderAt=0;this.ktAutoResetDone=false;}
 startTotal18(){
   if(this.total18StartAt||this.tag141Seen)return false;
   const startAt=performance.now();
   this.total18StartAt=startAt;
   this.total18DeadlineAt=startAt+18*60*1000;
   this.total18Expired=false;
   this.total18NextReminderAt=0;
   set('totalTimer','18:00');set('totalTimerBig','18:00');set('totalClockHint','Bắt đầu khi phát báo bài B01');
   startTotal18Ticker(this);
   event('TOTAL18_STARTED',{source:'B01_baobai',totalLimitMs:18*60*1000});
   return true;
 }
 nextEmergencySpot(){const spots=['b05','b10','b12'];let i=Number(localStorage.getItem('sahinh_thkc_index_v2')||0);localStorage.setItem('sahinh_thkc_index_v2',String((i+1)%spots.length));return spots[i%spots.length]}
 announce(id,t){if(t<this.tagLockUntil)return false;const idx=ORDER.findIndex(k=>COURSE_DEFS[k].announce===id);if(idx<0)return false;if(id===this.lastAnnounce)return false;const outOfOrder=this.index>=0&&idx!==this.index+1;if(outOfOrder&&activeExamMode==='official'){if(activeOfficialExamId&&!officialExamLocked&&idx>this.index+1){event('OFFICIAL_WRONG_SEQUENCE',{course:this.current?.key||ORDER[this.index],tag:id,nextCourse:ORDER[idx],expectedCourse:ORDER[this.index+1],faultAudio:'THKC/saiquytrinh.mp3',penalty:-25,directFail:true,message:'Đi sai quy trình, không đúng thứ tự bài'});}return false;}if(outOfOrder&&activeExamMode!=='practice')return false;const key=ORDER[idx];this.index=idx;this.current=this.ruleByKey[key];this.current.init(t);if(key==='KT')this.ktAutoResetDone=false;this.lastAnnounce=id;this.lastChecked=-1;this.lastCx=this.lastCy=-1;this.lastArea=0;this.stableAt=0;set('course',key.toUpperCase());
    showPositionConfirm(isPositionRuleCourse(key),key);
    $('positionMonitor')?.classList.add('hidden');
    event('COURSE_ANNOUNCED',{course:key,tag:id,positionAdminButtonVisible:isPositionRuleCourse(key)});if(key===this.emergencySpot&&!this.emergencyTriggered){this.emergencyPendingAt=t+5000;event('THKC_SCHEDULED',{course:key,delayMs:5000})}if(key==='b01')this.tagLockUntil=t+20000;return true}
 handle(d,t){if(this.result!=='RUNNING')return;if(t<this.tagLockUntil)return;const id=d.id;set('tag',id);
   // B08/B12: TAG báo bài kế tiếp cũng kết thúc bộ đếm phụ 120s.
   // Chỉ dừng đồng hồ; việc chuyển bài vẫn do announce() xử lý theo đúng thứ tự.
   if(this.current&&(this.current.key==='b08'||this.current.key==='b12')&&
      this.current.repeat120Active&&this.current.repeatStartDeadlineAt>0&&!this.current.repeatStartDone){
     const nextKey=ORDER[this.index+1];
     const nextAnnounce=nextKey?Number(COURSE_DEFS[nextKey].announce):NaN;
     if(Number(id)===nextAnnounce){
       const prev=this.current;
       prev.repeatStartDone=true;
       prev.repeatStartDeadlineAt=0;
       prev.repeat120Active=false;
       set('courseTimer','00s');
       event('REPEAT_120S_STOP',{course:prev.key,reason:'NEXT_COURSE_TAG_DETECTED',nextCourse:nextKey,nextAnnounceTag:nextAnnounce,appVersion:DEPLOY_VERSION});
       event('REPEAT_SEQUENCE_EXIT_TO_NEXT_COURSE',{course:prev.key,nextCourse:nextKey,tag:id});
     }
   }
      // Thi chính thức: TAG bài kế tiếp xuất hiện trước TAG xác nhận ghép xe là lỗi loại trực tiếp.
   if(activeExamMode==='official'&&activeOfficialExamId&&!officialExamLocked&&this.current){
     const ck=String(this.current.key||'').toLowerCase();
     const checkSeen=(engine?.events||[]).some(e=>e.type==='CHECK_TAG_DETECTED'&&String(e.course||'').toLowerCase()===ck&&Number(e.checkTag)===(ck==='b08'?82:123));
     if(ck==='b08'&&Number(id)===9&&!checkSeen){event('B08_NO_GHEP_XE',{course:'b08',tag:9,requiredTag:82,faultText:'Không ghép xe',penalty:-25,directFail:true,message:'TAG 09 trước TAG 82'});return;}
     if(ck==='b12'&&Number(id)===13&&!checkSeen){event('B12_NO_GHEP_XE',{course:'b12',tag:13,requiredTag:123,faultText:'Không ghép xe',penalty:-25,directFail:true,message:'TAG 13 trước TAG 123'});return;}
   }
   // LUYỆN TẬP: nếu camera bỏ lỡ TAG báo bài 14, TAG 141 vẫn có thể mở bài KT.
   // Thi chính thức giữ nguyên quy trình nghiêm ngặt, không tự bỏ qua TAG báo bài.
   if(id===141&&activeExamMode==='practice'&&(!this.current||this.current.key!=='KT')){
     const ktIndex=ORDER.indexOf('KT');
     this.index=ktIndex;this.current=this.ruleByKey.KT;this.current.init(t);this.lastAnnounce=COURSE_DEFS.KT.announce;
     this.lastChecked=-1;this.lastCx=this.lastCy=-1;this.lastArea=0;this.stableAt=0;
     set('course','KT');showPositionConfirm(false);
     event('COURSE_ANNOUNCED',{course:'KT',tag:141,announceTagMissed:true,mode:'practice'});
   }
   // THI CHÍNH THỨC: TAG 141 chỉ hợp lệ khi đã vào đúng bài KT (bài 14).
   // Không cho TAG kết thúc xuất hiện sớm làm reset hoặc chốt nhầm lượt thi.
   if(id===141&&activeExamMode==='official'&&(!this.current||this.current.key!=='KT'||this.index!==ORDER.length-1)){
      event('OFFICIAL_TAG_141_IGNORED_WRONG_SEQUENCE',{tag:141,currentCourse:this.current?.key||'',courseIndex:this.index,expectedCourse:'KT'});
      set('status','CẢNH BÁO — TAG 141 CHƯA ĐÚNG TRÌNH TỰ, CHƯA KẾT THÚC LƯỢT THI');
      return;
   }
   // B08/B12: không mở khóa TAG lần 2 chỉ vì thấy TAG khác hoặc mất 1 frame.
   // Việc xác nhận TAG lần 1 đã rời khung được debounce trong update().
   if(id===141&&!this.tag141Latched&&!this.tag141Seen){
      const wasExpired=this.total18Expired;
      this.tag141Latched=true;
      this.tag141AbsentAt=0;
      this.tag141Seen=true;
      this.total18NextReminderAt=0;
      this.tag141ResetAt=t+3000;
      this.tag141ResetDone=false;
      stopTotal18Ticker();
      event('TAG_141_SEEN',{atMs:Math.max(0,t-(this.total18StartAt||t)),before18Min:!this.total18DeadlineAt||t<=this.total18DeadlineAt,after18Min:wasExpired,autoResetDelayMs:3000,audioIndependent:true,oneShot:true});
      set('status','ĐÃ NHẬN TAG 141 — TỰ ĐỘNG RESET SAU 3 GIÂY');
      if(wasExpired) event('TOTAL18_REMINDER_STOP',{reason:'TAG_141_SEEN'});
    }
    this.announce(id,t);if(!this.current)return;const key=this.current.key;
    // TAG 32 chi can duoc detector nhan mot lan de bat dau timer B03.
    // Tu day ve sau timer chi cho TAG 04 ket thuc, khong can TAG 32 con trong hinh.
    if(key==='b03'&&Number(id)===32)this.current.startB03TimerOnTag32(t);
    const ret=this.current.process(id,d.area,true,d.center,t);if(this.current.d.check===id||COURSE_DEFS[key].check===id){
      const cfg=getPositionTagStability(key);
      const moved=this.lastCx<0?0:Math.hypot(d.center.x-this.lastCx,d.center.y-this.lastCy);
      const ad=Math.abs(d.area-this.lastArea);
      this.lastCx=d.center.x;this.lastCy=d.center.y;this.lastArea=d.area;
      const stableFrame=moved<cfg.centerMove&&ad<cfg.areaDelta;
      if(stableFrame){
        if(!this.stableAt)this.stableAt=t;
        const stable=t-this.stableAt;
        set('stable',`${(stable/1000).toFixed(1)}s`);
        if(stable>=cfg.stableMs&&this.lastChecked!==id){
          this.lastChecked=id;this.current.checkTarget(d.area,t);this.stableAt=0;
        }
      }else this.stableAt=0;
    }
   if(this.current.is_finished){
     const finished=this.current.key;
     if(finished==='KT'){
        this.result='COMPLETED';
        this.totalElapsed=Date.now()-this.startedAt;
        event('EXAM_COMPLETED',{elapsedMs:this.totalElapsed,result:'COMPLETED',trigger:'TAG_141_DETECTED'});
        set('status','ĐÃ NHẬN TAG 141 — ĐANG CHỜ RESET 3 GIÂY');
        set('course','KT');
        hideSecondaryTimer();
        set('courseTimer','--');
      
       set('status',this.current.result==='PASS'?'ĐẠT — TIẾP TỤC BÀI TIẾP THEO':'CÓ LỖI — TIẾP TỤC BÀI TIẾP THEO');
       if(finished==='b01' && this.total18StartAt && !this.tag141Seen){
         // TAG 111 chỉ kết thúc B01, tuyệt đối không kết thúc bộ đếm 18 phút.
         const remain=Math.max(0,this.total18DeadlineAt-t); set('totalTimer',fmtTotal18Countdown(this.total18DeadlineAt,t));
         event('B01_FINISHED_GLOBAL_TIMER_CONTINUES',{remainMs:remain});
       }
       const rb=$('retryBtn');if(rb){if(activeExamMode==='official')rb.classList.add('hidden');else rb.classList.remove('hidden');}
       this.current=null;
     }
   }
 }
  finalizeKTAfterAudio(t=performance.now()){ return false; }
  resetAfterTag141(t=performance.now()){
    if(this.tag141ResetDone || !this.tag141Seen) return false;
    this.tag141ResetDone=true; this.tag141ResetAt=0;
    this.rules.forEach(rule=>rule.reset());
    this.current=null; this.result='RUNNING';
    this.index=-1; this.lastAnnounce=-1; this.lastChecked=-1;
    this.lastCx=-1; this.lastCy=-1; this.lastArea=0; this.stableAt=0;
    this.tag141Seen=false;
    this.total18StartAt=0; this.total18DeadlineAt=0; this.total18Expired=false; this.total18NextReminderAt=0;
    this.startedAt=Date.now(); this.initAtForCommand=this.startedAt; this.totalElapsed=0;
    this.emergencyTriggered=false; this.emergencyPendingAt=0; this.tagLockUntil=t+2500;
    if(activeExamMode==='practice') this.emergencySpot=this.nextEmergencySpot();
    stopTotal18Ticker(); hideSecondaryTimer();
    set('course','CHỜ TAG 01'); set('tag','--'); set('timer','00:00'); set('stable','0.0s'); set('courseTimer','--');
    set('totalTimer','18:00'); set('totalTimerBig','18:00'); set('totalClockHint','Bắt đầu khi phát báo bài B01');
    showPositionConfirm(false);
    event('RESET_ALL_AFTER_TAG_141',{nextCourse:'b01',nextTag:1,cameraKept:true,timersReset:true,allCourseRulesReset:true,tagLockMs:2500,trigger:'TAG_141_PLUS_3000MS',audioIndependent:true,thkcNextRound:activeExamMode==='practice'?this.emergencySpot:null});
    event('AUTO_RESET_AFTER_KT',{nextCourse:'b01',nextTag:1,trigger:'TAG_141_PLUS_3000MS',audioIndependent:true});
    set('status','ĐÃ RESET VÒNG THI — CHỜ TAG 01'); alertMsg('ĐÃ TỰ ĐỘNG RESET — CHỜ TAG 01',3000);
    return true;
  }
 update(t,detectedTagIds=[]){
    // Giữ latch khi TAG 141 còn trong hình; chỉ cho phép lượt mới sau khi TAG rời camera ổn định 500ms.
    const tag141StillVisible=Array.isArray(detectedTagIds)&&detectedTagIds.some(id=>Number(id)===141);
    if(this.tag141Latched){
      if(tag141StillVisible)this.tag141AbsentAt=0;
      else if(!this.tag141AbsentAt)this.tag141AbsentAt=t;
      else if(t-this.tag141AbsentAt>=500){this.tag141Latched=false;this.tag141AbsentAt=0;event('TAG_141_LATCH_RELEASED',{absentMs:500});}
    }
    if(this.tag141Seen && this.tag141ResetAt>0 && t>=this.tag141ResetAt){
      if(activeExamMode==='official'&&activeOfficialExamId&&!officialExamLocked){
        // THI CHÍNH THỨC: TAG 141 là tín hiệu chốt lượt. Tính điểm và chụp toàn bộ sự kiện
        // trước khi khóa engine; tuyệt đối không chạy reset vòng như chế độ luyện tập.
        const finalEvents=(this.events||[]).slice(-500);
        const finalScore=currentOfficialScore();
        const elapsedMs=Math.max(0,Date.now()-this.startedAt);
        this.tag141ResetDone=true;this.tag141ResetAt=0;this.result='COMPLETED';
        event('EXAM_COMPLETED',{elapsedMs,result:'COMPLETED',trigger:'TAG_141_DETECTED',score:finalScore,events:finalEvents});
        stopTotal18Ticker();stopOfficialProgress();
        set('status','ĐÃ NHẬN TAG 141 — ĐANG KIỂM TRA ĐIỂM VÀ CHỐT KẾT QUẢ');
        return;
      }
      this.resetAfterTag141(t); return;
    }
   if(this.result!=='RUNNING')return;
   if(this.emergencyPendingAt&&t>=this.emergencyPendingAt&&!this.emergencyTriggered){
     this.emergencyPendingAt=0;this.emergencyTriggered=true;this.tagLockUntil=t+10000;
     event('THKC_TRIGGERED',{spot:this.emergencySpot});
     alertMsg('🚨 TÌNH HUỐNG KHẨN CẤP — DỪNG XE NGAY',10000);
     play('THKC','THKC.mp3','CÒI KHẨN CẤP — DỪNG XE NGAY');
   }
   set('timer',fmt(Date.now()-this.startedAt));
   // TỔNG 18 PHÚT: tính từ lúc phát baobai.mp3, áp dụng cho toàn bộ bài thi.
   // Khi thấy TAG 141 thì dừng kiểm soát timeout 18 phút.
   // INVARIANT: total18StartAt chỉ được set một lần bởi B01/baobai.mp3; các TAG/Bài sau không reset.
   if(this.total18StartAt&&!this.tag141Seen&&!this.total18Expired){
     const remain=Math.max(0,this.total18DeadlineAt-performance.now());
     // Đồng hồ tổng được điều khiển bởi total18Ticker độc lập với detector.
     if(remain<=0){
       this.total18Expired=true;
       set('totalTimer','00:00');set('totalTimerBig','00:00');set('totalClockHint','Đã hết 18 phút — đang chờ TAG 141');
       stopTotal18Ticker();
       if(!this.total18NextReminderAt){
         this.total18NextReminderAt=t;
         event('TOTAL_18MIN_TIMEOUT',{message:'Hết 18 phút nhưng chưa thấy TAG 141'});
         set('status','⛔ HẾT 18 PHÚT — CHƯA THẤY TAG 141 — NHẮC MỖI 5 GIÂY');
         set('courseTimer','HẾT GIỜ');
         alertMsg('⏰ HẾT 18 PHÚT — CHƯA THẤY TAG 141',7000);
       }
     }
   }

   // Sau khi hết 18 phút: phát "Quá tổng thời gian" ngay và lặp lại mỗi 5 giây
   // cho đến khi camera nhận TAG 141. Không dừng camera/engine để vẫn có thể nhận TAG 141.
   if(this.total18Expired&&!this.tag141Seen&&this.total18NextReminderAt&&t>=this.total18NextReminderAt){
     playSharedAudio('quatong.mp3');
     event('TOTAL18_REMINDER',{intervalMs:5000,atMs:t-(this.total18StartAt||t)});
     this.total18NextReminderAt=t+5000;
     set('status','⛔ QUÁ TỔNG THỜI GIAN — CHỜ TAG 141');
   }
   // B08/B12: MỘT luồng timer 120s chung, độc lập với camera/detector.
   // Không phụ thuộc startedAt và không bị tắt bởi việc hụt 1-2 frame.
   if(this.current&&(this.current.key==='b08'||this.current.key==='b12')&&
      this.current.repeat120Active&&this.current.repeatStartDeadlineAt>0&&!this.current.repeatStartDone){
     // Dùng toàn bộ TAG detector nhìn thấy trong frame, không chỉ TAG gần nhất.
     // Nếu TAG vào bài vẫn còn trong khung nhưng TAG kiểm tra gần hơn, không được mở khóa lần 2.
     const startTagStillVisible=Array.isArray(detectedTagIds) &&
       detectedTagIds.some(id=>Number(id)===Number(this.current.d.start));
     if(startTagStillVisible){
       this.current.repeatStartLastSeenAt=t;
     }else if(this.current.repeatStartWaitingReturn && this.current.repeatStartLastSeenAt>0 &&
        t-this.current.repeatStartLastSeenAt>=800){
       this.current.repeatStartWaitingReturn=false;
       event('REPEAT_START_TAG_LOST_DEBOUNCED',{
         course:this.current.key,
         startTag:this.current.d.start,
         lostMs:Math.round(t-this.current.repeatStartLastSeenAt),
         allDetectedTagsChecked:true
       });
       set('status',`${this.current.key.toUpperCase()} — TAG đầu đã rời khung 800ms — chờ TAG kiểm tra rồi TAG vào bài lần 2`);
     }
     const remainRepeat=Math.max(0,this.current.repeatStartDeadlineAt-t);
     const sec=Math.ceil(remainRepeat/1000);
     set('courseTimer',`${sec}s`);
     showSecondaryTimer('⏱ THỜI GIAN PHỤ — 120 GIÂY',remainRepeat,`${this.current.key.toUpperCase()} — chờ TAG ${this.current.d.check}, sau đó TAG ${this.current.d.start} lần 2`);
     if(remainRepeat<=0&&!this.current.is_finished){
       this.current.audio('quatg1.mp3');
       // Quá 120s chỉ là cảnh báo, KHÔNG khóa luồng xử lý TAG 82/123.
       // repeatStartDone chỉ dùng cho trạng thái kết thúc thật sự; nếu bật ở đây,
       // repeatTimedNoPosition() sẽ return FINISHED và TAG kiểm tra không phát DUNGXE.
       this.current.repeatStartDone=false;
       this.current.repeatStartDeadlineAt=0;
       this.current.repeat120Active=false;
       if(activeExamMode==='practice'){
         this.current.practiceRepeat120Warned=true;
         this.current.practiceRepeat120DeadlineAt=0;
       }
       event('POSITION_RULE_120S_TIMEOUT',{
         course:this.current.key,
         startTag:this.current.d.start,
         message:'Quá 120 giây — chỉ cảnh báo, tiếp tục chờ TAG kiểm tra và TAG vào bài lần 2'
       });
       set('status',`${this.current.key.toUpperCase()} — QUÁ 120s — PHÁT QUATG1 — TIẾP TỤC CHỜ TAG`);
     }
   }else if(this.current&&this.current.startedAt){
     if((this.current.key==='b04'||this.current.key==='b06')&&this.current.state===1){
       const remain120=Math.max(0,120000-(t-this.current.startedAt));
       const sec120=Math.ceil(remain120/1000);
       set('courseTimer',`${sec120}s`);
       showSecondaryTimer('⏱ THỜI GIAN PHỤ — 120 GIÂY',remain120,`${this.current.key.toUpperCase()} — chờ TAG ${this.current.d.end}`);
       if(remain120<=0&&!this.current.warnedTimeout){
         this.current.warnedTimeout=true;
         this.current.audio('quatg1.mp3');
         event('TIMED_WARNING_ONLY',{course:this.current.key,endTag:this.current.d.end,limitMs:120000,audio:'quatg1.mp3',continueExam:true,source:'engine.update'});
         set('status',`${this.current.key.toUpperCase()} — HẾT 120s — CẢNH BÁO, TIẾP TỤC THI`);
       }
     }else if(this.current.key==='KT'&&this.current.state===1&&this.current.ktFinishAt>0&&t>=this.current.ktFinishAt&&!this.current.ktFinishStarted&&!this.current.ktFinalizing){
       // KT completion timer is independent of camera/tag visibility.
       this.current.kt(null,false,t);
     // Bộ đếm B03 chạy ở cả hai chế độ; chỉ phần xử lý kết quả cuối lượt
     // mới phân biệt THI CHÍNH THỨC và LUYỆN TẬP.
     }else if(this.current.key==='b03' && this.current.delayAt>0){
       const remain30=Math.max(0,30000-(t-this.current.delayAt));
       const sec=Math.ceil(remain30/1000);
       set('courseTimer',`${sec}s`);
       showSecondaryTimer('⏱ THỜI GIAN PHỤ — 30 GIÂY',remain30,'B03 — chờ TAG 04 để dừng đếm');
       if(remain30<=0 && !this.current.warnedTimeout && !this.current.is_finished){
         this.current.warnedTimeout=true;
         this.current.audio('qua30s.mp3');
         event('B03_TIMEOUT_30S',{stopTag:4,afterMs:30000});
         set('status','⛔ B03 — QUÁ 30s — CHƯA THẤY TAG 04');
         this.current.finish('TIMEOUT','Không thấy TAG 04 trong 30 giây');
       }
     }else if(this.current.key==='b01'){
       if(this.current.state===1){
         const remain=Math.max(0,20000-(t-this.current.startedAt));
         set('courseTimer',`${Math.ceil(remain/1000)}s`);
         hideSecondaryTimer();
         set('startBtn',`⏳ ĐỢI XUẤT PHÁT — ${Math.ceil(remain/1000)}s`);
         if(remain<=0){this.current.b01(null,true,t);this.tagLockUntil=0;set('status','ĐÃ PHÁT LỆNH XUẤT PHÁT — CHỜ TAG 02 (30s)');}
       }else if(this.current.state===2){
         const remain30=Math.max(0,30000-(t-this.current.startedAt));
         const sec=Math.ceil(remain30/1000);
         set('courseTimer',`${sec}s`);
         showSecondaryTimer('⏱ THỜI GIAN PHỤ — 30 GIÂY',remain30,'B01 — chờ TAG 02');
         if(remain30<=0&&!this.current.is_finished){
           this.current.b01(null,true,t);
         }
       }
     }else{
       hideSecondaryTimer();
       const remain=Math.max(0,this.current.d.limit*1000-(t-this.current.startedAt));
       set('courseTimer',`${Math.ceil(remain/1000)}s`);
     }
   }else{
     hideSecondaryTimer();
   }
   // KT hoàn tất bất đồng bộ sau khi MP3 kết thúc; không đợi camera nhận TAG khác.
 }
}
function fmtTotal18Countdown(deadlineMs, nowMs){
  const remainingMs=Math.max(0,deadlineMs-nowMs);
  const totalSec=Math.max(0,Math.ceil(remainingMs/1000));
  const mm=Math.floor(totalSec/60);
  const ss=totalSec%60;
  return `${mm}:${String(ss).padStart(2,'0')}`;
}
function fmt(ms){const s=Math.floor(ms/1000),m=Math.floor(s/60),ss=s%60;return `${String(m).padStart(2,'0')}:${String(ss).padStart(2,'0')}`}

function switchAppTab(tab){
  const exam=$('examTabPanel'), teacher=$('teacherTabPanel');
  const eb=$('tabExamBtn'), tb=$('tabTeacherBtn');
  const isTeacher=tab==='teacher';
  if(exam)exam.classList.toggle('hidden',isTeacher);
  if(teacher)teacher.classList.toggle('hidden',!isTeacher);
  if(eb)eb.classList.toggle('active',!isTeacher);
  if(tb)tb.classList.toggle('active',isTeacher);
}
function initAppTabs(){
  const tabs=$('appTabs');
  if(!tabs)return;
  $('tabExamBtn')?.addEventListener('click',()=>switchAppTab('exam'));
  $('tabTeacherBtn')?.addEventListener('click',()=>switchAppTab('teacher'));
}
initAppTabs();

function speakOfficialWelcome(sbd){
  // Phát lời chào bằng giọng đọc tiếng Việt của trình duyệt; không phụ thuộc file MP3 riêng.
  if(!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance==='undefined'){
    set('status','ĐÃ VÀO THI — THIẾT BỊ KHÔNG HỖ TRỢ GIỌNG ĐỌC');
    return false;
  }
  try{
    window.speechSynthesis.cancel();
    const digits=officialSbdSpeechDigits(sbd);
    const utterance=new SpeechSynthesisUtterance(`Chào mừng bạn, số báo danh ${digits}, đến với kỳ sát hạch tại Trung tâm Dạy nghề Thanh Long Đỏ, chúc bạn thi đạt.`);
    utterance.lang='vi-VN';
    utterance.rate=0.88;
    utterance.pitch=1;
    const voices=window.speechSynthesis.getVoices();
    const viVoice=voices.find(v=>/^vi(-|_)?VN$/i.test(v.lang)) || voices.find(v=>/^vi/i.test(v.lang));
    if(viVoice) utterance.voice=viVoice;
    window.speechSynthesis.speak(utterance);
    return true;
  }catch(err){console.warn('Không phát được lời chào thi:',err);return false;}
}

async function startExam(){
  switchAppTab('exam');
  showLocalVehicleProfile();
  stopTotal18Ticker();
  showPositionConfirm(false);
  if(!window.currentTeacher){alertMsg('Chưa đăng nhập giáo viên');return}
  if(activeExamMode==='official'){
    try{await loadOfficialPenaltyRuleState();}
    catch(e){alertMsg('Không thể tải cấu hình lỗi trừ điểm ADMIN. Chưa bắt đầu thi để tránh chấm sai. '+(e.message||''),7000);return;}
  }else{officialPenaltyRuleState=null;}
  const sb=$('startBtn');
  // Chuyển ngay sang trạng thái ĐỢI XUẤT PHÁT khi bấm nút.
  if(sb){sb.disabled=true;sb.textContent='⏳ ĐỢI XUẤT PHÁT';sb.classList.add('running')}
  set('status','ĐỢI XUẤT PHÁT — ĐANG MỞ CAMERA');
  const rb=$('retryBtn');if(rb)rb.classList.remove('hidden');
  if(!await openCamera()){
    if(sb){sb.disabled=false;sb.textContent=activeExamMode==='official'?'▶ XÁC NHẬN — VÀO THI':'▶ BẮT ĐẦU';sb.classList.remove('running')}
    return
  }
  const audioOk=await unlockAudio();
  if(!audioOk){
    if(sb){sb.disabled=false;sb.textContent=activeExamMode==='official'?'▶ XÁC NHẬN — VÀO THI':'▶ BẮT ĐẦU';sb.classList.remove('running')}
    return
  }
  if(activeExamMode==='official'){
    if(!selectedCandidate||officialExamLocked){alertMsg('Không có học viên hợp lệ hoặc lượt thi đã khóa.');stopCamera();if(sb){sb.disabled=false;sb.classList.remove('running')}return;}
    try{const br=await apiPost({action:'beginexam',token:window.currentTeacher.token,sbd:selectedCandidate.sbd}),bd=br.data||br;if(!(br.success===true||br.ok===true)||bd.ok===false)throw Error(bd.message||br.message||'Không thể bắt đầu lượt thi');activeOfficialExamId=bd.examId;}
    catch(e){stopCamera();if(sb){sb.disabled=false;sb.textContent='▶ XÁC NHẬN — VÀO THI';sb.classList.remove('running')}alertMsg(e.message||'Không thể xác nhận trạng thái thi trên máy chủ.');return;}
  }
  nearestHeld=null;nearestSwitchAt=0;
  engine=new ExamEngine();
  event('APP_VERSION_SESSION',{appVersion:DEPLOY_VERSION,mode:activeExamMode||'practice',vehicleId:getLocalVehicleId(),b11DistanceMeters:getLocalB11Distance(),thkcSpot:engine.emergencySpot});
  if(activeExamMode==='official'){startOfficialProgress();renderOfficialStudentInfo();speakOfficialWelcome(selectedCandidate?.sbd);}
  set('status','ĐỢI XUẤT PHÁT — CHỜ TAG 01');
  set('course','WAITING');set('tag','--');set('timer','00:00');set('stable','0.0s');set('courseTimer','--');hideSecondaryTimer();set('totalTimer','18:00');set('totalTimerBig','18:00');set('totalClockHint','Bắt đầu khi phát báo bài B01');
  persist();event('EXAM_STARTED',{teacher:window.currentTeacher});alertMsg('🚗 BẮT ĐẦU — CHỜ TAG 01');
}
async function retryExam(){
  if(activeExamMode==='official'){alertMsg('Không thể tự thi lại ở chế độ thi chính thức. Chỉ ADMIN mới được mở khóa học viên.');return;}
  switchAppTab('exam');
  showLocalVehicleProfile();
  stopTotal18Ticker();
  showPositionConfirm(false);
  const rb=$('retryBtn');
  const sb=$('startBtn');
  if(rb){rb.disabled=true;rb.textContent='⏳ ĐANG THI LẠI...';}
  try{
    // Dừng phiên cũ + audio + camera.
    if(activeAudio){try{activeAudio.pause();activeAudio.currentTime=0;}catch(_){} }
    activeAudio=null;
    if(engine){engine.result='STOPPED';}
    stopCamera();
  }catch(e){console.warn('Retry cleanup:',e)}

  // Xóa hoàn toàn phiên cũ để không còn bộ đếm/khóa TAG cũ.
  engine=null;
  try{localStorage.removeItem('sahinh_exam_v2')}catch(_){}
  set('course','WAITING');
  set('tag','--');
  set('status','ĐANG THI LẠI — CHUẨN BỊ NHẬN TAG 01');
  set('timer','00:00');
  set('stable','0.0s');
  set('courseTimer','--');
  hideSecondaryTimer();
  set('totalTimer','18:00');set('totalTimerBig','18:00');set('totalClockHint','Bắt đầu khi phát báo bài B01');
  const alert=$('alert');
  if(alert){alert.classList.add('hidden');alert.textContent='';}
  try{clearOverlay()}catch(_){}

  // THI LẠI = bắt đầu lại ngay, không cần bấm BẮT ĐẦU lần nữa.
  if(sb){
    sb.style.display=window.currentTeacher?'block':'none';
    sb.textContent='⏳ ĐỢI XUẤT PHÁT';
    sb.disabled=true;
    sb.classList.add('running');
  }
  try{
    if(!window.currentTeacher) throw Error('Chưa đăng nhập giáo viên');
    const cameraOk=await openCamera();
    if(!cameraOk) throw Error('Không mở được camera');
    const audioOk=await unlockAudio();
    if(!audioOk) throw Error('Không khởi tạo được audio MP3');
    nearestHeld=null;nearestSwitchAt=0;
    engine=new ExamEngine();
    event('APP_VERSION_SESSION',{appVersion:DEPLOY_VERSION,mode:activeExamMode||'practice',vehicleId:getLocalVehicleId(),b11DistanceMeters:getLocalB11Distance(),thkcSpot:engine.emergencySpot});
    set('status','ĐỢI XUẤT PHÁT — SẴN SÀNG NHẬN TAG 01');
    set('course','WAITING');
    set('tag','--');
    set('timer','00:00');
    set('courseTimer','--');
    hideSecondaryTimer();
    set('totalTimer','18:00');set('totalTimerBig','18:00');set('totalClockHint','Bắt đầu khi phát báo bài B01');
    persist();
    event('RETRY_EXAM',{resetAllTimers:true,nextCourse:'B01',nextTag:1,autoStart:true});
  }catch(e){
    engine=null;
    if(sb){sb.textContent='▶ BẮT ĐẦU';sb.disabled=false;sb.classList.remove('running')}
    set('status','❌ THI LẠI LỖI: '+(e.message||e.name||'Không xác định'));
    alertMsg('❌ THI LẠI LỖI: '+(e.message||e.name||'Không xác định'),7000);
  }finally{
    if(rb){rb.disabled=false;rb.textContent='🔄 THI LẠI';}
  }
}
window.retryExam=retryExam;
function finishLocal(){showPositionConfirm(false);stopTotal18Ticker();if(engine){event('EXAM_STOPPED',{result:'STOPPED'});engine.result='STOPPED';persist()}stopCamera();}
async function loop(t){
  let frameTagIds=[];
  if(video&&video.readyState>=2&&engine&&adapter?.ready&&!processing){
    processing=true;
    try{
      const vw=video.videoWidth||640, vh=video.videoHeight||360;
      if(workCanvas.width!==vw) workCanvas.width=vw;
      if(workCanvas.height!==vh) workCanvas.height=vh;
      workCtx.drawImage(video,0,0,vw,vh);
      const detected=await adapter.detectFrame(workCanvas);
      // Dùng timestamp ngay sau khi detector trả kết quả; t là mốc RAF trước
      // thời gian xử lý ảnh nên có thể làm sai lệch phép đo thời gian TAG 112→113.
      const detectedAt=performance.now();
      const detectedTagIds=Array.isArray(detected)?detected.map(d=>Number(d?.id)).filter(Number.isFinite):[];
      frameTagIds=detectedTagIds;
      const ds=selectNearestTag(detected,detectedAt);
      drawDetections(ds);
      if(ds.length){
        set('tag',ds[0].id);
        set('status','🟢 NHẬN TAG GẦN NHẤT '+ds[0].id);
        engine.handle(ds[0],detectedAt);
      }else{
        // Không được mở khóa TAG lần 2 chỉ vì 1 frame không nhận được TAG.
        // update() sẽ tự giải phóng sau 800ms mất TAG ổn định.
        set('status','🔎 ĐANG QUÉT APRILTAG 36h11...');
      }
      // B08/B12: TAG dừng xe phải được xử lý ngay cả khi không phải TAG gần nhất.
      // Chỉ gọi nhánh xử lý TAG kiểm tra của chính B08/B12; không ảnh hưởng bài khác.
      const current=engine?.current;
      if(current && (current.key==='b08'||current.key==='b12') && current.state===1){
        const checkId=Number(current.d.check);
        const checkDetection=Array.isArray(detected)?detected.find(d=>Number(d?.id)===checkId):null;
        if(checkDetection && (!ds.length || Number(ds[0].id)!==checkId)){
          current.process(checkId,Number(checkDetection.area)||0,true,checkDetection.center,detectedAt);
          event('CHECK_TAG_SEEN_NON_NEAREST',{course:current.key,checkTag:checkId,nearestTag:ds[0]?.id??null});
        }
      }
    }catch(e){
      console.warn('AprilTag detect error',e);
      set('status','LỖI QUÉT TAG — '+(e.message||e.name||'Detector'));
    }finally{processing=false}
  }
  if(engine){engine.update(performance.now(),frameTagIds);}
  raf=requestAnimationFrame(loop);
}

document.addEventListener('DOMContentLoaded',async()=>{
  // Hien thi phien ban ngay tren giao dien PWA; khong can sua HTML goc.
  const versionBadge=document.createElement('div');
  versionBadge.id='sahinhVersionBadge';
  versionBadge.textContent='SA HÌNH AI · '+DEPLOY_VERSION;
  versionBadge.style.cssText='position:fixed;right:10px;top:10px;z-index:9999;padding:6px 10px;border-radius:7px;background:#12345a;color:#fff;font:700 12px Arial,sans-serif;box-shadow:0 2px 8px #0002;pointer-events:none';
  document.body.appendChild(versionBadge);
  showLocalVehicleProfile();
  video=$('video');overlay=$('overlay');overlayCtx=overlay.getContext('2d');workCanvas=document.createElement('canvas');workCtx=workCanvas.getContext('2d',{willReadFrequently:true});
  const KEY='sahinh_teacher_session_v1';
  const id=x=>document.getElementById(x);
  id('practiceModeBtn')?.addEventListener('click',()=>setExamMode('practice'));id('officialExamModeBtn')?.addEventListener('click',()=>setExamMode('official'));id('lookupCandidateBtn')?.addEventListener('click',lookupOfficialCandidate);id('adminResetBtn')?.addEventListener('click',adminUnlockCandidate);
  function show(t){id('loginOverlay').style.display=t?'none':'flex';const tabs=id('appTabs');if(tabs)tabs.classList.toggle('hidden',!t);switchAppTab('exam');setExamMode('practice');if(t){id('startBtn').style.display='block';id('teacherName').textContent='Xin chào, '+(t.hoTen||t.name||'Giáo viên');id('teacherCode').textContent=' • '+(t.maGV||t.code||'');}else{id('startBtn').style.display='none';}}
  let sessionExpiryTimer=0;
  function clearTeacherSession(message){
    if(sessionExpiryTimer){clearInterval(sessionExpiryTimer);sessionExpiryTimer=0;}
    localStorage.removeItem(KEY);window.currentTeacher=null;finishLocal();show(null);
    if(message){const e=id('loginError');e.textContent=message;e.style.display='block';}
  }
  function startDailySessionCheck(){
    if(sessionExpiryTimer)clearInterval(sessionExpiryTimer);
    const check=async()=>{
      const t=window.currentTeacher;
      if(!t||!navigator.onLine)return;
      try{const r=await apiPost({action:'validate',token:t.token});const d=r.data||r;
        if(!(r.success===true||r.ok===true)||d.ok===false)clearTeacherSession(d.message||r.message||'Đã sang ngày mới. Vui lòng đăng nhập lại.');
      }catch(err){/* Giữ phiên khi mạng chập chờn; máy chủ sẽ kiểm tra ngày khi kết nối lại. */}
    };
    check();sessionExpiryTimer=setInterval(check,60000);
  }
  async function doLogin(){
    const u=id('loginUser').value.trim(),p=id('loginPass').value,e=id('loginError');
    if(!u||!p){e.textContent='Nhập tài khoản và mật khẩu.';e.style.display='block';return}
    try{
      const response=await apiPost({action:'login',taiKhoan:u,matKhau:p});
      const d=response.data||response;
      if(!(response.success===true||response.ok===true)||d.ok===false||!d.token)throw Error(d.message||response.message||'Đăng nhập thất bại.');
      const teacher={...(d.teacher||{}),token:d.token,loginAt:Number(d.loginAt||Date.now()),dayKey:d.dayKey||new Date().toLocaleDateString('en-CA')};
      localStorage.setItem(KEY,JSON.stringify(teacher));window.currentTeacher=teacher;show(teacher);e.style.display='none';id('loginPass').value='';startDailySessionCheck();
    }catch(x){e.textContent=x.message||'Đăng nhập thất bại';e.style.display='block'}
  }
  id('teacherLoginForm').onsubmit=e=>{e.preventDefault();doLogin()};
  id('logoutBtn').onclick=async()=>{const t=window.currentTeacher;try{if(t?.token)await apiPost({action:'logout',token:t.token});}catch(_){}clearTeacherSession();};
  window.addEventListener('online',()=>{set('net','● ONLINE');startDailySessionCheck()});window.addEventListener('offline',()=>set('net','● OFFLINE'));
  set('net',navigator.onLine?'● ONLINE':'● OFFLINE');
  // Am thanh la file noi bo cua PWA, khong dong bo tu Drive.
  preloadLocalAudio();
  // Khi mở PWA: chỉ khôi phục phiên nếu máy chủ xác nhận vẫn trong cùng ngày.
  (async()=>{try{const t=JSON.parse(localStorage.getItem(KEY)||'null');if(!t||!t.token){clearTeacherSession();return;}
    if(!navigator.onLine){clearTeacherSession('Cần kết nối mạng để xác minh đăng nhập trong ngày.');return;}
    const response=await apiPost({action:'validate',token:t.token}),d=response.data||response;
    if(!(response.success===true||response.ok===true)||d.ok===false||!d.teacher){clearTeacherSession(d.message||response.message||'Đã sang ngày mới. Vui lòng đăng nhập lại.');return;}
    window.currentTeacher={...d.teacher,token:t.token,loginAt:Number(d.loginAt||t.loginAt),dayKey:d.dayKey||t.dayKey};localStorage.setItem(KEY,JSON.stringify(window.currentTeacher));show(window.currentTeacher);startDailySessionCheck();
  }catch(_){clearTeacherSession('Không xác minh được đăng nhập. Vui lòng kiểm tra kết nối mạng.');}})();
  $('startBtn').onclick=startExam;
  $('retryBtn').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();retryExam();});
  $('saveB11DistanceBtn')?.addEventListener('click',e=>{
    e.preventDefault();
    e.stopPropagation();
    try{
      const input=$('b11DistanceInput');
      const value=saveLocalB11Distance(input?.value);
      if(input) input.value=String(value);
      const msg=`✅ B11 — ĐÃ THAY ĐỔI THÀNH CÔNG: ${value} m · XE ${getLocalVehicleId()}`;
      set('b11DistanceStatus',msg);
      set('status',msg);
      alertMsg(msg,3000);
    }catch(err){
      const msg='❌ B11 — '+(err.message||err);
      set('b11DistanceStatus',msg);
      alertMsg(msg,3000);
    }
  });
  renderB11DistanceTool();
  $('confirmPositionBtn').addEventListener('click',e=>{
    e.preventDefault();
    e.stopPropagation();
    capturePositionReference();
  });
  try{adapter=new AprilTagAdapter();await adapter.init();set('status','SẴN SÀNG — AprilTag 36h11')}catch(e){console.error(e);set('status','LỖI APRILTAG');alertMsg(e.message,7000)}
  if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);
  raf=requestAnimationFrame(loop);
});
