// Original ice-eye seal and mathematical prints for the Renewed home page.
function paint(canvas) {
  const box = canvas.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) return;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.width = Math.round(box.width * scale);
  const h = canvas.height = Math.round(box.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const kind = canvas.dataset.print;
  const tau = Math.PI * 2;
  const line = (points, ink, weight = 1) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = ink;
    ctx.lineWidth = weight;
    ctx.stroke();
  };
  const ring = (x,y,r,ink,weight=1) => {
    ctx.beginPath(); ctx.arc(x,y,r,0,tau);
    ctx.strokeStyle=ink; ctx.lineWidth=weight; ctx.stroke();
  };
  const disk = (x,y,r,ink) => {
    ctx.beginPath(); ctx.arc(x,y,r,0,tau);
    ctx.fillStyle=ink; ctx.fill();
  };
  const light = (x,y,r,rgb,alpha) => {
    const grad=ctx.createRadialGradient(x,y,0,x,y,r);
    grad.addColorStop(0,'rgba('+rgb+','+alpha+')');
    grad.addColorStop(1,'rgba('+rgb+',0)');
    disk(x,y,r,grad);
  };
  let seed=2783;
  function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
  function star(x,y,r) {
    light(x,y,4*r,'179,234,255',0.38);
    ctx.beginPath();
    ctx.moveTo(x-r,y);
    ctx.quadraticCurveTo(x,y,x,y-r*1.4);
    ctx.quadraticCurveTo(x,y,x+r,y);
    ctx.quadraticCurveTo(x,y,x,y+r*1.4);
    ctx.quadraticCurveTo(x,y,x-r,y);
    ctx.fillStyle='#fff';ctx.fill();
  }
  ctx.translate(w/2,h/2);
  if (kind==='seal'||kind==='mark') {
    ctx.scale(w/400,h/400);
    const mini=kind==='mark';
    if(!mini){
      light(0,0,182,'11,48,95',.68);
      for(let i=0;i<100;i++) {
        let a=rnd()*tau, r=76+rnd()*116;
        disk(r*Math.cos(a),r*Math.sin(a),rnd()*1.25,'#dcf6ffbb');
      }
      ring(0,0,168,'#d4f3ff77',.7);
      ring(0,0,132,'#d4f3ff88',.7);
      for(let i=0;i<120;i++){
        ctx.rotate(tau/120);
        line([[0,163],[0,i%5?160:154]],'#e0faff9c',i%5?.7:1.2);
      }
      for(let i=0;i<6;i++) {
        ctx.rotate(tau/6);star(0,168,i%3===0?11:7);
        ring(0,132,3,'#d1faff');disk(0,132,1.5,'#e1ffff');
      }
      ctx.shadowColor='#80c7ff';ctx.shadowBlur=w/38;
    } else ctx.scale(1.42,1.42);
    const white='#eeffff',ice='#b9eaff';
    ctx.lineJoin='round';ctx.lineCap='round';
    for(let j=0;j<6;j++){
      ctx.save();ctx.rotate(j*tau/6);
      line([[0,j%3===0?43:65],[0,120]],white,mini?14:2.3);
      for(const side of [-1,1]){
        ctx.save();ctx.scale(side,1);
        line([[0,80],[23,102]],white,mini?12:2.4);
        if(!mini){
          line([[0,61],[26,86],[39,87]],ice,1.6);
          line([[0,96],[12,108]],ice,1.6);
          line([[0,102],[4,112],[0,121]],white,1.4);
          line([[13,73],[14,85]],white,1.6);
          line([[0,52],[8,66],[0,80]],ice,1.35);
        }
        ctx.restore();
      }
      ctx.restore();
    }
    for (let j=0;j<2;j++){
      ctx.scale(1,-1);ctx.beginPath();ctx.moveTo(-110,0);
      ctx.bezierCurveTo(-71,-4,-54,-44,0,-44);
      ctx.bezierCurveTo(54,-44,71,-4,110,0);
      ctx.lineWidth=mini?14:3.2;ctx.strokeStyle=white;ctx.stroke();
      if(!mini){
        ctx.beginPath();ctx.moveTo(-104,0);
        ctx.bezierCurveTo(-49,-7,-28,-78,0,-45);
        ctx.bezierCurveTo(28,-78,49,-7,104,0);
        ctx.strokeStyle=ice;ctx.lineWidth=.9;ctx.stroke();
        line([[96,0],[140,0]],white,1.5);star(117,0,7);
      }
    }
    ring(0,0,32,white,mini?13:2.1);
    if(!mini){
      for(let i=0;i<64;i++){
        ctx.rotate(tau/64);line([[0,16+rnd()*6],[0,29]],ice,.85);
      }
      ring(0,0,16,white,1.3);
    }
    disk(0,0,mini?13:14,'#113055');star(-9,-10,mini?13:9);
    return;
  }
  ctx.scale(w/520,w/520);
  const sky = kind==='math'?'103,153,255':kind==='music'?'195,108,255':'83,235,218';
  light(0,0,255,sky,.28);
  for(let i=0;i<400;i++) disk(rnd()*520-260,rnd()*350-175,rnd()*.93,'#edffff77');
  if(kind==='music'){
    for(let i=0;i<52;i++){
      const y=i/51, points=[];
      for(let x=-265;x<=265;x+=2){
        const envelope=Math.exp(-x*x/32500);
        points.push([x,45*(y-.5)+envelope*(49*Math.sin(x/56+y*4.3)+32*Math.sin(x/28-y*2.7)+16*Math.sin(x/15+y*6))]);
      }
      line(points,'hsla('+(194+y*131)+',100%,81%,.74)',.85);
    }
  }else{
    const math=kind==='math';
    ctx.rotate(-.32);
    for(let j=0;j<(math?50:28);j++){
      let a=j*tau/(math?50:28);
      ctx.save();ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(math?57:38,0,math?65:71,math?29:96,math?.42:a/2,0,tau);
      ctx.strokeStyle='hsla('+(math?195+32*Math.cos(a):158+44*Math.cos(a))+',97%,77%,.62)';
      ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }
    ring(0,0,129,'#cbf8ff66',.75);
    ring(0,0,139,'#cbf8ff44',.7);
    for(let j=0;j<12;j++){ctx.rotate(tau/12);disk(0,129,j%3?1.5:3.5,'#fff')}
    light(0,0,70,sky,.55);star(0,0,10);
  }
}
const drawings=document.querySelectorAll('canvas[data-print]');
if ('ResizeObserver' in window) {
  const observer=new ResizeObserver(items=>items.forEach(item=>paint(item.target)));
  drawings.forEach(canvas=>observer.observe(canvas));
}
drawings.forEach(paint);
