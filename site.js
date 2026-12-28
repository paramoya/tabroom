/* Tab Room band site: connects the app to a Firebase project instead of Claude.
   People join a band by typing its band code; the code is turned into the band's private
   space id (a hash), so the code itself is never stored. Visitors are signed in anonymously:
   nobody needs an account. Who is online, and where their cursor is, goes through the
   Realtime Database; songs and recordings live in Firestore. */
(function(){
  var C=window.TABROOM_FIREBASE;
  var AB='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var COLORS=['#ff5d5d','#ff9f1a','#f5d90a','#3ddc84','#2ec4b6','#4a9eff','#8b7bff','#e45cff','#ff6fae','#c8c8c8'];
  function rand(n,a){a=a||AB;var b=new Uint8Array(n),s='';crypto.getRandomValues(b);for(var i=0;i<n;i++)s+=a[b[i]%a.length];return s}
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){}}
  function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
  function normCode(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'')}
  function showCode(c){c=normCode(c);return c.slice(0,4)+'-'+c.slice(4,8)+'-'+c.slice(8,12)}
  function bandOf(code){return crypto.subtle.digest('SHA-256',new TextEncoder().encode('tabroom-band:'+normCode(code))).then(function(h){return Array.from(new Uint8Array(h)).map(function(x){return x.toString(16).padStart(2,'0')}).join('').slice(0,32)})}
  function getMe(){try{var m=JSON.parse(ls('tabroom.me')||'null');if(m&&m.name&&m.color)return m}catch(e){}return null}
  var NOOP={use:function(){return Promise.resolve(null)}};

  /* ---------- where are we: an old invite link (?band=), a remembered band, or nowhere yet ---------- */
  var q=new URLSearchParams(location.search),band=q.get('band'),code=null,legacy=false;
  if(band&&!/^[A-Za-z0-9]{20,40}$/.test(band))band=null;
  if(band){legacy=true;if(ls('tabroom.bandid')!==band)code=null}
  else{band=ls('tabroom.bandid');code=ls('tabroom.code');if(!band||!/^[a-f0-9]{32}$/.test(band)){band=null;code=null}}

  /* ---------- the join screen, and the name step ---------- */
  function screen(html,after){function go(){document.body.classList.add('landing');var d=document.getElementById('land');if(!d){d=document.createElement('main');d.id='land';document.body.appendChild(d)}d.innerHTML=html;after&&after(d)}
    if(document.body)go();else document.addEventListener('DOMContentLoaded',go)}
  function joinScreen(msg){
    screen('<h1>Tab Room</h1><p>Write bass tab against the band’s recordings, together, live. No accounts: your band shares a code.</p>'
      +'<form id="land-join"><label for="land-code">Band code</label><div class="lrow"><input id="land-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" maxlength="16" inputmode="text"><button class="btn pri">Join</button></div><p class="warn" id="land-warn"></p></form>'
      +'<p class="small">No code yet? Start a band and send its code to your bandmates.</p><button class="btn" id="land-new">Start a new band</button>',function(d){
      var w=d.querySelector('#land-warn');if(msg)w.textContent=msg;var inp=d.querySelector('#land-code');setTimeout(function(){inp.focus()},50);
      inp.addEventListener('input',function(){var v=normCode(inp.value).slice(0,12);inp.value=v.length>8?showCode(v):v.length>4?v.slice(0,4)+'-'+v.slice(4):v});
      d.querySelector('#land-join').onsubmit=function(e){e.preventDefault();var c=normCode(inp.value);if(c.length!==12){w.textContent='A band code has 12 letters and numbers, like K7QM-3PRT-W9XA.';return}
        if(/[^ABCDEFGHJKMNPQRSTUVWXYZ2-9]/.test(c)){w.textContent='That code has a letter Tab Room never uses (I, L, O, 0 or 1). Check it with your bandmate.';return}
        bandOf(c).then(function(b){enter(c,b)})};
      d.querySelector('#land-new').onclick=function(){var c=rand(12);bandOf(c).then(function(b){newBandScreen(c,b)})};
    })}
  function newBandScreen(c,b){
    screen('<h1>Your band code</h1><p class="code" id="land-show"></p><p>Send this code to your bandmates. They open this site, type it, and they’re in. Anyone with the code can open and edit your songs, so keep it within the band.</p>'
      +'<div class="lrow"><button class="btn" id="land-copy">Copy code</button><button class="btn pri" id="land-go">Continue</button></div>',function(d){
      d.querySelector('#land-show').textContent=showCode(c);
      d.querySelector('#land-copy').onclick=function(){var t=this;navigator.clipboard.writeText(showCode(c)).then(function(){t.textContent='Copied'},function(){t.textContent='Select the code to copy it'})};
      d.querySelector('#land-go').onclick=function(){enter(c,b)}})}
  function nameScreen(done,first){var me=getMe()||{name:'',color:COLORS[Math.floor(Math.random()*COLORS.length)]};
    screen('<h1>'+(first?'What’s your name?':'Your name and colour')+'</h1><p>Your bandmates see it next to your cursor, and your edits light up in your colour.</p>'
      +'<form id="land-me"><label for="land-name">Name</label><input id="land-name" maxlength="24" autocomplete="nickname" value="'+esc(me.name)+'">'
      +'<label>Colour</label><div class="sw" id="land-sw">'+COLORS.map(function(c){return '<button type="button" data-c="'+c+'" style="--c:'+c+'" aria-label="Colour '+c+'"'+(c===me.color?' aria-pressed="true"':'')+'></button>'}).join('')+'</div>'
      +'<p class="tag" id="land-tag"></p><div class="lrow"><button class="btn pri">'+(first?'Start':'Save')+'</button>'+(first?'':'<button type="button" class="btn" id="land-cancel">Cancel</button>')+'</div><p class="warn" id="land-warn"></p></form>'
      +(first?'':'<p class="small">Band code: <b>'+esc(code?showCode(code):'—')+'</b> · <a href="#" id="land-leave">Leave this band on this device</a></p>'),function(d){
      var n=d.querySelector('#land-name'),tag=d.querySelector('#land-tag'),col=me.color;
      function paint(){tag.textContent=n.value.trim()||'Your name';tag.style.setProperty('--c',col)}paint();n.addEventListener('input',paint);setTimeout(function(){n.focus()},50);
      d.querySelector('#land-sw').onclick=function(e){var b=e.target.closest('button');if(!b)return;col=b.dataset.c;d.querySelectorAll('#land-sw button').forEach(function(x){x.setAttribute('aria-pressed',x===b)});paint()};
      d.querySelector('#land-me').onsubmit=function(e){e.preventDefault();var v=n.value.trim().slice(0,24);if(!v){d.querySelector('#land-warn').textContent='Type the name your bandmates know you by.';return}
        ls('tabroom.me',JSON.stringify({name:v,color:col}));done()};
      var cn=d.querySelector('#land-cancel');if(cn)cn.onclick=function(){done(true)};
      var lv=d.querySelector('#land-leave');if(lv)lv.onclick=function(e){e.preventDefault();ls('tabroom.bandid',null);ls('tabroom.code',null);location.href=location.pathname}})}
  function enter(c,b){ls('tabroom.code',c);ls('tabroom.bandid',b);if(getMe())location.href=location.pathname;else nameScreen(function(){location.href=location.pathname},true)}

  if(!C||!C.apiKey||!window.firebase){screen('<h1>Tab Room</h1><p class="warn">This site isn’t connected to its database yet: fill in config.js.</p>');window.claude=NOOP;return}
  if(!band){joinScreen();window.claude=NOOP;return}
  if(!getMe()){nameScreen(function(){location.reload()},true);window.claude=NOOP;return}

  /* ---------- the band space ---------- */
  firebase.initializeApp(C);
  var auth=firebase.auth(),fs=firebase.firestore(),rdb=null;
  if(C.emulator){auth.useEmulator('http://'+C.emulator+':9099');fs.useEmulator(C.emulator,8080)}
  if(C.databaseURL&&firebase.database){rdb=firebase.database();if(C.emulator)rdb.useEmulator(C.emulator,9000)}
  var root='bands/'+band;
  var ready=auth.signInAnonymously().then(function(r){return r.user});
  function err(e){var c=String(e&&e.code||'unavailable').replace(/^.*\//,'').replace(/-/g,'_');if(c==='resource_exhausted')c='quota_exceeded';var x=new Error(e&&e.message||c);x.code=c;throw x}
  function wrapDoc(ref){return{
    get:function(){return ready.then(function(){return ref.get()}).catch(err)},
    set:function(v){return ready.then(function(){return ref.set(v)}).catch(err)},
    update:function(v){return ready.then(function(){return ref.update(v)}).catch(err)},
    delete:function(){return ready.then(function(){return ref.delete()}).catch(err)},
    /* read what is saved, let fn merge into it, and write, as one step: simultaneous edits don't overwrite each other */
    transact:function(fn){return ready.then(function(){return fs.runTransaction(function(t){return t.get(ref).then(function(sn){var v=fn(sn.exists?sn.data():null);t.set(ref,v);return v})})}).catch(err)}}}
  var DB={collection:function(path){
    if(path==='songs'){var c=fs.collection(root+'/songs');return{
      doc:function(id){return wrapDoc(c.doc(id))},
      onSnapshot:function(cb,eb){var off=null,dead=false;ready.then(function(){if(!dead)off=c.onSnapshot(cb,function(e){eb&&eb(e)})},function(e){eb&&eb(e)});return function(){dead=true;off&&off()}}}}
    if(path.indexOf('data/users/')===0){return{doc:function(){return wrapDoc(fs.doc(root+'/people/'+auth.currentUser.uid))}}}
    throw new Error('unknown collection '+path)}};
  /* recordings are kept in Firestore too, in pieces of under 1 MB, so the free plan is enough */
  var PART=900*1024;
  function partsOf(meta,n){var a=[];for(var i=0;i<n;i++)a.push(meta.collection('parts').doc(String(i).padStart(4,'0')));return a}
  var AS={
    upload:function(blob,o){var id=rand(20,'abcdefghijkmnopqrstuvwxyz23456789'),type=(o&&o.type)||blob.type||'audio/mpeg';
      return ready.then(function(){return blob.arrayBuffer()}).then(function(buf){var u=new Uint8Array(buf),n=Math.ceil(u.length/PART),meta=fs.doc(root+'/audio/'+id),p=Promise.resolve();
        partsOf(meta,n).forEach(function(ref,i){p=p.then(function(){return ref.set({d:firebase.firestore.Blob.fromUint8Array(u.subarray(i*PART,(i+1)*PART))})})});
        return p.then(function(){return meta.set({type:type,size:u.length,parts:n,at:Date.now()})}).then(function(){return{id:id}})}).catch(err)},
    fetchBlob:function(id,type,prog){var meta=fs.doc(root+'/audio/'+id);
      return ready.then(function(){return meta.get()}).then(function(m){if(!m.exists)throw new Error('missing');var md=m.data(),out=[],p=Promise.resolve();
        partsOf(meta,md.parts).forEach(function(ref,i){p=p.then(function(){return ref.get()}).then(function(s){out.push(s.data().d.toUint8Array());prog&&prog(Math.round((i+1)/md.parts*100)+'%')})});
        return p.then(function(){return new Blob(out,{type:md.type||type||'audio/mpeg'})})})},
    delete:function(id){var meta=fs.doc(root+'/audio/'+id);
      return ready.then(function(){return meta.get()}).then(function(m){var p=Promise.resolve();
        partsOf(meta,m.exists?m.data().parts:0).forEach(function(ref){p=p.then(function(){return ref.delete()})});return p.then(function(){return meta.delete()})}).catch(err)}};
  var USER={id:function(){return ready.then(function(u){return u.uid})}};

  /* ---------- who is here: names, colours and cursors, live ---------- */
  var PRES=null;
  if(rdb){var me=getMe(),mine=null,last={},tmr=null,peersCb=null,since=0;
    function push(){tmr=null;if(!mine)return;var v={name:me.name,color:me.color,at:firebase.database.ServerValue.TIMESTAMP};for(var k in last)v[k]=last[k];mine.set(v).catch(function(){})}
    ready.then(function(u){mine=rdb.ref('presence/'+band+'/'+u.uid);
      rdb.ref('.info/connected').on('value',function(s){if(s.val()){mine.onDisconnect().remove();push()}});
      setInterval(push,30000);
      rdb.ref('.info/serverTimeOffset').on('value',function(s){since=s.val()||0});
      rdb.ref('presence/'+band).on('value',function(s){var v=s.val()||{},out={},now=Date.now()+since;for(var k in v){if(k===u.uid)continue;var p=v[k];if(!p||typeof p.name!=='string'||(p.at&&now-p.at>75000))continue;out[k]=p}peersCb&&peersCb(out)});
      addEventListener('pagehide',function(){mine.remove()})});
    PRES={
      me:function(){return getMe()},
      uid:function(){return auth.currentUser&&auth.currentUser.uid},
      set:function(st){last=st||{};if(!tmr)tmr=setTimeout(push,120)},
      onPeers:function(cb){peersCb=cb},
      editMe:function(){var app=document.getElementById('app');nameScreen(function(){document.body.classList.remove('landing');var l=document.getElementById('land');l&&l.remove();me=getMe();push();window.dispatchEvent(new Event('tabroom-me'))},false)}};
  }

  /* ---------- an old invite-link space can be given a band code: songs and recordings are copied over ---------- */
  function migrate(prog){var c=rand(12);return bandOf(c).then(function(nb){var to='bands/'+nb,n=0;
    return ready.then(function(){return fs.collection(root+'/songs').get()}).then(function(ss){var p=Promise.resolve();
      ss.docs.forEach(function(d){p=p.then(function(){n++;prog&&prog('Copying songs… '+n);return fs.doc(to+'/songs/'+d.id).set(d.data())})});
      return p.then(function(){return fs.collection(root+'/audio').get()})}).then(function(as){var p=Promise.resolve();
      as.docs.forEach(function(m){p=p.then(function(){prog&&prog('Copying recordings…');var md=m.data();var q2=Promise.resolve();
        partsOf(m.ref,md.parts||0).forEach(function(ref,i){q2=q2.then(function(){return ref.get()}).then(function(s){return fs.doc(to+'/audio/'+m.id+'/parts/'+String(i).padStart(4,'0')).set(s.data())})});
        return q2.then(function(){return fs.doc(to+'/audio/'+m.id).set(md)})})});
      return p}).then(function(){ls('tabroom.code',c);ls('tabroom.bandid',nb);return showCode(c)})})}

  window.TABROOM_SITE={band:band,code:code?showCode(code):null,legacy:legacy,
    invite:legacy?location.origin+location.pathname+'?band='+band:null,
    site:location.origin+location.pathname,presence:PRES,migrate:migrate,
    leave:function(){ls('tabroom.bandid',null);ls('tabroom.code',null);location.href=location.pathname}};
  window.claude={use:function(n){return Promise.resolve(n==='db'?DB:n==='assets'?AS:n==='user'?USER:null)}};
})();
