/* 체험판: 사내 서버(server.py)가 하던 일을 브라우저 안에서 흉내 냅니다. 데이터는 이 기기 브라우저에만 저장됩니다. */
(function(){
"use strict";
var KEY="yield-log-demo-v1";
var COLLS={lots:1,packs:1,products:1,raws:1,staff:1,config:1,admin:1,logs:1};
var MANAGER={products:1,config:1,admin:1,staff:1};
var ID_RE=/^[A-Za-z0-9._-]{3,20}$/;
/*{{sample-data.js}}*/
var SEED=resolveSample(SAMPLE_DATA,today());
var DB;
function save(){try{localStorage.setItem(KEY,JSON.stringify(DB))}catch(e){}}
function rid(n){var a=new Uint8Array(n||6);crypto.getRandomValues(a);return Array.prototype.map.call(a,function(b){return("0"+b.toString(16)).slice(-2)}).join("")}
function enc(s){return new TextEncoder().encode(s)}
function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return("0"+b.toString(16)).slice(-2)}).join("")}
function hash(salt,pw){
  if(crypto.subtle)return crypto.subtle.digest("SHA-256",enc(salt+":"+pw)).then(hex);
  var h=0,s=salt+":"+pw;for(var i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return Promise.resolve("x"+h);
}
function setPw(d,pw){d.salt=rid(8);d.algo="demo";return hash(d.salt,pw).then(function(h){d.pinHash=h;return d})}
function pwOk(d,pw){if(!d||!d.pinHash)return Promise.resolve(false);return hash(d.salt||"",pw).then(function(h){return h===d.pinHash})}
function nowIso(){return new Date().toISOString()}
function today(){var d=new Date();return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2)}
function normId(s){return String(s||"").trim().toLowerCase()}
function normName(s){return String(s||"").replace(/\s+/g," ").trim()}
function staff(){return Object.keys(DB.docs).filter(function(p){return p.indexOf("staff/")===0&&!DB.docs[p].deleted}).map(function(p){return[p.split("/")[1],DB.docs[p]]})}
function byLogin(lid){var k=normId(lid),r=staff().filter(function(x){return normId(x[1].loginId)===k})[0];return r||[null,null]}
function log(act,detail,who,ref){var p="logs/"+today()+"_server",d=DB.docs[p]||{date:today(),dev:"server",entries:[]};d.entries.push({t:nowIso(),who:who||"미지정",act:act,d:detail||"",ref:ref||""});DB.docs[p]=d}
function makeStaff(lid,name,pw,role,by){var rec={loginId:lid,name:name,role:role,addedBy:by,createdAt:nowIso()};var sid="w"+rid(6);return setPw(rec,pw).then(function(){DB.docs["staff/"+sid]=rec;return sid})}
function newSess(sid){var t=rid(18);DB.sessions[t]=sid;return t}
function sess(token){var sid=DB.sessions[token];if(!sid)return null;var d=DB.docs["staff/"+sid];if(!d||d.deleted||!d.pinHash)return null;return[sid,d,d.role||"worker"]}
function view(path,d,role){var c=path.split("/")[0];if(c==="admin"&&role!=="manager")return null;if(c==="staff"){var x={};for(var k in d)if(k!=="salt"&&k!=="pinHash"&&k!=="algo")x[k]=d[k];x.hasPin=!!d.pinHash;return x}return d}
function validPath(p){var s=p.split("/");return s.length===2&&COLLS[s[0]]&&/^[A-Za-z0-9_\-.~:@+]{1,200}$/.test(s[1])}

function init(){
  try{DB=JSON.parse(localStorage.getItem(KEY))}catch(e){DB=null}
  if(DB&&DB.docs){var nm=function(x){return String(x||"").replace(/\s/g,"")},have={};Object.keys(DB.docs).forEach(function(p){if(p.indexOf("products/")===0)have[nm(DB.docs[p].name)]=1});var n=0;
    Object.keys(SEED).forEach(function(p){if(p.indexOf("products/")===0&&!DB.docs[p]&&!have[nm(SEED[p].name)]){DB.docs[p]=JSON.parse(JSON.stringify(SEED[p]));n++}});if(n)save();return Promise.resolve()}
  DB={docs:JSON.parse(JSON.stringify(SEED)),sessions:{},fails:{}};
  return Promise.all([
    makeStaff("admin","김관리","1234","manager","체험판"),
    makeStaff("worker","이현장","1234","worker","체험판")
  ]).then(save);
}
var ready=init();

function reply(code,obj){return new Response(JSON.stringify(obj),{status:code,headers:{"Content-Type":"application/json"}})}
function err(code,msg,kind){var o={error:msg};if(kind)o.code=kind;return reply(code,o)}
function readAccount(b){
  var lid=normId(b.loginId),name=normName(b.name),pw=String(b.password||"");
  if(!ID_RE.test(lid))return[null,"아이디는 영문·숫자 3~20자입니다 (. _ - 사용 가능)"];
  if(!name)return[null,"이름을 입력하세요"];
  if(pw.length<4)return[null,"비밀번호는 4자 이상입니다"];
  if(byLogin(lid)[1])return[null,"이미 쓰고 있는 아이디입니다"];
  return[[lid,name,pw],null];
}

function handle(method,path,token,b){
  var s=sess(token);
  if(method==="GET"&&path==="/api/public")return reply(200,{config:DB.docs["config/main"]||{},setupNeeded:!staff().some(function(x){return x[1].pinHash}),allowRegister:true});
  if(method==="GET"&&path==="/api/all"){
    if(!s)return err(401,"로그인이 필요합니다","unauthenticated");
    var out={};Object.keys(DB.docs).forEach(function(p){var v=view(p,DB.docs[p],s[2]);if(v!=null)out[p]=v});
    return reply(200,{docs:out});
  }
  if(method==="POST"&&path==="/api/login"){
    var lid=normId(b.loginId),pw=String(b.password||"");
    if(!lid||!pw)return err(400,"아이디와 비밀번호를 입력하세요");
    var f=DB.fails[lid]||[0,0];
    if(f[1]>Date.now())return reply(429,{error:"여러 번 틀려 잠시 잠겼습니다. 잠시 뒤에 다시 시도하세요.",lockSec:Math.ceil((f[1]-Date.now())/1000)});
    var r=byLogin(lid);
    return pwOk(r[1],pw).then(function(ok){
      if(!ok){f[0]++;if(f[0]>=5){DB.fails[lid]=[0,Date.now()+30000];save();return reply(429,{error:"5번 틀렸습니다. 30초 뒤에 다시 시도하세요.",lockSec:30})}
        DB.fails[lid]=f;save();return err(400,"아이디 또는 비밀번호가 맞지 않습니다 ("+f[0]+"/5)")}
      delete DB.fails[lid];var t=newSess(r[0]);log("로그인",r[1].role==="manager"?"관리자":"",r[1].name,r[0]);save();
      return reply(200,{ok:true,token:t,id:r[0],name:r[1].name,role:r[1].role||"worker"});
    });
  }
  if(method==="POST"&&path==="/api/logout"){delete DB.sessions[token];save();return reply(200,{ok:true})}
  if(method==="POST"&&(path==="/api/register"||path==="/api/setup")){
    var setup=path==="/api/setup",has=staff().some(function(x){return x[1].pinHash});
    if(setup&&has)return err(409,"이미 설정되어 있습니다. 새로고침하세요.");
    if(!setup&&!has)return err(400,"먼저 관리자 설정이 필요합니다");
    var a=readAccount(b);if(a[1])return err(400,a[1]);a=a[0];
    return makeStaff(a[0],a[1],a[2],setup?"manager":"worker",setup?"처음 설정":"self").then(function(sid){
      log(setup?"처음 설정":"회원가입",a[1]+" ("+a[0]+")",a[1],sid);var t=newSess(sid);save();return reply(200,{ok:true,id:sid,token:t})});
  }
  if(method==="POST"&&path==="/api/staff"){
    if(!s)return err(401,"로그인이 필요합니다","unauthenticated");
    if(s[2]!=="manager")return err(403,"관리자만 추가할 수 있습니다");
    var a2=readAccount(b);if(a2[1])return err(400,a2[1]);a2=a2[0];var role=b.role==="manager"?"manager":"worker";
    return makeStaff(a2[0],a2[1],a2[2],role,s[1].name).then(function(sid){
      log("계정 추가",a2[1]+" ("+a2[0]+", "+(role==="manager"?"관리자":"현장")+")",s[1].name,sid);save();return reply(200,{ok:true,id:sid})});
  }
  var m=path.match(/^\/api\/staff\/([A-Za-z0-9_\-.~:@+]+)\/password$/);
  if(method==="POST"&&m){
    if(!s)return err(401,"로그인이 필요합니다","unauthenticated");
    if(s[2]!=="manager")return err(403,"관리자만 바꿀 수 있습니다");
    var pw2=String(b.password||"");if(pw2.length<4)return err(400,"비밀번호는 4자 이상입니다");
    var d=DB.docs["staff/"+m[1]];if(!d||d.deleted)return err(400,"없는 직원입니다");
    var nl=normId(b.loginId||d.loginId);if(!ID_RE.test(nl))return err(400,"아이디는 영문·숫자 3~20자입니다");
    var o=byLogin(nl);if(o[1]&&o[0]!==m[1])return err(400,"이미 쓰고 있는 아이디입니다");
    d.loginId=nl;
    return setPw(d,pw2).then(function(){
      Object.keys(DB.sessions).forEach(function(t){if(DB.sessions[t]===m[1])delete DB.sessions[t]});
      log("비밀번호 재설정",d.name+" ("+nl+")",s[1].name,m[1]);save();return reply(200,{ok:true})});
  }
  if(path.indexOf("/api/doc/")===0&&(method==="PUT"||method==="DELETE")){
    var p=decodeURIComponent(path.slice(9));
    if(!s)return err(401,"로그인이 필요합니다","unauthenticated");
    if(!validPath(p))return err(400,"잘못된 경로입니다");
    var c=p.split("/")[0];
    if(MANAGER[c]&&s[2]!=="manager")return err(403,"관리자만 바꿀 수 있습니다");
    if(method==="DELETE"){delete DB.docs[p];save();return reply(200,{ok:true})}
    var nd=b||{};delete nd.id;
    if(c==="staff"){["salt","pinHash","hasPin","algo"].forEach(function(k){delete nd[k]});var old=DB.docs[p]||{};["salt","pinHash","algo","loginId"].forEach(function(k){if(k in old)nd[k]=old[k]})}
    DB.docs[p]=nd;save();return reply(200,{ok:true});
  }
  return err(404,"없는 주소입니다");
}

var realFetch=window.fetch.bind(window);
window.fetch=function(input,opt){
  var url=typeof input==="string"?input:input.url;
  var u=new URL(url,location.href);
  if(u.origin!==location.origin||u.pathname.indexOf("/api/")<0)return realFetch(input,opt);
  opt=opt||{};
  var path=u.pathname.slice(u.pathname.indexOf("/api/"));
  var h=opt.headers||{},auth=(h.Authorization||h.authorization||"");
  var token=auth.indexOf("Bearer ")===0?auth.slice(7).trim():"";
  var b={};try{b=opt.body?JSON.parse(opt.body):{}}catch(e){}
  var method=(opt.method||"GET").toUpperCase();
  return ready.then(function(){return handle(method,path,token,b)});
};
window.EventSource=function(){this.close=function(){}};

window.__YIELD_DEMO_RESET__=function(){if(confirm("체험판에 입력한 내용을 모두 지우고 처음 상태로 돌릴까요?")){try{localStorage.removeItem(KEY);localStorage.removeItem("yield-log-v1-session")}catch(e){}location.reload()}};
function bar(){
  if(document.getElementById("demoBar"))return;
  var d=document.createElement("div");d.id="demoBar";
  d.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#1b2026;color:#fff;font:12.5px/1.4 -apple-system,'Malgun Gothic',sans-serif;padding:7px 12px calc(7px + env(safe-area-inset-bottom,0px));display:flex;flex-wrap:wrap;gap:4px 14px;align-items:center;justify-content:center";
  d.innerHTML='<b>체험판</b><span>관리자 <code style="background:#333a44;padding:0 5px;border-radius:3px">admin</code> / <code style="background:#333a44;padding:0 5px;border-radius:3px">1234</code></span><span>현장 <code style="background:#333a44;padding:0 5px;border-radius:3px">worker</code> / <code style="background:#333a44;padding:0 5px;border-radius:3px">1234</code></span><span style="opacity:.75">입력한 내용은 이 기기에만 저장됩니다</span><button type="button" onclick="__YIELD_DEMO_RESET__()" style="background:transparent;color:#fff;border:1px solid #6b7480;border-radius:4px;padding:2px 8px;font:inherit;cursor:pointer">처음 상태로</button>';
  document.body.appendChild(d);document.body.style.paddingBottom="56px";document.documentElement.style.setProperty("--demoPad",(d.offsetHeight||44)+"px");
}
if(document.body)bar();else document.addEventListener("DOMContentLoaded",bar);
})();
