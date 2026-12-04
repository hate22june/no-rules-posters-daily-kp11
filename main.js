const posterIds=Array.from({length:190},(_,i)=>i+1).filter(n=>![12,13,14,15,17].includes(n));
const total=posterIds.length;
const rain=document.querySelector('#logo-rain');
const header=document.querySelector('#site-header');
new ResizeObserver(()=>document.documentElement.style.setProperty('--header-bottom',`${header.offsetHeight}px`)).observe(header);
function unit(n,salt){const v=Math.sin(n*127.1+salt*311.7)*43758.5453;return v-Math.floor(v)}
for(let i=0;i<45;i++){
  const item=document.createElement('span');item.className='rain-item';
  item.style.setProperty('--x',`${(unit(i,1)*106-3).toFixed(2)}%`);
  item.style.setProperty('--duration',`${((19+unit(i,2)*16)/1.5).toFixed(2)}s`);
  item.style.setProperty('--delay',`${(-unit(i,3)*27).toFixed(2)}s`);
  item.style.setProperty('--drift',`${((unit(i,4)-.5)*110).toFixed(1)}px`);
  item.style.setProperty('--start-rotate',`${((unit(i,5)-.5)*35).toFixed(1)}deg`);
  item.style.setProperty('--end-rotate',`${((unit(i,6)-.5)*55).toFixed(1)}deg`);
  const img=document.createElement('img');img.src=i%2?'assets/kkm.svg':'assets/kp11.svg';img.alt='';item.append(img);rain.append(item);
}
const grid=document.querySelector('#posters');
const dialog=document.querySelector('#viewer');
const large=document.querySelector('#large-poster');
const counter=document.querySelector('#viewer-counter');
const viewerLike=document.querySelector('#viewer-like');
const likeStatus=document.querySelector('#like-status');
const likeButtons=new Map();
const counts=new Map();
const likedIds=new Set();
const pendingLikes=new Set();
let likesReady=false,likesClient=null,likeUser=null,signInPromise=null;
let active=0,trigger=null;
const path=n=>`posters/${String(posterIds[n-1]).padStart(3,'0')}.webp`;
function renderLike(posterId){
  const liked=likedIds.has(posterId);
  const count=likesReady?String(counts.get(posterId)||0):'…';
  const targets=[...(likeButtons.get(posterId)||[])];
  if(active&&posterIds[active-1]===posterId)targets.push(viewerLike);
  for(const button of targets){
    button.disabled=!likesReady||pendingLikes.has(posterId);
    button.setAttribute('aria-pressed',String(liked));
    button.querySelector('.like-icon').textContent=liked?'♥':'♡';
    button.querySelector('.like-count').textContent=count;
  }
}
function registerLike(button,posterId,number){
  button.type='button';button.classList.add('like-button');
  button.setAttribute('aria-label',`Нравится постер ${number}`);
  button.setAttribute('aria-pressed','false');button.disabled=true;
  button.innerHTML='<span class="like-icon" aria-hidden="true">♡</span><span class="like-count">…</span>';
  if(!likeButtons.has(posterId))likeButtons.set(posterId,[]);
  likeButtons.get(posterId).push(button);
  button.addEventListener('click',()=>toggleLike(posterId));
}
function show(n){active=(n-1+total)%total+1;large.src=path(active);large.alt=`Постер ${active} из ${total}`;counter.textContent=`${String(active).padStart(3,'0')} / ${total}`;viewerLike.setAttribute('aria-label',`Нравится постер ${active}`);renderLike(posterIds[active-1])}
for(let n=1;n<=total;n++){
  const posterId=posterIds[n-1];
  const card=document.createElement('article');card.className='poster-card';
  const button=document.createElement('button');button.type='button';button.className='poster';button.setAttribute('aria-label',`Открыть постер ${n}`);
  const img=document.createElement('img');img.src=`posters/${String(posterId).padStart(3,'0')}-thumb.webp`;img.alt=`Постер ${n}`;img.loading='lazy';img.decoding='async';
  const label=document.createElement('span');label.textContent=String(n).padStart(3,'0');button.append(img,label);
  const like=document.createElement('button');registerLike(like,posterId,n);
  button.addEventListener('click',()=>{trigger=button;show(n);dialog.showModal()});card.append(button,like);grid.append(card)
}
viewerLike.addEventListener('click',()=>toggleLike(posterIds[active-1]));
async function loadMyLikes(){
  if(!likeUser)return;
  const {data,error}=await likesClient.from('poster_likes').select('poster_id').eq('user_id',likeUser.id);
  if(error)throw error;
  likedIds.clear();for(const row of data)likedIds.add(row.poster_id);
  for(const id of posterIds)renderLike(id);
}
async function refreshCounts(){
  const {data,error}=await likesClient.rpc('poster_like_counts');
  if(error)throw error;
  counts.clear();for(const row of data)counts.set(row.poster_id,Number(row.like_count));
  for(const id of posterIds)renderLike(id);
}
async function ensureLikeUser(){
  if(likeUser)return likeUser;
  if(!signInPromise)signInPromise=(async()=>{
    const {data,error}=await likesClient.auth.signInAnonymously();
    if(error)throw error;
    likeUser=data.user;
    await loadMyLikes();
    return likeUser;
  })().finally(()=>{signInPromise=null});
  return signInPromise;
}
async function toggleLike(posterId){
  if(!likesReady||pendingLikes.has(posterId))return;
  pendingLikes.add(posterId);renderLike(posterId);
  const wasLiked=likedIds.has(posterId);
  try{
    await ensureLikeUser();
    if(wasLiked){
      const {error}=await likesClient.from('poster_likes').delete().eq('poster_id',posterId).eq('user_id',likeUser.id);
      if(error)throw error;
      likedIds.delete(posterId);
    }else{
      const {error}=await likesClient.from('poster_likes').insert({poster_id:posterId,user_id:likeUser.id});
      if(error)throw error;
      likedIds.add(posterId);
    }
    counts.set(posterId,Math.max(0,(counts.get(posterId)||0)+(wasLiked?-1:1)));
    likeStatus.textContent=wasLiked?'Лайк снят':'Лайк поставлен';
    refreshCounts().catch(console.error);
  }catch(error){
    likeStatus.textContent='Не удалось сохранить лайк. Попробуйте ещё раз.';
    console.error('Like failed',error);
    try{await refreshCounts()}catch{}
  }finally{pendingLikes.delete(posterId);renderLike(posterId)}
}
async function initializeLikes(){
  const config=window.LIKES_CONFIG;
  if(!window.supabase||!config?.url||!config?.publishableKey){
    likeStatus.textContent='Лайки временно недоступны';return;
  }
  try{
    likesClient=window.supabase.createClient(config.url,config.publishableKey);
    const {data,error}=await likesClient.auth.getSession();
    if(error)throw error;
    likeUser=data.session?.user||null;
    await refreshCounts();
    if(likeUser)await loadMyLikes();
    likesReady=true;for(const id of posterIds)renderLike(id);
    setInterval(()=>{refreshCounts().catch(console.error);if(likeUser)loadMyLikes().catch(console.error)},20000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshCounts().catch(console.error);if(likeUser)loadMyLikes().catch(console.error)}});
  }catch(error){likeStatus.textContent='Не удалось загрузить лайки';console.error('Likes unavailable',error)}
}
initializeLikes();
document.querySelector('#close').addEventListener('click',()=>dialog.close());
document.querySelector('#previous').addEventListener('click',()=>show(active-1));
document.querySelector('#next').addEventListener('click',()=>show(active+1));
dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(active-1);if(e.key==='ArrowRight')show(active+1)});
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>{large.removeAttribute('src');trigger?.focus()});
