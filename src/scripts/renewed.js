const $ = selector=>document.querySelector(selector);
const all = selector=>Array.from(document.querySelectorAll(selector));
const find = $('#find');
const cards = all('#results article');
const filters = all('[data-filter]');
const viewer = $('#viewer');
const notice = $('#notice');
let category = 'All';
let timer;
const normalize = str => str.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const index = cards.map(card => normalize([card.dataset.category,card.dataset.terms,card.querySelector('h3').textContent,card.querySelector('p').textContent,card.querySelector('a').getAttribute('href')].join(' ')));
function render() {
  const words = normalize(find.value).split(' ').filter(Boolean);
  let n = 0;
  cards.forEach((card,i)=>{
    const show = (category==='All'||card.dataset.category===category) && words.every(word=>index[i].includes(word));
    card.hidden=!show;
    if (show) n++;
  });
  filters.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.filter===category)));
  $('#status').textContent=n+' '+(n===1?'result':'results');
  $('#none').hidden=!!n;
}
function readURL(){
  const p=new URLSearchParams(location.search);
  category=filters.find(b=>b.dataset.filter.toLowerCase()===p.get('view'))?.dataset.filter||'All';
  find.value=p.get('q')||'';
  render();
}
function update(push){
  const url=new URL(location.href);
  if(category==='All') url.searchParams.delete('view');
  else url.searchParams.set('view',category.toLowerCase());
  if(find.value.trim()) url.searchParams.set('q',find.value.trim());
  else url.searchParams.delete('q');
  url.hash='explore';
  if(url.href!==location.href) history[push?'pushState':'replaceState'](null,'',url);
  render();
}
function change(value,scroll=false){
  category=value;
  find.value='';
  update(true);
  if(scroll) $('#explore').scrollIntoView();
}
filters.forEach(button=>button.onclick=()=>change(button.dataset.filter));
$('.reset').onclick=()=>{change('All',true);find.focus({preventScroll:true})};
const nativeLink=e=>e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button>0;
all('[data-go]').forEach(link=>link.onclick=e=>{
  if(nativeLink(e))return;
  e.preventDefault(); change(link.dataset.go,true);
});
function search(){
  if(category!=='All') {category='All';update(true)}
  $('#explore').scrollIntoView();
  find.focus({preventScroll:true});find.select();
}
$('.search-link').onclick=e=>{if(!nativeLink(e)){e.preventDefault();search()}};
find.oninput=()=>update(false);
find.onkeydown=e=>{
  if(e.key==='Enter'){
    e.preventDefault();cards.find(c=>!c.hidden)?.querySelector('.visit').click();
  }else if(e.key==='Escape'){find.value='';update(false);find.blur()}
};
window.addEventListener('popstate',readURL);
readURL();
function layout(value){
  $('#results').classList.toggle('list',value==='list');
  all('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layout===value)));
}
try{layout(localStorage.getItem('icy-view')==='list'?'list':'grid')}catch{}
all('[data-layout]').forEach(button=>button.onclick=()=>{
  layout(button.dataset.layout);
  try{localStorage.setItem('icy-view',button.dataset.layout)}catch{}
});
function toast(message){
  notice.textContent=message;
  clearTimeout(timer);timer=setTimeout(()=>notice.textContent='',2000);
}
all('.copy').forEach(button=>button.onclick=async()=>{
  const url=button.parentElement.querySelector('.visit').href;
  try{await navigator.clipboard.writeText(url);toast('Link copied')}
  catch{window.prompt('Copy this link',url)}
});
let sky=0;
const skies=all('.sky');
all('[data-sky]').forEach(button=>button.onclick=()=>{
  sky=(sky+Number(button.dataset.sky)+skies.length)%skies.length;
  const next=skies[sky];
  const large=new Image();
  large.onload=()=>{next.src=large.src};
  large.src=next.dataset.original;
  skies.forEach(el=>el.classList.toggle('show',el===next));
  $('.caption').textContent=next.dataset.title;
  $('.caption').href='/horizon.html#/at/'+next.dataset.slug;
});
let group=[],at=0;
const full=$('#full');
function displayPhoto(step){
  at=(at+step+group.length)%group.length;
  const card=group[at];
  full.alt=card.querySelector('h3').firstChild.textContent;
  full.src=card.dataset.src;
  $('#photoTitle').textContent=full.alt+' ↗';
  $('#photoTitle').href=card.querySelector('.visit').href;
  all('[data-photo]').forEach(btn=>btn.disabled=group.length<2);
}
all('article[data-src]').forEach(card=>card.querySelector('.visit').onclick=e=>{
  if(nativeLink(e)||!viewer.showModal)return;
  e.preventDefault();
  group=cards.filter(c=>!c.hidden && c.dataset.src);
  at=group.indexOf(card);
  displayPhoto(0);
  viewer.showModal();
});
all('[data-photo]').forEach(btn=>btn.onclick=()=>displayPhoto(Number(btn.dataset.photo)));
$('.close').onclick=()=>viewer.close();
viewer.onclick=e=>{if(e.target===viewer)viewer.close()};
viewer.onclose=()=>full.removeAttribute('src');
let start;
full.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0].clientX:null},{passive:true});
full.addEventListener('touchend',e=>{
  if(start==null || e.touches.length)return;
  const delta=e.changedTouches[0].clientX-start;
  if(Math.abs(delta)>60)displayPhoto(delta<0?1:-1);
  start=null;
},{passive:true});
document.addEventListener('keydown',e=>{
  if(viewer.open){
    if(e.key==='ArrowLeft')displayPhoto(-1);
    if(e.key==='ArrowRight')displayPhoto(1);
  }else if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey && e.target!==find){
    e.preventDefault();search();
  }
});
