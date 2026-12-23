// Three silent, deterministic loops. Progress is normalized so seeking is exact.
export function drawClip(ctx, n, progress) {
  const c = ctx, p = progress % 1, {sin, cos, PI} = Math, tau = PI * 2
  const ink = '#161418', paper = '#fff5db', red = '#fa481d', blue = '#143fee'
  function ease(t) {
    t = Math.max(0, Math.min(1, t))
    return t * t * (3 - 2 * t)
  }
  const step = (a,b) => ease((p-a)/(b-a))
  function rect(x,y,w,h,fill) {
    c.fillStyle = fill
    c.fillRect(x,y,w,h)
  }
  function disk(x,y,r,fill) {
    c.beginPath(); c.arc(x,y,r,0,tau)
    c.fillStyle = fill; c.fill()
  }
  function line(x1,y1,x2,y2,stroke,w=1) {
    c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2)
    c.strokeStyle = stroke; c.lineWidth = w; c.stroke()
  }
  function text(s,x,y,size,color=ink,family='bold Arial',width) {
    c.save()
    c.font = family.replace(' ', ' '+size+'px ') + ', sans-serif'
    c.fillStyle = color; c.translate(x,y)
    if (width) c.scale(width/c.measureText(s).width,1)
    c.fillText(s,0,0)
    c.restore()
  }
  function shade(x,y,blur,rgba) {
    c.shadowColor=rgba; c.shadowOffsetX=x; c.shadowOffsetY=y; c.shadowBlur=blur
  }
  function gradient(x1,y1,x2,y2,stops) {
    const grad=c.createLinearGradient(x1,y1,x2,y2)
    stops.forEach(([at,col])=>grad.addColorStop(at,col))
    return grad
  }
  function crop(x,y,w,h) {
    c.beginPath(); c.rect(x,y,w,h); c.clip()
  }
  function cross(x,y) {
    line(x-7,y,x+7,y,ink); line(x,y-7,x,y+7,ink)
  }
  // A small fixed grain tile avoids random flicker on playback and seek.
  function grain() {
    if (!drawClip.tile && typeof document !== 'undefined') {
      const tile=document.createElement('canvas')
      tile.width=tile.height=192
      const g=tile.getContext('2d'), pixels=g.createImageData(192,192)
      let state=7821
      for (let i=0;i<pixels.data.length;i+=4) {
        state=(Math.imul(state,1664525)+1013904223)>>>0
        pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=state&128?255:0
        pixels.data[i+3]=state>>>28
      }
      g.putImageData(pixels,0,0); drawClip.tile=tile
    }
    if (drawClip.tile) rect(0,0,540,960,c.createPattern(drawClip.tile,'repeat'))
  }
  function waves(color) {
    c.fillStyle=color
    for (let i=0;i<12;i++) {
      const y=275+i*28
      c.beginPath()
      c.moveTo(20,y)
      c.bezierCurveTo(170,y+100,176+i*13,132+i*29,301+i*13,205+i*29)
      c.bezierCurveTo(412+i*11,268+i*29,416,330+i*21,520,192+i*21)
      c.lineTo(520,215+i*21)
      c.bezierCurveTo(416,356+i*21,412+i*11,284+i*29,301+i*13,220+i*29)
      c.bezierCurveTo(176+i*13,147+i*29,170,y+121,20,y+21)
      c.closePath(); c.fill()
    }
  }
  function printSheet(a,b) {
    c.save(); shade(6,14,24,'#40250f54'); rect(30,65,480,782,paper); c.restore()
    rect(30,65,480,782,gradient(30,90,500,700,[[0,'#fff9e8'],[.52,'#f8edd3'],[1,'#eee0c2']]))
    for(const x of [49,491]) for(const y of [125,666]) cross(x,y)
    text('SÉRIGRAPHIE',64,130,13,ink,'bold Consolas',99)
    text('ATELIER     01 / 30',343,130,13,ink,'bold Consolas',131)
    text('Forme',50,274,167,ink,'bold Arial',435)
    c.save(); crop(60,300,420,336); c.translate(0,109)
    c.save(); crop(60,191,420,a*336)
    c.globalCompositeOperation='multiply'; waves('#133fff')
    c.restore()
    c.save(); crop(60,527-b*336,420,b*336)
    c.globalCompositeOperation='multiply'; disk(354,343,129,'#ff4014')
    c.restore(); c.restore()
    line(60,651,480,651,ink,2)
    rect(65,663,15,15,blue); rect(88,663,15,15,red)
    text('Deux passages',115,678,19,ink,'bold Arial')
    text('50 × 70 cm',378,678,16,ink,'normal Consolas',96)
  }
  function blade(y,color,dir) {
    c.save(); c.translate(270,y); c.scale(1,dir)
    c.save(); shade(2,6,9,'#17111c55'); rect(-225,-46,450,47,'#38241b'); c.restore()
    rect(-222,-22,444,22,'#1c1b2b')
    rect(-226,-54,452,38,gradient(0,-54,0,-16,[[0,'#d58f56'],[.1,'#ffdfaa'],[.7,'#dea063'],[1,'#92613b']]))
    for(let i=0;i<7;i++)line(-224,-19-i*4,223,-18-i*4,'#65361825')
    for(const x of [-203,-120,0,120,203]) {
      disk(x,-34,5,'#533d36');disk(x,-35,4,'#dedede')
      line(x-2,-36,x+2,-34,'#40352a',1.5)
    }
    for(let i=0;i<53;i++)disk(-206+i*8,1,6+sin(i*1.6)*2,color)
    line(-197,-1,191,-1,'#ffffff50',2); c.restore()
  }
  function print() {
    rect(0,0,540,960,'#bbb49f')
    for(let i=0;i<45;i++)line(i*20-240,0,i*20,960,'#27221715',2)
    c.save(); c.translate(270,441); c.rotate(-.05+.014*sin(p*tau)); c.translate(-270,-441)
    const first=step(.16,.47),second=step(.51,.8),exit=step(.045,.215)
    printSheet(first,second)
    if(exit<1) {
      c.save(); c.translate(-595*exit,-225*exit); c.rotate(-.12*exit); printSheet(1,1); c.restore()
    }
    if(p>.16 && p<.48) {
      c.save(); c.globalAlpha=step(.16,.202)*(1-step(.445,.48))
      blade(300+336*first,blue,1); c.restore()
    }
    if(p>.51 && p<.81) {
      c.save(); c.globalAlpha=step(.51,.55)*(1-step(.77,.81))
      blade(636-336*second,red,-1); c.restore()
    }
    c.restore()
  }
  function record(angle) {
    c.save(); shade(9,18,24,'#250a0a9c');disk(0,0,221,'#15141c');c.restore()
    disk(0,0,218,'#393335');disk(0,0,216,'#101019')
    for(let i=0;i<82;i++){
      const r=89+i*1.5
      c.beginPath(); c.arc(0,0,r,0,tau)
      c.strokeStyle=i%16===0?'#070811':'rgba(190,193,215,'+(.105+.055*sin(i*2.7))+')'
      c.lineWidth=i%16===0?2.3:.88; c.stroke()
    }
    c.save(); c.rotate(.1*sin(angle))
    for(const offset of [0,PI]){
      for(let j=0;j<21;j++){
        const a=offset-.92+j*.025
        c.beginPath(); c.arc(0,0,214,a,a+.027);c.arc(0,0,85,a+.027,a,true)
        c.closePath();c.fillStyle='rgba(225,228,255,'+(.29*sin(j/20*PI)**4)+')';c.fill()
      }
    }
    c.restore()
    c.save();c.rotate(angle)
    disk(0,0,85,'#080710');disk(0,0,81,'#ffe79d')
    disk(0,0,75,red)
    text('B',-35,40,114,ink,'bold Arial',68)
    text('33 ⅓',-17,-49,12,ink,'bold Arial',34)
    disk(0,0,6,'#281309');disk(0,0,3.8,'#ad2c11')
    c.restore()
  }
  function sleeve() {
    c.save();shade(9,11,16,'#3a100764');rect(-220,-220,440,440,paper);c.restore()
    rect(-220,-220,440,440,'#f3edc7')
    rect(-216,-220,3,440,'#d2c288')
    c.save();crop(-200,-198,400,348);rect(-200,-198,400,348,'#a4bcfc')
    for(let k=0;k<15;k++){
      c.save();c.translate(-203+k*27,-20)
      c.rotate(-.8+.14*sin(k*.65));c.scale(1,.32)
      disk(0,0,182,ink);disk(0,0,160,'#a4bcfc')
      c.restore()
    }
    c.restore()
    disk(-148,-145,33,red);text('B',-165,-128,49,ink,'bold Arial')
    text('FACE B',-200,199,50,ink,'bold Arial',171)
    text('STUDIO   /   33 TOURS',10,194,16,ink,'bold Consolas',190)
  }
  function vinyl(){
    const pull=step(.04,.31)-step(.77,1)
    rect(0,0,540,960,gradient(0,0,540,960,[[0,'#ff6a31'],[.7,'#fa3e14'],[1,'#db2810']]))
    text('SÉLECTION   /   VENDREDI',35,146,15,ink,'bold Consolas',208)
    text('33 TOURS',414,146,15,ink,'bold Consolas',92)
    text('Face B',22,287,175,paper,'bold Arial',489)
    c.save()
    c.translate(270,525+6*sin(tau*p));c.rotate(-.16+.04*sin(tau*p))
    const size=.87+.093*pull
    c.scale(size,size)
    c.save(); c.translate(121*(1-pull),0)
    record(tau*(p*4-sin(p*tau)*.49));c.restore()
    c.save();c.translate(-103-400*pull,0);sleeve();c.restore()
    c.restore()
  }
  // Orthographic projection around the spine. The two sides of the leaf
  // use the same hinge but are drawn in opposite reading directions.
  function book() {
    rect(0,0,540,960,'#172a87')
    const width=287,height=368,opened=step(.10,.33)-step(.74,.97)
    const spin=-.265+.42*opened, pitch=.39+.045*sin(tau*p)
    const zoom=1.06-.305*opened,fold=PI*opened
    text('Fabriquer',30,191,95,paper,'bold Arial',414)
    text('un livre.',42,265,90,'#d7f44a','italic Georgia',335)
    const x0=270-zoom*(1-opened)*(width*cos(spin)-height*sin(spin)*cos(pitch))*.5
    const y0=500-zoom*((1-opened)*width*sin(spin)+height*cos(spin)*cos(pitch))*.5
    c.save(); c.translate(x0,y0); c.rotate(spin); c.scale(zoom,zoom)
    const xy=(x,y,z)=>[x,y*cos(pitch)-z*sin(pitch)]
    function leaf(a,z,draw){
      c.save()
      c.transform(cos(a),-sin(a)*sin(pitch),0,cos(pitch),0,-z*sin(pitch))
      if(a>PI/2){c.translate(width,0);c.scale(-1,1)}
      draw();c.restore()
    }
    c.save(); c.transform(1,0,0,cos(pitch),0,14)
    shade(10,20,25,'#040a336e');rect(-opened*width,0,width*(1+opened),height,'#101836');c.restore()
    for(let i=11;i>=0;i--)leaf(0,-i*3,()=>rect(0,0,width,height,i%2?'#b8ab97':'#e5dbbf'))
    function printedSide(back){
      rect(0,0,width,height,paper)
      if(back){
        text('Pliage',20,52,39,ink,'bold Arial')
        text('Couture',20,92,39,ink,'bold Arial')
        for(let i=0;i<7;i++){
          c.fillStyle=i%2?ink:red
          c.beginPath();c.moveTo(19,326-i*26);c.lineTo(230,315-i*26);c.lineTo(19,303-i*26);c.fill()
        }
      }else{
        rect(27,22,237,316,'#c0d933')
        for(let k=0;k<8;k++){
          c.beginPath();c.arc(146,178,107-k*12,0,tau)
          c.strokeStyle=ink;c.lineWidth=7;c.stroke()
        }
        disk(146,178,18,red)
      }
      text(back?'12':'13',back?19:246,355,12,ink,'bold Arial')
    }
    leaf(0,1,()=>printedSide(false))
    leaf(fold,4,()=>{
      if(opened>.5){printedSide(true);return}
      rect(0,0,width,height,'#d1f645')
      rect(6,0,3,height,'#839c1e');rect(14,0,2,height,'#e1ff8a')
      text('Atelier',30,62,54,ink,'bold Arial',178)
      text('N° 03',227,55,14,ink,'bold Arial',42)
      c.save();crop(28,92,236,230)
      for(let k=0;k<16;k++)disk(147+sin(k*.5)*k*2,208+cos(k*.5)*k*2,116-k*6.8,k%2?'#d1f645':ink)
      c.restore()
      line(30,332,263,332,ink,1.5);text('ÉDITIONS DU STUDIO',30,353,13,ink,'bold Consolas',152)
    })
    for(let i=0;i<3;i++) {
      const u=step(.285+i*.043,.435+i*.043)-step(.587-i*.043,.727-i*.043)
      if (u>0&&u<1)leaf(PI*u,5,()=>printedSide(u>.5))
    }
    // Reveal the saddle stitches in order while the spread is open.
    const stitch=1-step(.18,.27)+step(.37,.70)
    const pts=Array.from({length:10},(_,i)=>xy(6*(1-opened),14+i*37,6))
    pts.forEach(([x,y],i)=>{
      disk(x,y,3,'#562600')
      if(!i)return
      const [x0,y0]=pts[i-1],r=Math.max(0,Math.min(1,stitch*9-i+1))
      if(r===0)return
      line(x0,y0,x0+(x-x0)*r,y0+(y-y0)*r,i%2?'#ff3e10':'#da3415',i%2?4:2)
    })
    if(p>.37&&p<.70) {
      const y=pts[0][1]+stitch*(pts[9][1]-pts[0][1])
      c.beginPath();c.moveTo(0,y);c.bezierCurveTo(70,y+58,89,y-102,204,y-47)
      c.strokeStyle='#ff3e10';c.lineWidth=4;c.stroke()
      line(204,y-47,264,y-19,ink,5);line(204,y-47,264,y-19,'#fff',2)
    }
    c.restore()
  }
  c.save()
  try {
    c.textAlign='left'; c.textBaseline='alphabetic'
    if(n===0) print()
    else if(n===1) vinyl()
    else book()
    grain()
  } finally { c.restore() }
}
