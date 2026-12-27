/* Tab Room standalone site: connects the app to a Firebase project instead of Claude.
   Each band gets a space at ?band=<long random id>; that link is the invite.
   Visitors are signed in anonymously, so nobody needs an account. */
(function(){
  var C=window.TABROOM_FIREBASE;
  function rand(n){var a='abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789',b=new Uint8Array(n),s='';crypto.getRandomValues(b);for(var i=0;i<n;i++)s+=a[b[i]%a.length];return s}
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){}}
  var q=new URLSearchParams(location.search),band=q.get('band');
  if(band&&!/^[A-Za-z0-9]{20,40}$/.test(band))band=null;
  function landing(msg){document.addEventListener('DOMContentLoaded',function(){
    document.body.classList.add('landing');var last=ls('tabroom.band');
    var d=document.createElement('main');d.id='land';
    d.innerHTML='<h1>Tab Room</h1><p>Write bass tab against the band’s recordings, together. No accounts: a band space is a private link you send to your bandmates.</p>'
      +(msg?'<p class="warn"></p>':'')
      +'<button class="btn pri" id="land-new">Start a band space</button>'
      +(last?'<button class="btn" id="land-last">Open your last band space</button>':'')
      +'<p class="small">Got an invite link from a bandmate? Just open it.</p>';
    if(msg)d.querySelector('.warn').textContent=msg;
    document.body.appendChild(d);
    document.getElementById('land-new').onclick=function(){location.search='?band='+rand(24)};
    if(last)document.getElementById('land-last').onclick=function(){location.search='?band='+last};
  })}
  if(!C||!C.apiKey||!window.firebase){landing('This site isn’t connected to its database yet: fill in config.js.');window.claude={use:function(){return Promise.resolve(null)}};return}
  if(!band){landing();window.claude={use:function(){return Promise.resolve(null)}};return}
  ls('tabroom.band',band);
  var inv=location.origin+location.pathname+'?band='+band;
  window.TABROOM_SITE={band:band,invite:inv};

  firebase.initializeApp(C);
  var auth=firebase.auth(),fs=firebase.firestore();
  if(C.emulator){auth.useEmulator('http://'+C.emulator+':9099');fs.useEmulator(C.emulator,8080)}
  var root='bands/'+band;
  var ready=auth.signInAnonymously().then(function(r){return r.user});
  function err(e){var c=String(e&&e.code||'unavailable').replace(/^.*\//,'').replace(/-/g,'_');if(c==='resource_exhausted')c='quota_exceeded';var x=new Error(e&&e.message||c);x.code=c;throw x}
  function wrapDoc(ref){return{
    get:function(){return ready.then(function(){return ref.get()}).catch(err)},
    set:function(v){return ready.then(function(){return ref.set(v)}).catch(err)},
    update:function(v){return ready.then(function(){return ref.update(v)}).catch(err)},
    delete:function(){return ready.then(function(){return ref.delete()}).catch(err)}}}
  var DB={collection:function(path){
    if(path==='songs'){var c=fs.collection(root+'/songs');return{
      doc:function(id){return wrapDoc(c.doc(id))},
      onSnapshot:function(cb,eb){var off=null,dead=false;ready.then(function(){if(!dead)off=c.onSnapshot(cb,function(e){eb&&eb(e)})},function(e){eb&&eb(e)});return function(){dead=true;off&&off()}}}}
    if(path.indexOf('data/users/')===0){return{doc:function(){return wrapDoc(fs.doc(root+'/people/'+auth.currentUser.uid))}}}
    throw new Error('unknown collection '+path)}};
  /* recordings are kept in the same database, in pieces of under 1 MB, so the free plan is enough */
  var PART=900*1024;
  var AS={
    upload:function(blob,o){var id=rand(20),type=(o&&o.type)||blob.type||'audio/mp4';
      return ready.then(function(){return blob.arrayBuffer()}).then(function(buf){var u=new Uint8Array(buf),n=Math.ceil(u.length/PART),meta=fs.doc(root+'/audio/'+id),p=Promise.resolve();
        for(var i=0;i<n;i++)(function(i){p=p.then(function(){return meta.collection('parts').doc(String(i).padStart(4,'0')).set({d:firebase.firestore.Blob.fromUint8Array(u.subarray(i*PART,(i+1)*PART))})})})(i);
        return p.then(function(){return meta.set({type:type,size:u.length,parts:n,at:Date.now()})}).then(function(){return{id:id}})}).catch(err)},
    fetchBlob:function(id,type,prog){var meta=fs.doc(root+'/audio/'+id);
      return ready.then(function(){return meta.get()}).then(function(m){if(!m.exists)throw new Error('missing');var md=m.data(),out=[],p=Promise.resolve();
        for(var i=0;i<md.parts;i++)(function(i){p=p.then(function(){return meta.collection('parts').doc(String(i).padStart(4,'0')).get()}).then(function(s){out.push(s.data().d.toUint8Array());prog&&prog(Math.round((i+1)/md.parts*100)+'%')})})(i);
        return p.then(function(){return new Blob(out,{type:md.type||type||'audio/mp4'})})})},
    delete:function(id){var meta=fs.doc(root+'/audio/'+id);
      return ready.then(function(){return meta.get()}).then(function(m){var n=m.exists?m.data().parts:0,p=Promise.resolve();
        for(var i=0;i<n;i++)(function(i){p=p.then(function(){return meta.collection('parts').doc(String(i).padStart(4,'0')).delete()})})(i);return p.then(function(){return meta.delete()})}).catch(err)}};
  var USER={id:function(){return ready.then(function(u){return u.uid})}};
  window.claude={use:function(n){return Promise.resolve(n==='db'?DB:n==='assets'?AS:n==='user'?USER:null)}};
})();
