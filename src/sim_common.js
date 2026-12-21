'use strict';
const $=id=>document.getElementById(id);
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,p)=>a+(b-a)*clamp(p);
const ease=p=>{p=clamp(p);return p*p*(3-2*p)};
const seg=(t,a,b)=>clamp((t-a)/(b-a));
const between=(t,a,b)=>t>=a&&t<b;
const fmt=x=>'0'+Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0');
const num=x=>Math.round(x).toLocaleString('en-US');
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const setT=(el,x,y,extra='')=>el.setAttribute('transform','translate('+x.toFixed(1)+' '+y.toFixed(1)+')'+extra);
const op=(el,v)=>{el.style.opacity=v};
const txt=(id,v)=>{const e=$(id);if(e.textContent!==String(v))e.textContent=v};
const html=(id,v)=>{const e=$(id);if(e._h!==v){e._h=v;e.innerHTML=v}};
const cls=(el,name,on)=>el.classList.toggle(name,!!on);
const attr=(el,k,v)=>el.setAttribute(k,v);
// 잡음: 시각 t에 대해 항상 같은 값(재생 위치를 옮겨도 같은 화면)
const wob=(t,a=1,b=2.3,c=5.1)=>Math.sin(t*b)*.6*a+Math.sin(t*c+1.7)*.4*a;
// 여러 점을 잇는 꺾은선 위의 위치 (p: 0~1)
function along(pts,p){p=clamp(p);let L=[],sum=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);L.push(d);sum+=d}let d=p*sum;for(let i=0;i<L.length;i++){if(d<=L[i]||i===L.length-1){const q=L[i]?d/L[i]:0;return[lerp(pts[i][0],pts[i+1][0],q),lerp(pts[i][1],pts[i+1][1],q)]}d-=L[i]}return pts[0]}
// JSON·HTTP 예시 색 입히기
function hl(code){return code.split('\n').map(l=>{if(/^(POST|GET|DELETE|HTTP|MQTT|→|←|#)/.test(l)){const c=/^(HTTP\/1\.1 4|HTTP\/1\.1 5|# 차단|# 거부)/.test(l)?'bad':/^(HTTP\/1\.1 2|# 통과|# 승인)/.test(l)?'good':/^#/.test(l)?'c':'h';return'<span class="'+c+'">'+esc(l)+'</span>'}return esc(l).replace(/("[^"]*")(\s*:)?/g,(m,s,c)=>c?'<i class="k">'+s+'</i>'+c:'<i class="s">'+s+'</i>')}).join('\n')}
// 상태 표식 [가동] [PoC] [설계]
const CHIP={'가동':['#0f6b4f','#7ff0c4'],'PoC':['#7a5206','#ffd684'],'설계':['#25407a','#a9c4ff'],'제공 예정':['#25407a','#a9c4ff'],'임시 통제':['#7a5206','#ffd684'],'연계':['#3b3f66','#c9c9ff']};
function initChips(){document.querySelectorAll('[data-chip]').forEach(g=>{const k=g.dataset.chip,[bg,fg]=CHIP[k]||CHIP['설계'],w=k.length*12.5+14;g.innerHTML='<rect width="'+w+'" height="19" rx="4" fill="'+bg+'"/><text x="'+w/2+'" y="14" text-anchor="middle" font-size="11.5" font-weight="800" fill="'+fg+'">'+k+'</text>'})}
// 감사로그 해시 체인 (SVG)
function chain(g,items,t,x0,y0,w=124,gap=18){const vis=items.filter(e=>t>=e.t),key=vis.length+'|'+(vis.length&&t-vis[vis.length-1].t<1.2?'n':'');if(g._k===key)return;g._k=key;const col={pass:'#3fe0a8',block:'#ff6b5c',hold:'#ffb547',info:'#7fa4ff'};g.innerHTML=vis.map((e,i)=>{const x=x0+i*(w+gap),c=col[e.kind]||col.info,nw=i===vis.length-1&&t-e.t<1.2;return(i?'<path d="M'+(x-gap)+' '+(y0+18)+'h'+gap+'" stroke="#4a6594" stroke-width="2"/><circle cx="'+(x-gap/2)+'" cy="'+(y0+18)+'" r="3" fill="#4a6594"/>':'')+'<rect x="'+x+'" y="'+y0+'" width="'+w+'" height="36" rx="5" fill="'+(nw?'#1d315c':'#14223f')+'" stroke="'+c+'" stroke-width="'+(nw?2.4:1.3)+'"/><text x="'+(x+8)+'" y="'+(y0+15)+'" class="m" fill="'+c+'">seq '+e.seq+'</text><text x="'+(x+8)+'" y="'+(y0+29)+'" font-size="11.5" fill="#c4d3ea">'+esc(e.label)+'</text>'}).join('')}
function createSim(cfg){
 const duration=cfg.duration;let t=0,running=false,speed=2,mode=cfg.modes[0][0],last=0,logKey='',apiKey='';
 $('scenario').innerHTML=cfg.modes.map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join('');
 $('scrub').max=duration;initChips();
 const stagesOf=()=>cfg.stages(mode);
 function buildSteps(){$('steps').innerHTML=stagesOf().map(s=>'<div class="step">'+s.name+'</div>').join('')}
 function stageAt(v){const S=stagesOf();const i=S.findIndex(s=>v<s.end);return i<0?S.length-1:i}
 function render(){
  const S=stagesOf(),i=stageAt(t),st=S[i];
  document.querySelectorAll('.step').forEach((e,j)=>{e.className='step'+(j===i?' active':j<i?' done':'')});
  $('scrub').value=t;txt('clock',fmt(t)+' / '+fmt(duration));
  txt('sceneState',st.name);txt('sceneCaption',st.caption||'');
  txt('actTitle',t>=duration?(cfg.doneTitle||st.title):st.title);txt('actDesc',st.desc);txt('actTag',st.tag||'');
  document.querySelector('.act').className='card act '+(st.tone||'');
  // 기록
  const ev=cfg.events(mode).filter(e=>t>=e.t),k=mode+ev.length;
  if(k!==logKey){const fresh=logKey&&ev.length&&running;logKey=k;$('log').innerHTML=ev.slice(-5).reverse().map((e,n)=>'<div class="logrow'+(n===0&&fresh?' new':'')+'"><time>'+fmt(e.t)+'</time><b class="badge '+e.kind+'">'+e.tag+'</b><span>'+e.text+'</span></div>').join('')||'<div class="logrow"><time>00:00</time><b class="badge">대기</b><span>시나리오를 재생하면 기록이 쌓입니다.</span></div>'}
  // API
  const ap=cfg.apis(mode).filter(a=>t>=a.t),a=ap[ap.length-1],ak=mode+ap.length;
  if(ak!==apiKey){apiKey=ak;$('apiTitle').textContent=a?a.title:'';$('apiCode').innerHTML=a?hl(a.code):''}
  cfg.render(t,{mode,i,st,S});
  txt('play',running?'일시정지':t>=duration?'다시 재생':'시나리오 재생');
 }
 function state(){const S=stagesOf();return Object.assign({time:t,duration,stage:S[stageAt(t)].name,scenario:mode,running,playing:running},cfg.state?cfg.state(t,mode):{})}
 function seek(v){t=clamp(Number(v)||0,0,duration);render();return state()}
 function play(){if(t>=duration)t=0;running=true;last=performance.now();render()}
 function pause(){running=false;render()}
 function reset(){running=false;t=0;render()}
 function frame(now){if(running){t=Math.min(duration,t+Math.max(0,Math.min(.25,(now-last)/1000))*speed);if(t>=duration)running=false;render()}last=now;requestAnimationFrame(frame)}
 $('play').onclick=()=>running?pause():play();$('reset').onclick=reset;
 $('speed').value=String(speed);$('speed').onchange=e=>speed=Number(e.target.value);
 $('scenario').onchange=e=>{mode=e.target.value;buildSteps();reset()};
 $('scrub').oninput=e=>{running=false;seek(e.target.value)};
 $('evidence').onclick=()=>{pause();$('modal').classList.add('open')};
 $('close').onclick=()=>$('modal').classList.remove('open');
 $('modal').onclick=e=>{if(e.target===$('modal'))$('modal').classList.remove('open')};
 document.addEventListener('keydown',e=>{if(e.code==='Space'&&!/SELECT|BUTTON|INPUT/.test(e.target.tagName)){e.preventDefault();running?pause():play()}if(e.key==='Escape')$('modal').classList.remove('open')});
 window.simulator={duration,seek,play,pause,reset,getState:state,setScenario:k=>{mode=k;$('scenario').value=k;buildSteps();reset()}};
 buildSteps();render();requestAnimationFrame(frame);
}
