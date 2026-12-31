(function(w,d){'use strict';if(w.GeniisModal&&w.GeniisModal.__v==='1.2')return;
var T=[['campaigns','Campagnes','Campaigns'],['agents','Agents','Agents'],['chat','Chat','Chat'],['stats','Statistiques','Analytics']];
var CSS=':host{all:initial;font-family:system-ui,sans-serif;color:#0f172a}*{box-sizing:border-box}[hidden]{display:none!important}.g-bd{position:fixed;inset:0;z-index:2147483500;background:rgba(15,23,42,.64);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:12px}.g-bx{width:94vw;max-width:1620px;height:90vh;background:#fff;border:1px solid #cbd5e1;border-radius:16px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(2,6,23,.36)}.g-hd{background:#0f172a;color:#f8fafc;padding:8px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #1e293b;flex-wrap:wrap}.g-br,.g-ac,.g-rw{display:flex;align-items:center;gap:6px}.g-br{min-width:0}.g-lg{width:26px;height:26px;border-radius:7px;background:#4338ca;color:#fff;display:flex;align-items:center;justify-content:center;font:800 13px/1 inherit;flex-shrink:0}.g-tt,.g-mt{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.g-tt{font:700 13.5px/1.2 inherit;max-width:24vw}.g-mt{font:400 11px/1.2 inherit;color:#94a3b8;max-width:30vw}.g-ts{display:flex;gap:3px;background:#1e293b;padding:3px;border-radius:9px;border:1px solid #334155}.g-t{background:none;border:0;color:#cbd5e1;font:600 12px/1.2 inherit;padding:6px 10px;border-radius:7px;cursor:pointer;white-space:nowrap}.g-t[aria-selected="true"]{background:#4f46e5;color:#fff}.g-b,.g-bb{border:1px solid #334155;background:#1e293b;color:#f8fafc;font:600 12px/1.2 inherit;padding:7px 10px;border-radius:8px;cursor:pointer;white-space:nowrap;text-decoration:none}.g-b:disabled{opacity:.5}.g-bb{background:#4f46e5;border:0;font-weight:700}.g-bp{background:#0d9488;border-color:#0d9488;color:#fff}.g-bl{background:#f8fafc;border-color:#cbd5e1;color:#0f172a}.g-tsm{background:#064e3b;color:#d1fae5;font:600 11.5px/1.3 inherit;padding:5px 12px}.g-by{flex:1;min-height:0;overflow-y:auto;background:#f8fafc;display:flex;flex-direction:column}.g-fr{width:100%;height:100%;flex:1;min-height:0;border:0;background:#fff}.g-st{flex:1;display:flex;align-items:center;justify-content:center;padding:16px}.g-cd{width:100%;max-width:480px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px}.g-cd h3{margin:0 0 6px;font-size:16px}.g-cd p{margin:0 0 12px;font-size:13px;line-height:1.45;color:#475569}.g-cx{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-size:12px;color:#334155;margin-bottom:12px}.g-sp{width:24px;height:24px;border:3px solid #cbd5e1;border-top-color:#4f46e5;border-radius:50%;animation:gsp .7s linear infinite;margin-bottom:10px}.g-bar{position:fixed;right:16px;bottom:16px;z-index:2147483499;background:#0f172a;color:#fff;border:1px solid #334155;border-radius:11px;padding:6px 8px;display:flex;align-items:center;gap:6px;box-shadow:0 12px 28px rgba(2,6,23,.35)}.g-x{background:none;border:0;color:#94a3b8;font-size:16px;cursor:pointer;padding:2px 5px}@keyframes gsp{to{transform:rotate(360deg)}}@media(max-width:768px){.g-bd{padding:0}.g-bx{width:100vw;height:100dvh;border-radius:0;border:0}.g-mt{display:none}.g-ts{order:3;width:100%;overflow-x:auto}}';
var host,sr,M={},bound=0,rq=0,tm,S={open:0,min:0,sid:'',tab:'campaigns',ctx:{},o:{},org:'',eu:'',fb:'',rdy:0,rn:0,lang:'fr'};
function en(){return S.lang==='en';}
function tx(f,e){return en()?e:f;}
function tL(id){for(var i=0;i<T.length;i++)if(T[i][0]===id)return en()?T[i][2]:T[i][1];return id;}
function el(t,c,x,fn){var n=d.createElement(t);if(c)n.className=c;if(typeof x==='string')n.textContent=x;if(fn){if(t==='button')n.type='button';n.onclick=fn;}return n;}
function og(u){try{return new URL(u).origin;}catch(e){return '';}}
function su(u){if(!u||typeof u!=='string')return '';try{var x=new URL(u,w.location.href),p=x.protocol,h=x.hostname;return p==='https:'||(p==='http:'&&(/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(h)||/\.local$/i.test(h)))?x.href:'';}catch(e){return '';}}
function dom(){
if(host&&sr)return;
host=d.getElementById('geniis-unified-modal-host')||d.createElement('div');
if(!host.parentNode){host.id='geniis-unified-modal-host';d.body.appendChild(host);}
sr=host.shadowRoot||host.attachShadow({mode:'open'});sr.textContent='';
sr.appendChild(el('style','',CSS));
var bd=el('div','g-bd',null,function(ev){if(ev.target===bd)min();});bd.hidden=1;bd.setAttribute('role','dialog');bd.setAttribute('aria-modal','true');
var bx=el('div','g-bx'),hd=el('div','g-hd'),br=el('div','g-br');br.appendChild(el('div','g-lg','G'));
var tw=el('div');tw.style.minWidth='0';var tt=el('div','g-tt','GENIIS'),mt=el('div','g-mt','');tw.appendChild(tt);tw.appendChild(mt);br.appendChild(tw);
var ts=el('div','g-ts');ts.setAttribute('role','tablist');var tbs={};
T.forEach(function(tb){var b=el('button','g-t',tb[1],function(){sel(tb[0]);});b.setAttribute('role','tab');ts.appendChild(b);tbs[tb[0]]=b;});
var ac=el('div','g-ac'),fb=el('button','g-b g-bp','',function(){full(S.tab);}),mb=el('button','g-b','',min),xb=el('button','g-b','×',cls);
ac.appendChild(fb);ac.appendChild(mb);ac.appendChild(xb);hd.appendChild(br);hd.appendChild(ts);hd.appendChild(ac);
var tsE=el('div','g-tsm');tsE.hidden=1;
var by=el('div','g-by'),sb=el('div','g-st'),fr=el('iframe','g-fr');fr.hidden=1;fr.title='GENIIS';
fr.allow='clipboard-read; clipboard-write; microphone';
fr.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads');
by.appendChild(sb);by.appendChild(fr);bx.appendChild(hd);bx.appendChild(tsE);bx.appendChild(by);bd.appendChild(bx);
var bar=el('div','g-bar');bar.hidden=1;var bb=el('button','g-bb','',rst),bx2=el('button','g-x','×',cls);
bar.appendChild(bb);bar.appendChild(bx2);sr.appendChild(bd);sr.appendChild(bar);
M={bd:bd,tt:tt,mt:mt,tbs:tbs,fb:fb,mb:mb,toast:tsE,sb:sb,fr:fr,bar:bar,bb:bb};
if(!bound){bound=1;d.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&S.open&&!S.min)min();});w.addEventListener('message',msg);}
}
function tst(m){if(!M.toast||!m)return;if(tm)clearTimeout(tm);M.toast.textContent=String(m);M.toast.hidden=0;tm=setTimeout(function(){if(M.toast)M.toast.hidden=1;},4000);}
function uh(){
if(!M.tt)return;
var c=S.ctx||{},sl=c.siteName||S.sid||'Site',p=[];
M.tt.textContent='GENIIS · '+sl;
if(typeof c.seoScore==='number'&&!isNaN(c.seoScore))p.push('SEO '+c.seoScore+'/100');
['keyword','postTitle','siteUrl'].forEach(function(k){if(c[k])p.push(c[k]);});
M.mt.textContent=p.join(' · ');
T.forEach(function(tb){var b=M.tbs[tb[0]];if(b){b.textContent=en()?tb[2]:tb[1];b.setAttribute('aria-selected',S.tab===tb[0]?'true':'false');}});
M.fb.textContent=S.tab==='stats'?tx('Statistiques ↗','Analytics ↗'):tx('Ouvrir GENIIS ↗','Open GENIIS ↗');
M.mb.textContent=tx('Réduire','Minimize');
M.bb.textContent=tx('Reprendre GENIIS','Resume GENIIS')+' · '+tL(S.tab)+' ('+sl+')';
}
function pf(p){if(M.fr&&M.fr.contentWindow&&S.org)try{M.fr.contentWindow.postMessage(p,S.org);}catch(e){}}
function sel(id){S.tab=id;uh();if(!M.fr.hidden&&S.rdy)pf({type:'GENIIS_SET_TAB',tab:id,targetTab:id,context:S.ctx||{}});}
function crd(k,h,m,acts){
M.fr.hidden=1;M.sb.hidden=0;M.sb.textContent='';
var cd=el('div','g-cd');if(k==='loading')cd.appendChild(el('div','g-sp'));
cd.appendChild(el('h3','',h));cd.appendChild(el('p','',m));
var c=S.ctx||{},i=[];
['siteName','siteUrl','keyword'].forEach(function(k){if(c[k])i.push(c[k]);});
if(typeof c.seoScore==='number')i.push('SEO '+c.seoScore+'/100');
if(c.criticalIssuesCount)i.push(c.criticalIssuesCount+' '+tx('critique(s)','critical'));
if(i.length)cd.appendChild(el('div','g-cx',i.join(' · ')));
if(acts&&acts.length){
var rw=el('div','g-rw');
acts.forEach(function(a){
var u=a.href?su(a.href):'';if(a.href&&!u)return;
var n=u?el('a',a.pri?'g-b g-bp':'g-b g-bl',a.lbl):el('button',a.pri?'g-b g-bp':'g-b g-bl',a.lbl,a.fn);
if(u){n.href=u;n.target='_blank';n.rel='noopener noreferrer';}rw.appendChild(n);
});cd.appendChild(rw);}
M.sb.appendChild(cd);
}
function api(path,pl,prov){
if(typeof prov==='function')return prov(pl);
var wp=S.o.wpAjax;
if(wp&&wp.ajaxUrl){
var fd=new FormData();fd.append('action',path==='embed'?'genuis_geniis_embed_session':'genuis_geniis_full_launch_url');
fd.append('nonce',wp.nonce||'');fd.append('post_id',String(S.ctx.postId||wp.postId||0));
fd.append('context_json',JSON.stringify(S.ctx||{}));fd.append('target_tab',String(pl.targetTab||S.tab));
fd.append('parent_origin',w.location.origin);
return fetch(wp.ajaxUrl,{method:'POST',body:fd}).then(function(r){return r.json();}).then(function(j){return(j&&j.success&&j.data)?j.data:{ok:false,status:'unreachable',message:(j&&j.data)||'WP error'};});
}
var hd={'Content-Type':'application/json'},tk=w.__GSEO_TOKEN__||(w.sessionStorage&&sessionStorage.getItem('gseo_token'));
if(tk)hd['Authorization']='Bearer '+tk;
return fetch(path==='embed'?'/api/geniis/embed-session':'/api/geniis/full-launch-url',{method:'POST',credentials:'include',headers:hd,body:JSON.stringify(pl)})
.then(function(r){return r.json().catch(function(){return{ok:false,status:'unreachable'};});});
}
function pop(url){
var s=su(url);if(!s){tst(tx('URL SSO invalide.','Invalid SSO URL.'));return;}
if(!w.open(s,'_blank','noopener,noreferrer'))crd('info',tx('Lien SSO prêt (60 s)','SSO link ready'),tx('Ouvrez GENIIS connecté :','Open GENIIS:'),[{lbl:tx('Ouvrir GENIIS ↗','Open GENIIS ↗'),pri:1,href:s},{lbl:tx('Retour','Back'),fn:function(){if(S.eu){M.sb.hidden=1;M.fr.hidden=0;}else load();}}]);
}
function load(){
var id=++rq;S.rdy=0;crd('loading',tx('Connexion SSO GENIIS…','GENIIS SSO…'),tx('Injection du contexte SEO…','Injecting SEO context…'),[]);
api('embed',{siteId:S.sid,targetTab:S.tab,context:S.ctx||{},parentOrigin:w.location.origin},S.o.sessionProvider).then(function(r){
if(id!==rq||!S.open)return;
var eu=r&&r.ok?su(r.embedUrl):'';
if(eu){S.eu=eu;S.org=r.allowedOrigin||og(eu);S.fb=su(r.launchUrl)||'';M.sb.hidden=1;M.fr.hidden=0;M.fr.src=eu;return;}
var s=(r&&r.status)||'unreachable',rt={lbl:tx('Réessayer','Retry'),pri:1,fn:load},cu=r?su(r.connectUrl):'';
if(s==='unconfigured'){
var a=[];if(typeof S.o.onConfigureBridge==='function')a.push({lbl:tx('Relier GENIIS','Connect GENIIS'),pri:1,fn:function(){min();S.o.onConfigureBridge();}});
a.push({lbl:tx('Vérifier','Verify'),pri:!a.length,fn:load});
crd('unconfigured',tx('Relier GENIIS','Connect GENIIS'),(r&&r.message)||tx('GENIIS_APP_URL, GENIIS_BRIDGE_SECRET (et GENIIS_BRIDGE_KEY_ID optionnel) requis.','GENIIS_APP_URL, GENIIS_BRIDGE_SECRET (optional GENIIS_BRIDGE_KEY_ID) required.'),a);
}else if(s==='auth_required'&&cu){
crd('auth',tx('Appairage GENIIS requis','Pairing required'),tx('Autorisez votre compte puis ouvrez.','Authorize then open.'),[{lbl:tx('Autoriser GENIIS ↗','Authorize ↗'),pri:1,href:cu},{lbl:tx('Ouvrir','Open'),fn:load}]);
}else crd('error',tx('GENIIS indisponible','GENIIS unavailable'),(r&&r.message)||tx('Ticket SSO indisponible.','SSO ticket unavailable.'),[rt]);
}).catch(function(){if(id!==rq||!S.open)return;crd('error',tx('Erreur réseau','Network error'),tx('Vérifiez la liaison serveur.','Check bridge.'),[{lbl:tx('Réessayer','Retry'),pri:1,fn:load}]);});
}
function full(t){
M.fb.disabled=true;
api('full',{siteId:S.sid,targetTab:t||S.tab,context:S.ctx||{},parentOrigin:w.location.origin},S.o.fullLaunchProvider).then(function(r){
M.fb.disabled=false;
var u=(r&&r.ok&&su(r.launchUrl||r.url))||su(S.fb);
if(u)pop(u);else tst((r&&r.message)||tx('Lien SSO indisponible.','SSO link unavailable.'));
}).catch(function(){M.fb.disabled=false;var fb=su(S.fb);if(fb)pop(fb);else tst(tx('Erreur SSO.','SSO error.'));});
}
function msg(ev){
if(!S.open||!S.org||ev.origin!==S.org)return;
if(M.fr&&M.fr.contentWindow&&ev.source&&ev.source!==M.fr.contentWindow)return;
var q=ev.data;if(!q||typeof q!=='object'||!q.type)return;
if(q.type==='GENIIS_READY'){S.rdy=1;pf({type:'GENIIS_CONTEXT_SYNC',tab:S.tab,targetTab:S.tab,context:S.ctx||{}});}
else if(q.type==='GENIIS_RESIZE'){var h=Number(q.height||0);if(h>320&&M.fr)M.fr.style.minHeight=Math.min(h,1400)+'px';}
else if(q.type==='GENIIS_AUTH_REQUIRED'){if(S.rn<1){S.rn+=1;load();}else crd('auth',tx('Session expirée','Session expired'),tx('Renouvelez le ticket SSO.','Renew SSO ticket.'),[{lbl:tx('Réessayer','Retry'),pri:1,fn:load}]);}
else if(q.type==='GENIIS_OPEN_FULL_APP')full(q.targetPath||q.targetTab||S.tab);
else if(/^GENIIS_.*_(CREATED|UPDATED|COMPLETED)$/.test(q.type)){tst(tx('Synchronisé avec GENIIS ✓','Synced ✓'));if(typeof S.o.onAction==='function')S.o.onAction(q.type,q.payload||q);}
else if(q.type==='GENIIS_SEO_INSERT_CONTENT'){if(typeof S.o.onInsertContent==='function')Promise.resolve(S.o.onInsertContent(q.payload||q)).then(function(ok){pf({type:'GENIIS_SEO_INSERT_RESULT',ok:!!ok});tst(ok?tx('Contenu inséré ✓','Inserted ✓'):tx('Reçu.','Received.'));}).catch(function(){pf({type:'GENIIS_SEO_INSERT_RESULT',ok:false});});}
else if(q.type==='GENIIS_CLOSE')cls();
}
function open(o){
dom();o=o||{};
var ns=String(o.siteId||(o.context&&o.context.siteId)||'default'),nt=o.targetTab||'campaigns';
var al=S.open&&S.sid===ns&&M.fr&&!M.fr.hidden&&M.fr.src&&M.fr.src!=='about:blank'&&!o.forceReload;
S.o=o;S.lang=String(o.lang||'fr').toLowerCase().indexOf('en')===0?'en':'fr';
S.sid=ns;S.tab=nt;S.ctx=o.context||{};S.open=1;S.min=0;
M.bar.hidden=1;M.bd.hidden=0;uh();
if(al){M.sb.hidden=1;M.fr.hidden=0;pf({type:'GENIIS_SET_TAB',tab:S.tab,targetTab:S.tab,context:S.ctx});return;}
S.rn=0;load();
}
function min(){if(!S.open)return;S.min=1;M.bd.hidden=1;M.bar.hidden=0;uh();}
function rst(){if(!S.open)return;S.min=0;M.bar.hidden=1;M.bd.hidden=0;uh();}
function cls(){++rq;S.open=0;S.min=0;S.rdy=0;S.org='';S.eu='';S.fb='';if(M.bd)M.bd.hidden=1;if(M.bar)M.bar.hidden=1;if(M.fr){M.fr.src='about:blank';M.fr.hidden=1;}if(typeof S.o.onClose==='function')S.o.onClose();}
w.GeniisModal={__v:'1.2',open:open,minimize:min,restore:rst,close:cls,refreshSession:load,selectTab:sel,getState:function(){return{open:!!S.open,minimized:!!S.min,siteId:S.sid,targetTab:S.tab,ready:!!S.rdy};}};
})(window,document);
