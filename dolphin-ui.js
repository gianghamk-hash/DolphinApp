/* ============================================================
   DOLPHIN UI EXTRAS v6.1
   ─────────────────────────────────────────────────────────────
   • N6: Global Toast System (thống nhất 4 app)
   • A4: Alert đơn quá 5 phút trên Landing
   • C2: Empty State Illustrations cho 3 app con
   • D1: Mini Dashboard cho Manager — ĐẨY XUỐNG CUỐI LANDING
   ─────────────────────────────────────────────────────────────
   ============================================================ */
(function(){
  'use strict';

  /* ============================================================
     CONFIG
     ============================================================ */
  var AREAS = [
    { key:'lounge', label:'Lounge',     icon:'🍸', app:'lounge' },
    { key:'bungalow',    label:'Bungalow',   icon:'🌴', app:'bungalow' },
    { key:'restaurant',    label:'Restaurant', icon:'🍽️', app:'restaurant' }
  ];

  var DELAY_MS      = 5 * 60 * 1000;
  var ALERT_POLL_MS = 20000;

  var TOAST_MAX        = 5;
  var TOAST_DEFAULT_MS = 3200;
  var TOAST_ERR_MS     = 5200;
  var TOAST_LOADING_MS = 0;

  /* ============================================================
     HELPERS
     ============================================================ */
  function hasLanding(){ return !!document.getElementById('landing'); }
  function isIframe(){ try { return window.parent !== window; } catch(e){ return false; } }
  function isManager(){ return navigator.userAgent.indexOf('DolphinManager') >= 0; }

  function escapeHtml(s){
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, function(c){
      return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
    });
  }

  function detectArea(){
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('lounge') >= 0)     return 'lounge';
    if (p.indexOf('bungalow') >= 0)   return 'bungalow';
    if (p.indexOf('restaurant') >= 0) return 'restaurant';
    if (p.indexOf('ranking') >= 0)    return 'ranking';
    if (p.indexOf('show') >= 0)       return 'show';
    if (p.indexOf('dashboard') >= 0)  return 'manager';
    return 'default';
  }

  function initLoungeMenuPhotos(){
    const grid=document.getElementById('menu-items-grid');
    if(!grid)return;
    const base=new URL('./assets/lounge-menu/',location.href);
    // The row-major positions in each atlas are bound to product IDs.
    const atlases=[
      ['coffee-hot-v1','HOT',3,[1,2,3,4,5,7,8]],
      ['coffee-iced-v1','COLD',3,[24,1,2,3,6,7,8]],
      ['tea-hot-v1','HOT',3,[13,14,15,16,17,18,19]],
      ['tea-iced-v1','COLD',3,[13,14,15,16,17,18,19]],
      ['juice-v2','COLD',2,[9,10,11,12]]
    ];
    const drinks=new Map();
    for(const [name,temperature,side,ids] of atlases){
      const url=new URL(name+'.webp',base).href;
      ids.forEach((id,cell)=>{
        const key='l-m-'+id;
        if(!drinks.has(key))drinks.set(key,{});
        drinks.get(key)[temperature]={url,size:side*100,x:100*(cell%side)/(side-1),y:100*Math.floor(cell/side)/(side-1)};
      });
    }
    // Hot Vietnamese coffee uses the same white cup photo as hot Americano.
    drinks.get('l-m-7').HOT=drinks.get('l-m-1').HOT;
    // Cappuccino uses the Latte photo for each temperature.
    drinks.set('l-m-2',drinks.get('l-m-3'));
    const pastries=new Map([['card-l-m-22','green-tea-cake'],['card-l-m-23','blueberry-cake']]);

    const styles=document.createElement('style');
    styles.textContent=`
      .lounge-menu-photo{display:block;width:100%;aspect-ratio:1;border-radius:12px;margin-bottom:12px;background:#08090b}
      .lounge-menu-drink{background-repeat:no-repeat}
      .lounge-menu-split{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;gap:2px;overflow:hidden}
      .lounge-menu-split > span{aspect-ratio:1}
      .lounge-menu-pastry{height:auto;object-fit:contain;background:radial-gradient(ellipse at 50% 68%,#242126,#08090b 76%)}
      #modal-hot-cold > .glass-card{max-height:calc(100dvh - 32px);overflow-y:auto}
      #modal-hot-cold .lounge-temperature-photo{display:block;width:calc(100% - 12px);aspect-ratio:1;border-radius:10px}
      #modal-hot-cold .lounge-temperature-photo[hidden],#modal-hot-cold .lounge-temperature-photo:not([hidden]) + span{display:none}
      @media(max-width:639px){
        #menu-items-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        #menu-items-grid .menu-card{padding:10px}
        #menu-items-grid .menu-card h3{font-size:.875rem}
        #menu-items-grid .menu-card button{min-height:44px}
        #menu-items-grid .menu-card .shrink-0 > div button{width:34px}
        #menu-items-grid .menu-card .shrink-0 > div span{padding-inline:8px}
      }`;
    document.head.appendChild(styles);

    function paintPhoto(el,drink){
      el.style.backgroundImage=`url("${drink.url}")`;
      el.style.backgroundSize=`${drink.size}% ${drink.size}%`;
      el.style.backgroundPosition=`${drink.x}% ${drink.y}%`;
    }

    function attachTemperaturePhotos(){
      const modal=document.getElementById('modal-hot-cold');
      const handleMenuClick=window.handleMenuClick;
      if(!modal||typeof handleMenuClick!=='function')return;
      const previews=new Map(['HOT','COLD'].map(temperature=>{
        const button=document.getElementById('lbl-btn-'+temperature.toLowerCase())?.closest('button');
        if(!button)return [temperature,null];
        const photo=document.createElement('span');
        photo.className='lounge-menu-drink lounge-temperature-photo';
        photo.setAttribute('aria-hidden','true');
        photo.hidden=true;
        button.prepend(photo);
        return [temperature,photo];
      }));
      window.handleMenuClick=function(itemId,delta){
        const wasHidden=modal.classList.contains('hidden');
        const result=handleMenuClick.apply(this,arguments);
        if(delta>0&&wasHidden&&!modal.classList.contains('hidden')){
          const options=drinks.get(itemId);
          for(const [temperature,photo] of previews){
            if(!photo)continue;
            const drink=options?.[temperature];
            photo.hidden=!drink;
            if(drink)paintPhoto(photo,drink);
          }
        }
        return result;
      };
    }
    if(typeof window.handleMenuClick==='function')attachTemperaturePhotos();
    else document.addEventListener('DOMContentLoaded',attachTemperaturePhotos,{once:true});

    function renderPhotos(){
      for(const card of grid.children){
        if(card.firstElementChild?.classList.contains('lounge-menu-photo'))continue;
        const id=card.id.slice('card-'.length),options=drinks.get(id),cake=pastries.get(card.id);
        if(!options&&!cake)continue;
        const photo=document.createElement(cake?'img':'div');
        if(cake){
          photo.className='lounge-menu-photo lounge-menu-pastry';
          photo.alt='';photo.width=480;photo.height=480;
          photo.loading='lazy';photo.decoding='async';
          photo.src=new URL(cake+'-v1.webp',base).href;
        }else{
          const cart=window.state?.cart;
          const hot=options.HOT&&cart?.[id+'_HOT']>0;
          const cold=options.COLD&&cart?.[id+'_COLD']>0;
          photo.setAttribute('aria-hidden','true');
          if(hot&&cold){
            photo.className='lounge-menu-photo lounge-menu-split';
            for(const drink of [options.HOT,options.COLD]){
              const tile=document.createElement('span');
              tile.className='lounge-menu-drink';
              paintPhoto(tile,drink);
              photo.appendChild(tile);
            }
          }else{
            photo.className='lounge-menu-photo lounge-menu-drink';
            paintPhoto(photo,cold?options.COLD:options.HOT||options.COLD);
          }
        }
        card.prepend(photo);
      }
    }
    new MutationObserver(renderPhotos).observe(grid,{childList:true});
    renderPhotos();
  }

  /* ============================================================
     ══════════════ N6: GLOBAL TOAST SYSTEM ══════════════
     ============================================================ */
  var ToastSystem = (function(){

    var container = null;
    var activeToasts = [];

    var TYPE_MAP = {
      success: { icon:'✅', color:'#22C55E', bg1:'rgba(22,163,74,.98)',  bg2:'rgba(21,128,61,.98)' },
      error:   { icon:'❌', color:'#EF4444', bg1:'rgba(220,38,38,.98)',  bg2:'rgba(153,27,27,.98)' },
      warning: { icon:'⚠️', color:'#F59E0B', bg1:'rgba(217,119,6,.98)',  bg2:'rgba(146,64,14,.98)' },
      info:    { icon:'ℹ️', color:'#3B82F6', bg1:'rgba(37,99,235,.98)',  bg2:'rgba(30,64,175,.98)' },
      loading: { icon:'⏳', color:'#FBD77A', bg1:'rgba(15,61,56,.98)',   bg2:'rgba(10,43,40,.98)' }
    };

    function injectStyles(){
      if (document.getElementById('dolphinToastStyles')) return;
      var s = document.createElement('style');
      s.id = 'dolphinToastStyles';
      s.textContent = [
        '#dtoastContainer{',
        '  position:fixed;top:calc(16px + var(--dolphin-safe-top,0px));right:16px;z-index:9999;',
        '  display:flex;flex-direction:column;gap:10px;',
        '  pointer-events:none;max-width:min(92vw,400px);width:max-content;',
        '  font-family:"Nunito",-apple-system,BlinkMacSystemFont,sans-serif;',
        '}',
        '@media(max-width:640px){',
        '  #dtoastContainer{ top:calc(10px + var(--dolphin-safe-top,0px));left:10px;right:10px;max-width:none;width:auto;align-items:stretch; }',
        '}',
        '.dtoast{',
        '  position:relative;display:flex;align-items:center;gap:12px;',
        '  padding:12px 14px;border-radius:14px;color:#fff;',
        '  font-size:13px;font-weight:800;letter-spacing:.02em;',
        '  box-shadow:0 12px 36px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.08) inset;',
        '  pointer-events:auto;cursor:default;',
        '  backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);',
        '  overflow:hidden;will-change:transform,opacity;',
        '  transform-origin:top right;opacity:0;',
        '  transform:translateX(120%) scale(.94);',
        '  transition:opacity .28s cubic-bezier(.16,1,.3,1),transform .34s cubic-bezier(.16,1,.3,1);',
        '}',
        '.dtoast.show{ opacity:1;transform:translateX(0) scale(1); }',
        '.dtoast.hide{ opacity:0;transform:translateX(120%) scale(.94); }',
        '@media(max-width:640px){',
        '  .dtoast{ transform-origin:top center;transform:translateY(-120%) scale(.94); }',
        '  .dtoast.show{ transform:translateY(0) scale(1); }',
        '  .dtoast.hide{ transform:translateY(-120%) scale(.94); }',
        '}',
        '.dtoast[data-type="success"]{',
        '  background:linear-gradient(135deg,rgba(22,163,74,.98),rgba(21,128,61,.98));',
        '  border:1px solid rgba(74,222,128,.4);',
        '  box-shadow:0 12px 36px rgba(22,163,74,.5),0 0 24px rgba(74,222,128,.35),0 0 0 1px rgba(74,222,128,.15) inset;',
        '}',
        '.dtoast[data-type="error"]{',
        '  background:linear-gradient(135deg,rgba(220,38,38,.98),rgba(153,27,27,.98));',
        '  border:1px solid rgba(248,113,113,.4);',
        '  box-shadow:0 12px 36px rgba(220,38,38,.55),0 0 24px rgba(248,113,113,.35),0 0 0 1px rgba(248,113,113,.15) inset;',
        '}',
        '.dtoast[data-type="warning"]{',
        '  background:linear-gradient(135deg,rgba(217,119,6,.98),rgba(146,64,14,.98));',
        '  border:1px solid rgba(251,191,36,.45);',
        '  box-shadow:0 12px 36px rgba(217,119,6,.55),0 0 24px rgba(251,191,36,.35),0 0 0 1px rgba(251,191,36,.18) inset;',
        '}',
        '.dtoast[data-type="info"]{',
        '  background:linear-gradient(135deg,rgba(37,99,235,.98),rgba(30,64,175,.98));',
        '  border:1px solid rgba(96,165,250,.4);',
        '  box-shadow:0 12px 36px rgba(37,99,235,.5),0 0 24px rgba(96,165,250,.35),0 0 0 1px rgba(96,165,250,.15) inset;',
        '}',
        '.dtoast[data-type="loading"]{',
        '  background:linear-gradient(135deg,rgba(15,61,56,.98),rgba(10,43,40,.98));',
        '  border:1px solid rgba(244,184,66,.5);',
        '  box-shadow:0 12px 36px rgba(0,0,0,.55),0 0 28px rgba(244,184,66,.4),0 0 0 1px rgba(244,184,66,.15) inset;',
        '}',
        '.dtoast .dt-icon{',
        '  font-size:20px;line-height:1;flex-shrink:0;',
        '  filter:drop-shadow(0 0 8px rgba(255,255,255,.35));',
        '  display:flex;align-items:center;justify-content:center;width:26px;height:26px;',
        '}',
        '.dtoast[data-type="loading"] .dt-icon{ animation:dtSpin 1.4s linear infinite; }',
        '@keyframes dtSpin{ to{ transform:rotate(360deg); } }',
        '.dtoast .dt-body{ flex:1;min-width:0;display:flex;flex-direction:column;gap:2px; }',
        '.dtoast .dt-title{ font-weight:900;font-size:13px;letter-spacing:.03em;line-height:1.25;text-shadow:0 1px 2px rgba(0,0,0,.35);word-break:break-word; }',
        '.dtoast .dt-sub{ font-size:11px;font-weight:700;opacity:.9;letter-spacing:.02em;line-height:1.3;word-break:break-word; }',
        '.dtoast .dt-close{',
        '  flex-shrink:0;width:22px;height:22px;border-radius:50%;border:none;',
        '  background:rgba(255,255,255,.15);color:#fff;font-size:11px;font-weight:900;',
        '  cursor:pointer;display:flex;align-items:center;justify-content:center;',
        '  padding:0;transition:background .15s,transform .15s;font-family:inherit;line-height:1;',
        '}',
        '.dtoast .dt-close:hover{ background:rgba(255,255,255,.3);transform:scale(1.1); }',
        '.dtoast .dt-close:active{ transform:scale(.92); }',
        '.dtoast .dt-progress{',
        '  position:absolute;left:0;right:0;bottom:0;height:3px;',
        '  background:rgba(255,255,255,.15);overflow:hidden;border-radius:0 0 14px 14px;',
        '}',
        '.dtoast .dt-progress::before{',
        '  content:"";position:absolute;inset:0;',
        '  background:linear-gradient(90deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.7) 50%,rgba(255,255,255,0) 100%);',
        '  transform:translateX(-100%);animation:dtProgress 3.2s linear forwards;',
        '}',
        '@keyframes dtProgress{ to{ transform:translateX(100%); } }',
        '@media(prefers-reduced-motion:reduce){',
        '  .dtoast{ transition:opacity .01s;transform:none !important; }',
        '  .dtoast.show{ opacity:1; }',
        '  .dtoast.hide{ opacity:0; }',
        '  .dtoast .dt-progress::before{ animation:none; }',
        '  .dtoast[data-type="loading"] .dt-icon{ animation:none; }',
        '}'
      ].join('\n');
      document.head.appendChild(s);
    }

    function ensureContainer(){
      if (container) return container;
      container = document.getElementById('dtoastContainer');
      if (container) return container;
      container = document.createElement('div');
      container.id = 'dtoastContainer';
      container.setAttribute('role', 'region');
      container.setAttribute('aria-label', 'Thông báo');
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
      return container;
    }

    function createToast(opts){
      var type = opts.type || 'info';
      var cfg = TYPE_MAP[type] || TYPE_MAP.info;
      var duration = typeof opts.duration === 'number' ? opts.duration : TOAST_DEFAULT_MS;

      var el = document.createElement('div');
      el.className = 'dtoast';
      el.dataset.type = type;
      el.setAttribute('role', type === 'error' ? 'alert' : 'status');

      var iconHtml;
      if (opts.icon != null && opts.icon !== '') {
        iconHtml = '<span class="dt-icon">' + escapeHtml(opts.icon) + '</span>';
      } else {
        iconHtml = '<span class="dt-icon">' + cfg.icon + '</span>';
      }

      var titleHtml = opts.title
        ? '<div class="dt-title">' + escapeHtml(opts.title) + '</div>'
        : '';

      var bodyHtml;
      if (opts.title) {
        bodyHtml = titleHtml +
          (opts.message ? '<div class="dt-sub">' + escapeHtml(opts.message) + '</div>' : '');
      } else {
        bodyHtml = '<div class="dt-title">' + escapeHtml(opts.message || '') + '</div>';
      }

      var closeHtml = opts.dismissible === false
        ? ''
        : '<button class="dt-close" type="button" aria-label="Đóng">✕</button>';

      var progressHtml = (duration > 0 && opts.showProgress !== false)
        ? '<div class="dt-progress" style="animation-duration:' + duration + 'ms"></div>'
        : '';

      el.innerHTML = iconHtml +
        '<div class="dt-body">' + bodyHtml + '</div>' +
        closeHtml + progressHtml;

      var closeBtn = el.querySelector('.dt-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', function(e){
          e.stopPropagation();
          dismiss(el);
        });
      }

      if (type !== 'loading' && opts.clickToDismiss !== false) {
        el.addEventListener('click', function(e){
          if (e.target.closest('.dt-close')) return;
          dismiss(el);
        });
      }

      return { el: el, duration: duration, type: type };
    }

    function show(opts){
      if (!opts || (!opts.message && !opts.title)) return null;
      injectStyles();
      var c = ensureContainer();

      while (activeToasts.length >= TOAST_MAX) {
        var oldest = activeToasts.shift();
        if (oldest && oldest.el && oldest.el.parentNode) {
          oldest.el.classList.add('hide');
          (function(el){
            setTimeout(function(){ if (el.parentNode) el.parentNode.removeChild(el); }, 320);
          })(oldest.el);
        }
        if (oldest && oldest.timer) clearTimeout(oldest.timer);
      }

      var obj = createToast(opts);
      c.appendChild(obj.el);
      activeToasts.push(obj);

      requestAnimationFrame(function(){
        requestAnimationFrame(function(){
          obj.el.classList.add('show');
        });
      });

      if (obj.duration > 0) {
        obj.timer = setTimeout(function(){ dismiss(obj.el); }, obj.duration);
      }

      return {
        el: obj.el,
        dismiss: function(){ dismiss(obj.el); },
        update: function(newOpts){ updateToast(obj.el, newOpts); }
      };
    }

    function dismiss(el){
      if (!el || !el.parentNode) return;
      var idx = -1;
      for (var i = 0; i < activeToasts.length; i++){
        if (activeToasts[i].el === el){ idx = i; break; }
      }
      if (idx >= 0){
        var obj = activeToasts[idx];
        if (obj.timer) clearTimeout(obj.timer);
        activeToasts.splice(idx, 1);
      }
      el.classList.remove('show');
      el.classList.add('hide');
      setTimeout(function(){
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 320);
    }

    function updateToast(el, opts){
      if (!el || !el.parentNode || !opts) return;
      var type = opts.type || el.dataset.type || 'info';
      var cfg = TYPE_MAP[type] || TYPE_MAP.info;
      el.dataset.type = type;

      var iconEl = el.querySelector('.dt-icon');
      if (iconEl){
        if (opts.icon != null && opts.icon !== ''){
          iconEl.textContent = opts.icon;
        } else {
          iconEl.textContent = cfg.icon;
        }
      }

      var bodyEl = el.querySelector('.dt-body');
      if (bodyEl){
        var titleHtml = opts.title
          ? '<div class="dt-title">' + escapeHtml(opts.title) + '</div>' : '';
        var bodyHtml;
        if (opts.title) {
          bodyHtml = titleHtml +
            (opts.message ? '<div class="dt-sub">' + escapeHtml(opts.message) + '</div>' : '');
        } else {
          bodyHtml = '<div class="dt-title">' + escapeHtml(opts.message || '') + '</div>';
        }
        bodyEl.innerHTML = bodyHtml;
      }

      var obj = null;
      for (var i = 0; i < activeToasts.length; i++){
        if (activeToasts[i].el === el){ obj = activeToasts[i]; break; }
      }

      if (obj){
        if (obj.timer) clearTimeout(obj.timer);
        var dur = typeof opts.duration === 'number'
          ? opts.duration
          : (type === 'error' ? TOAST_ERR_MS : TOAST_DEFAULT_MS);

        var prog = el.querySelector('.dt-progress');
        if (prog && dur > 0){
          prog.style.animationDuration = dur + 'ms';
          prog.style.display = 'none';
          void prog.offsetWidth;
          prog.style.display = '';
        }

        if (dur > 0){
          obj.timer = setTimeout(function(){ dismiss(el); }, dur);
        }
      }
    }

    function success(msg, opts){ opts = opts || {}; opts.type = 'success'; opts.message = msg; return show(opts); }
    function error(msg, opts){ opts = opts || {}; opts.type = 'error'; opts.message = msg; if (typeof opts.duration !== 'number') opts.duration = TOAST_ERR_MS; return show(opts); }
    function warning(msg, opts){ opts = opts || {}; opts.type = 'warning'; opts.message = msg; return show(opts); }
    function info(msg, opts){ opts = opts || {}; opts.type = 'info'; opts.message = msg; return show(opts); }
    function loading(msg, opts){ opts = opts || {}; opts.type = 'loading'; opts.message = msg; opts.duration = TOAST_LOADING_MS; opts.dismissible = opts.dismissible !== false; return show(opts); }
    function dismissAll(){ var copy = activeToasts.slice(); copy.forEach(function(t){ dismiss(t.el); }); }

    var LEGACY_ICON_TYPE_MAP = {
      '✅':'success','🟢':'success','🎉':'success','✨':'success','🚀':'success','🏝️':'success','👋':'success','📝':'info',
      '❌':'error','🚫':'error','⛔':'error',
      '⚠️':'warning','🚨':'warning','🔔':'warning',
      '⏳':'loading','☁️':'loading',
      'ℹ️':'info','🛎️':'info','🍸':'info','🏆':'info'
    };

    function legacy(msg, icon){
      var type = LEGACY_ICON_TYPE_MAP[icon] || 'info';
      var opts = {
        type: type, message: msg, icon: icon || null,
        duration: type === 'error' ? TOAST_ERR_MS :
                  type === 'loading' ? TOAST_LOADING_MS : TOAST_DEFAULT_MS
      };
      return show(opts);
    }

    return {
      show: show, success: success, error: error, warning: warning,
      info: info, loading: loading, dismiss: dismiss, dismissAll: dismissAll,
      update: updateToast, legacy: legacy, TYPE_MAP: TYPE_MAP
    };
  })();

  window.UI = window.UI || {};
  window.UI.toast = ToastSystem;

  var _originalShowToast = window.showToast;
  window.showToast = function(msg, icon){
    try { ToastSystem.legacy(msg, icon); }
    catch(e){
      if (_originalShowToast && _originalShowToast !== window.showToast){
        try { _originalShowToast(msg, icon); } catch(err){}
      }
      console.warn('[Toast] error:', e);
    }
  };

  /* ============================================================
     A4: DELAY ALERT ON LANDING
     ============================================================ */
  function injectAlertStyles(){
    if (document.getElementById('delayAlertStyles')) return;
    var s = document.createElement('style');
    s.id = 'delayAlertStyles';
    s.textContent = [
      '#delayAlert{',
      '  position:fixed;top:calc(14px + var(--dolphin-safe-top,0px));left:50%;transform:translateX(-50%) translateY(-140%);',
      '  z-index:9997;max-width:min(92vw,560px);opacity:0;pointer-events:none;',
      '  transition:transform .55s cubic-bezier(.16,1,.3,1), opacity .35s ease;',
      '  font-family:"Nunito",sans-serif;',
      '}',
      '#delayAlert.show{ transform:translateX(-50%) translateY(0); opacity:1; pointer-events:auto; }',
      '#delayAlert .da-inner{',
      '  display:flex;align-items:center;gap:14px;padding:12px 18px;',
      '  background:linear-gradient(135deg,#7F1D1D 0%,#B91C1C 100%);',
      '  border:2px solid #FBD77A;border-radius:16px;',
      '  box-shadow:0 12px 40px rgba(185,28,28,.65),0 0 60px rgba(244,184,66,.35);',
      '  animation:daPulse 1.6s ease-in-out infinite;',
      '}',
      '@keyframes daPulse{',
      '  0%,100%{ box-shadow:0 12px 40px rgba(185,28,28,.65),0 0 60px rgba(244,184,66,.35); }',
      '  50%    { box-shadow:0 12px 50px rgba(185,28,28,.95),0 0 90px rgba(244,184,66,.65); }',
      '}',
      '#delayAlert .da-icon{ font-size:26px;flex-shrink:0;animation:daShake .8s ease-in-out infinite;filter:drop-shadow(0 0 12px rgba(251,215,122,.9)); }',
      '@keyframes daShake{ 0%,100%{ transform:rotate(-8deg) } 50%{ transform:rotate(8deg) } }',
      '#delayAlert .da-body{ flex:1;min-width:0; }',
      '#delayAlert .da-title{ color:#FFE58F;font-size:13.5px;font-weight:900;letter-spacing:.05em;text-transform:uppercase;text-shadow:0 0 8px rgba(0,0,0,.9);line-height:1.2; }',
      '#delayAlert .da-sub{ color:#fff;font-size:11.5px;font-weight:700;margin-top:3px;opacity:.95;white-space:nowrap;overflow:hidden;text-overflow:ellipsis; }',
      '#delayAlert .da-sub .area-hl{ display:inline-block;background:rgba(255,229,143,.2);color:#FFE58F;padding:1px 7px;border-radius:6px;font-weight:900;margin:0 2px; }',
      '#delayAlert .da-btn{ background:linear-gradient(135deg,#FBD77A,#F4B842);color:#7F1D1D;font-weight:900;font-size:11.5px;padding:9px 14px;border:none;border-radius:11px;cursor:pointer;white-space:nowrap;text-transform:uppercase;letter-spacing:.06em;box-shadow:0 4px 14px rgba(0,0,0,.3);transition:transform .15s;font-family:inherit; }',
      '#delayAlert .da-btn:active{ transform:scale(.95); }',
      '@media(max-width:520px){',
      '  #delayAlert .da-inner{ padding:10px 14px; gap:10px; }',
      '  #delayAlert .da-icon{ font-size:22px; }',
      '  #delayAlert .da-title{ font-size:12px; }',
      '  #delayAlert .da-sub{ font-size:10.5px; }',
      '  #delayAlert .da-btn{ padding:8px 11px; font-size:10.5px; }',
      '}',
      '@media(prefers-reduced-motion:reduce){',
      '  #delayAlert .da-inner{ animation:none; }',
      '  #delayAlert .da-icon{ animation:none; }',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }

  function ensureAlertEl(){
    var el = document.getElementById('delayAlert');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'delayAlert';
    el.innerHTML =
      '<div class="da-inner">' +
      '  <span class="da-icon">⚠️</span>' +
      '  <div class="da-body">' +
      '    <div class="da-title" id="daTitle">CÓ ĐƠN QUÁ 5 PHÚT</div>' +
      '    <div class="da-sub" id="daSub"></div>' +
      '  </div>' +
      '  <button class="da-btn" id="daBtn" type="button">Xem ngay</button>' +
      '</div>';
    document.body.appendChild(el);

    el.querySelector('#daBtn').addEventListener('click', function(e){
      e.stopPropagation();
      var areaKey = el.dataset.targetArea;
      if (areaKey && window.openApp) window.openApp(areaKey);
      el.classList.remove('show');
    });
    el.addEventListener('click', function(e){
      if (e.target.id === 'daBtn') return;
      var areaKey = el.dataset.targetArea;
      if (areaKey && window.openApp) window.openApp(areaKey);
    });
    return el;
  }

  function updateDelayAlert(){
    var total = 0, breakdown = [], topArea = null, topCount = 0;
    var now=Date.now(), pending=window.dolphinPendingOrderTimes || {};
    AREAS.forEach(function(a){
      var c = (pending[a.key] || []).filter(function(time){return time > 0 && now - time > DELAY_MS;}).length;
      total += c;
      if (c > 0){
        breakdown.push({ label:a.label, icon:a.icon, count:c, app:a.app });
        if (c > topCount){ topCount = c; topArea = a.app; }
      }
    });
    var el = ensureAlertEl();
    if (!el) return;
    if (total === 0){ el.classList.remove('show'); return; }
    document.getElementById('daTitle').textContent = '⚠️ CÓ ' + total + ' ĐƠN QUÁ 5 PHÚT!';
    document.getElementById('daSub').innerHTML = breakdown.map(function(b){
      return '<span class="area-hl">' + b.icon + ' ' + b.label + ' · ' + b.count + '</span>';
    }).join('');
    el.dataset.targetArea = topArea || AREAS[0].app;
    el.classList.add('show');
  }

  /* Manager Landing overview widget was removed by design. */

  /* ============================================================
     C2: EMPTY STATES
     ============================================================ */
  var EMPTY_EMOJI = {
    lounge:     ['🍸', '🥂', '✨'],
    bungalow:   ['🌴', '🥥', '🏝️'],
    restaurant: ['🍽️', '🥂', '✨'],
    ranking:    ['🏆', '👑', '⭐'],
    show:       ['🎭', '🌟', '✨'],
    manager:    ['📊', '📈', '✨'],
    default:    ['🌊', '✨', '💫']
  };

  function injectEmptyStates(){
    var area = detectArea();
    var icons = EMPTY_EMOJI[area] || EMPTY_EMOJI.default;
    var s = document.createElement('style');
    s.id = 'emptyStatesStyles';
    s.textContent = [
      '.empty-state{ padding:52px 20px !important;text-align:center;position:relative; }',
      '.empty-state::before{',
      '  content:"' + icons[0] + '";display:block;font-size:64px;line-height:1;margin-bottom:16px;opacity:.85;',
      '  filter:drop-shadow(0 0 24px var(--theme-glow, rgba(244,184,66,.45)));',
      '  animation:esFloat 3.2s ease-in-out infinite;transform-origin:center;',
      '}',
      '.empty-state::after{',
      '  content:"' + icons[1] + '   ' + icons[2] + '";display:block;font-size:20px;line-height:1;margin-top:14px;opacity:.5;',
      '  letter-spacing:.5em;filter:drop-shadow(0 0 12px var(--theme-glow, rgba(244,184,66,.35)));',
      '  animation:esSparkle 2.4s ease-in-out infinite;animation-delay:-1.2s;',
      '}',
      '@keyframes esFloat{ 0%,100%{ transform:translateY(0) rotate(-4deg) scale(1); } 50%{ transform:translateY(-10px) rotate(4deg) scale(1.06); } }',
      '@keyframes esSparkle{ 0%,100%{ opacity:.35; transform:scale(1); } 50%{ opacity:.85; transform:scale(1.15); } }',
      'table .empty-state::before, table .empty-state::after{ display:none; }',
      '.empty-state h4{ font-size:15px !important;font-weight:900 !important;color:var(--theme-accent, #FBD77A) !important;letter-spacing:.04em;margin-bottom:6px !important;text-shadow:0 0 12px var(--theme-glow, rgba(244,184,66,.4)); }',
      '.empty-state p{ font-size:12px !important;font-weight:700 !important;color:var(--theme-accent2, #bfe9dc) !important;opacity:.85 !important;line-height:1.55 !important;max-width:340px;margin:0 auto; }',
      '@media(prefers-reduced-motion:reduce){ .empty-state::before, .empty-state::after{ animation:none !important; } }',
      '@media(max-width:520px){',
      '  .empty-state::before{ font-size:52px; margin-bottom:12px; }',
      '  .empty-state::after{ font-size:16px; }',
      '  .empty-state h4{ font-size:14px !important; }',
      '  .empty-state p{ font-size:11.5px !important; }',
      '}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ============================================================
     ✅ ẨN WIDGET THÔNG BÁO TRÊN MANAGER.APK
     ============================================================ */
  function hideManagerWidgets(){
    if (!isManager()) return;

    // ─── CSS-based hide (phòng widget render sau) ───
    if (!document.getElementById('mgrHideWidgetsStyle')) {
      var s = document.createElement('style');
      s.id = 'mgrHideWidgetsStyle';
      s.textContent = [
        /* Notification toggle */
        '#notif-toggle, #notifToggle, .notif-toggle,',
        '#notification-toggle, #notificationToggle,',
        '.notification-toggle, [data-dolphin="notification"],',
        '[class*="notif-toggle"], [id*="notif-toggle"] {',
        '  display: none !important;',
        '  visibility: hidden !important;',
        '  pointer-events: none !important;',
        '  opacity: 0 !important;',
        '}',
        'button[onclick*="notif"], button[onclick*="Notif"] {',
        '  display: none !important;',
        '}'
      ].join(' ');
      document.head.appendChild(s);
    }

    // ─── DOM-based hide với retry (widget render muộn) ───
    var selectors = [
      '#notif-toggle', '#notifToggle', '#notification-toggle',
      '.notif-toggle', '.notification-toggle',
    ];

    function hideAll(){
      selectors.forEach(function(sel){
        try {
          document.querySelectorAll(sel).forEach(function(el){
            el.style.setProperty('display', 'none', 'important');
            el.style.setProperty('visibility', 'hidden', 'important');
            el.setAttribute('aria-hidden', 'true');
          });
        } catch(e){}
      });

      // Fallback: ẩn button có text "Thiết bị không hỗ trợ" hoặc icon 🔕 🔊 🎵
      try {
        document.querySelectorAll('button, div[role="button"]').forEach(function(el){
          var txt = (el.textContent || '').trim();
          var hasEmoji = /[🔕🔔🔊🎵🎶🎧]/.test(txt);
          if (hasEmoji && txt.length < 10) {
            el.style.setProperty('display', 'none', 'important');
          }
        });
      } catch(e){}
    }

    hideAll();
    setTimeout(hideAll, 500);
    setTimeout(hideAll, 1500);
    setTimeout(hideAll, 3000);
    setTimeout(hideAll, 6000);

    // MutationObserver — bắt widget thêm vào DOM sau này
    try {
      var obs = new MutationObserver(function(mutations){
        var needs = false;
        mutations.forEach(function(m){
          if (m.addedNodes && m.addedNodes.length) needs = true;
        });
        if (needs) hideAll();
      });
      obs.observe(document.body, { childList: true, subtree: true });
      setTimeout(function(){ obs.disconnect(); }, 15000);
    } catch(e){}
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init(){
    if(location.pathname.endsWith('/dolphin-lounge.html'))initLoungeMenuPhotos();
    if (hasLanding() && !isIframe()){
      // ✅ Ẩn widget thông báo trên Manager.apk
      if (isManager()) hideManagerWidgets();

      injectAlertStyles();
      ensureAlertEl();
      // Clean up any stale widget inserted by an older cached Manager script.
      document.getElementById('mgrDash')?.remove();
      window.addEventListener('dolphin-pending-orders', updateDelayAlert);
      updateDelayAlert();
      setInterval(updateDelayAlert, ALERT_POLL_MS);
    } else {
      injectEmptyStates();
    }
  }

  if (document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  console.log('%c🎨 DOLPHIN UI v6.1 LOADED',
    'background:linear-gradient(90deg,#FBD77A,#F4B842);color:#0a2b28;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:900');
})();
