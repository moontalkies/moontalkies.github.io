/* Moontalk service worker: app shell cache + notification click */
var CACHE="moontalk-v75";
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
    /* network first so updates arrive; cache only as offline fallback */
    e.respondWith(fetch(req).then(function(res){
      var copy=res.clone();
      caches.open(CACHE).then(function(c){c.put("index.html",copy)});
      return res;
    }).catch(function(){return caches.match("index.html")}));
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
  e.waitUntil(self.registration.showNotification(d.title||"Moontalk",{
    body:d.body||"New message",icon:"icon-192.png?v=moonicon2",badge:"icon-192.png?v=moonicon2",
    tag:tag,renotify:true,vibrate:[120,60,120],data:{url:d.url||"./",tag:tag}
  }));
});
