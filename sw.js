/* Moontalk service worker: app shell cache + notification click */
var CACHE="moontalk-v148";
var SHELL=["./","index.html","manifest.webmanifest","icon-192.png?v=moonv2","icon-512.png?v=moonv2","icon-maskable-512.png?v=moonv2","apple-touch-icon.png?v=moonv2","favicon.png?v=moonv2","moontalkies-logo.png?v=moonv2","moontalk-doodle-wallpaper.jpg","moontalk-splash-v2.jpg?v=moonv2"];
self.addEventListener("install",function(e){
  /* v144: cache:"reload" — HTTP cache-la iruka pazhaya shell pudhu cache-ku varakoodadhu */
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(SHELL.map(function(u){
      return fetch(new Request(u,{cache:"reload"})).then(function(res){
        if(res&&res.ok)return c.put(u,res);
      }).catch(function(){});
    }));
  }).then(function(){return self.skipWaiting()}));
});
self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){return k===CACHE?null:caches.delete(k)}));
  }).then(function(){return self.clients.claim()}));
});
self.addEventListener("fetch",function(e){
  var req=e.request;
  if(req.method!=="GET")return;
  var url=new URL(req.url);
  if(url.origin!==self.location.origin)return; /* Firebase / GIF providers: network only */
  if(req.mode==="navigate"||url.pathname.endsWith("/")||url.pathname.endsWith("index.html")){
    /* v144 network-first: pudhu version open pannumbodhe varum.
       Network slow/offline-na 2.5s-la cache shell. Cache problem root fix. */
    e.respondWith(caches.open(CACHE).then(function(c){
      var net=fetch(new Request(req,{cache:"no-cache"})).then(function(res){
        try{c.put("index.html",res.clone())}catch(err){}
        return res;
      }).catch(function(){return null});
      var timeout=new Promise(function(resolve){setTimeout(function(){resolve(null)},2500)});
      return Promise.race([net,timeout]).then(function(res){
        if(res)return res;
        return c.match("index.html").then(function(hit){
          if(hit){e.waitUntil(net);return hit}
          return net;
        });
      });
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function(hit){
    return hit||fetch(req).then(function(res){
      var copy=res.clone();
      caches.open(CACHE).then(function(c){c.put(req,copy)});
      return res;
    });
  }));
});
function websiteTagFromUrl(url){
  var m=String(url||"").match(/#\/website\/([^/?#]+)/);
  if(m){try{return "moontalk-website-"+decodeURIComponent(m[1])}catch(err){return "moontalk-website-"+m[1]}}
  if(String(url||"").indexOf("#/website")>=0)return "moontalk-website";
  return "";
}
self.addEventListener("notificationclick",function(e){
  e.notification.close();
  var data=e.notification.data||{};
  var tag=data.tag||e.notification.tag||"";
  var url=data.url||"";
  /* v75 website chat: payload-la tag illana url hash-la irundhu session edu */
  if(!tag||tag==="moontalk"){var wt=websiteTagFromUrl(url);if(wt)tag=wt}
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(function(list){
    for(var i=0;i<list.length;i++){
      if("focus" in list[i]){
        /* password first: page lock aagi, unlock apram andha chat open aagum */
        try{list[i].postMessage({type:"moontalk-notification",tag:tag,url:url})}catch(err){}
        return list[i].focus();
      }
    }
    if(clients.openWindow)return clients.openWindow("./?notifyTag="+encodeURIComponent(tag||"moontalk"));
  }));
});

self.addEventListener("push",function(e){
  var d={};
  try{d=e.data?e.data.json():{}}catch(err){d={body:e.data?e.data.text():""}}
  var tag=d.tag||"";
  if(!tag&&d.sessionId)tag="moontalk-website-"+d.sessionId;
  if(!tag)tag=websiteTagFromUrl(d.url||"");
  if(!tag)tag="moontalk";
  function show(){
    return self.registration.showNotification(d.title||"Moontalk",{
      body:d.body||"New message",icon:"icon-192.png?v=moonv2",badge:"icon-192.png?v=moonv2",
      tag:tag,renotify:true,silent:false,vibrate:[120,60,120],data:{url:d.url||"./",tag:tag}
    });
  }
  /* v79: app open/visible-na notification venda (endha screen aanalum).
     Relay payload empty, room theriyadhu — visible client irundha suppress,
     close/background-na mattum notification with sound. Wait-e illa. */
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(function(list){
    var visible=list.filter(function(c){return c.visibilityState==="visible"});
    if(visible.length)return null;
    return show();
  }).catch(function(){return show()}));
});

/* v78: push subscription expire/rotate aana pudhu subscription create panni
   open client-ku sollum; client Firestore-la endpoint update pannum. */
self.addEventListener("pushsubscriptionchange",function(e){
  var opts=(e.oldSubscription&&e.oldSubscription.options)||{userVisibleOnly:true};
  e.waitUntil(self.registration.pushManager.subscribe(opts).then(function(){
    return clients.matchAll({type:"window",includeUncontrolled:true});
  }).then(function(list){
    list.forEach(function(c){try{c.postMessage({type:"moontalk-push-resubscribe"})}catch(err){}});
  }).catch(function(){}));
});
