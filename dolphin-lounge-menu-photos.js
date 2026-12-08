/* Product photo atlases and temperature previews for both Lounge menus. */
(function(){
  'use strict';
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
})();
