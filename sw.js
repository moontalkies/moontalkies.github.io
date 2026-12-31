/* Moontalk service worker: app shell cache + notification click */
var CACHE="moontalk-v78";
var SHELL=["./","index.html","manifest.webmanifest","icon-192.png?v=moonicon2","icon-512.png?v=moonicon2","icon-maskable-512.png?v=moonicon2","apple-touch-icon.png?v=moonicon2","favicon.png?v=moonicon2","splash-anime.jpg"];
self.addEventListener("install",function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(SHELL)}).then(function(){return self.skipWaiting()}));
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
    /* v76 race: network 900ms-kulla vandha fresh, illana cache instant paint
       (notification tap-la full HTML download wait dhaan late open root).
       Background fetch cache-a update pannum, next open fresh. */
    e.respondWith(caches.open(CACHE).then(function(c){
      var net=fetch(req).then(function(res){
        try{c.put("index.html",res.clone())}catch(err){}
        return res;
      });
      return Promise.race([
        net,
        new Promise(function(resolve){setTimeout(function(){resolve(c.match("index.html"))},900)})
      ]).then(function(res){return res||net}).catch(function(){return c.match("index.html")});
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
    if(clients.openWindow)return clients.openWindow("./"+(tag?("?notifyTag="+encodeURIComponent(tag)):""));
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
      body:d.body||"New message",icon:"icon-192.png?v=moonicon2",badge:"icon-192.png?v=moonicon2",
      tag:tag,renotify:true,silent:false,vibrate:[120,60,120],data:{url:d.url||"./",tag:tag}
    });
  }
  /* v76: adhe chat open-la viewing-na notification venda. Focused visible
     client-kittta ketu, recent incoming adhe room-na suppress. Vera chat /
     list / background / close-na notification with sound varum. */
  e.waitUntil(clients.matchAll({type:"window",includeUncontrolled:true}).then(function(list){
    /* v78: visible client ellaame check. Oru client-um visible illana
       (close/background) udane notification with sound. Visible client
       adhe chat viewing + recent incoming-na mattum suppress. */
    var visible=list.filter(function(c){return c.visibilityState==="visible"});
    if(!visible.length)return show();
    return Promise.all(visible.map(function(client){
      return new Promise(function(resolve){
        var done=false;
        var finish=function(suppress){if(done)return;done=true;resolve(!!suppress)};
        try{
          var ch=new MessageChannel();
          ch.port1.onmessage=function(ev){finish(!!(ev.data&&ev.data.suppress))};
          client.postMessage({type:"moontalk-push-check",tag:tag},[ch.port2]);
        }catch(err){finish(false);return}
        setTimeout(function(){finish(false)},2600);
      });
    })).then(function(results){
      return results.indexOf(true)>=0?null:show();
    });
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
