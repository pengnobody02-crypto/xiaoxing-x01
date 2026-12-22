// Same luminous face is used for the 3D lens and the standalone screen.
const PI=Math.PI
function star(c,x,y,r){
  c.save();c.translate(x,y);c.beginPath()
  c.moveTo(0,-r)
  for(let i=0;i<4;i++){
    c.bezierCurveTo(.138*r,-.20*r,.20*r,-.138*r,r,0)
    c.rotate(PI/2)
  }
  c.closePath();c.fill();c.restore()
}
function heart(c,r){
  c.beginPath();c.moveTo(0,r*.8)
  c.bezierCurveTo(-r*1.72,-r*.27,-r*.65,-r*1.36,0,-r*.62)
  c.bezierCurveTo(r*.65,-r*1.36,r*1.72,-r*.27,0,r*.8)
  c.closePath()
}
function paintEye(c,side,p){
  const {w,blink,t}=p
  const closed=w.happy+w.sleep
  const scale=(1-blink*.97)
  const a=68+10*w.wow-7*w.thinking+7*w.love
  const b=84+9*w.wow-22*w.angry-9*w.sad+(side===1?-24:6)*w.thinking
  const ySize=Math.max(.024,1-closed*.81)*scale
  const glow=w.love>.48?'#ff75aa':w.angry>.48?'#ff8655':'#279cff'
  const color=w.love>.48?'#ffb1d5':w.angry>.48?'#ffab69':'#88e9ff'
  c.save();c.translate(side*154,-6+8*w.sad+9*w.sleep)
  c.rotate(side*(w.sad*.28-w.angry*.37))
  const g=c.createLinearGradient(0,-87,4,94)
  g.addColorStop(0,color);g.addColorStop(.60,w.love>.48?'#ff88bb':w.angry>.48?'#ffa08c':'#60ccff')
  g.addColorStop(1,w.love>.48?'#ffe5eb':w.angry>.48?'#ffd49b':'#b9f5ff')
  c.shadowColor=glow;c.shadowBlur=32
  const line=21+2*w.wow+4*w.angry
  c.strokeStyle=g;c.fillStyle=g;c.lineWidth=line
  if(w.love>.01){
    c.save();c.scale(1,scale);c.globalAlpha=w.love;heart(c,88);c.fill();c.shadowBlur=11;c.fill()
    c.restore()
  }
  const normalOpacity=Math.max(0,1-closed-w.love)
  if(normalOpacity>.004){
    c.save();c.globalAlpha=normalOpacity
    c.beginPath()
    if(w.angry>.01||w.sad>.01){
      const d=w.angry*.88+w.sad*.43
      const r=b*ySize
      c.moveTo(-a,0);c.bezierCurveTo(-a,-r*1.32*(1-d),a,-r*1.32*(1-d),a,0)
      c.bezierCurveTo(a,r*1.31,-a,r*1.31,-a,0)
      c.closePath()
    }else c.ellipse(0,0,a,Math.max(.1,b*ySize),0,0,2*PI)
    c.stroke();c.shadowBlur=12;c.stroke()
    c.shadowBlur=1;c.lineWidth=line*.82;c.stroke()
    if(ySize>.38){
      c.globalAlpha*=Math.min(1,(ySize-.38)*3)*(1-w.angry*.93-w.sad*.52)
      c.fillStyle='#c4f7ff';c.shadowBlur=10
      const q=19+2.2*Math.sin(t*2.6)
      star(c,a*.38+p.lookX*13,(-b*.42+p.lookY*13)*ySize,q)
    }
    c.restore()
  }
  if(closed>.003){
    c.save();c.globalAlpha=closed
    const h=30*scale*(w.happy-w.sleep*.48)
    c.beginPath();c.moveTo(-70,h);c.quadraticCurveTo(0,-2.85*h,70,h)
    c.stroke();c.shadowBlur=9;c.stroke();c.restore()
  }
  if(w.sad>.06){
    c.save();c.globalAlpha=w.sad
    c.translate(side*61,75+Math.sin(t*4)*3);c.scale(.88,.91)
    c.beginPath();c.moveTo(0,-18);c.bezierCurveTo(12,0,19,20,0,20);c.bezierCurveTo(-19,20,-12,0,0,-18)
    c.fillStyle='#84dfff';c.fill();c.restore()
  }
  c.restore()
}
export function createFace(canvas){
  canvas.width=960;canvas.height=692
  const c=canvas.getContext('2d',{alpha:false})
  const bg=c.createRadialGradient(400,280,10,400,290,438)
  bg.addColorStop(0,'#132846');bg.addColorStop(.64,'#0c1730');bg.addColorStop(1,'#070d1a')
  return p=>{
    c.setTransform(1.2,0,0,692/576,0,0)
    c.fillStyle=bg;c.fillRect(0,0,800,576)
    const {w,t}=p
    c.lineJoin='round';c.lineCap='round'
    c.save()
    c.translate(400+p.lookX*52,286+p.lookY*37+p.breath*2)
    for(const sign of [-1,1]){
      paintEye(c,sign,p)
      const alpha=(1-.94*w.angry-.55*w.thinking-.64*w.sleep-.41*w.wow)
      c.save()
      c.globalAlpha=alpha
      c.translate(sign*226,95+3*p.breath)
      c.shadowColor='#f66786';c.shadowBlur=24
      c.strokeStyle='#ffc1ca';c.lineWidth=7.4+3*w.love
      c.beginPath()
      for(let i=-1;i<=1;i++){
        c.moveTo(i*19-6,8);c.lineTo(i*19+6,-8)
      }
      c.stroke();c.shadowBlur=10;c.stroke();c.restore()
    }
    c.save()
    c.translate(w.thinking*17,52+w.happy*3+w.sad*15)
    const speech=p.speech||0
    const openness=Math.min(1,(w.wow*.94+p.yawn+w.happy*.46)*(1-speech)+speech*.95)
    const curve=31*w.curious+42*w.happy+34*w.love-23*w.sad-12*w.angry+4*w.sleep
    const size=38-15*w.thinking-19*w.sleep-15*w.angry-14*w.wow
    c.lineWidth=10;c.strokeStyle=w.angry>.55?'#ffb6a5':'#91eaff'
    c.shadowColor='#318eff';c.shadowBlur=15
    c.beginPath()
    const mid=curve*.83
    const oval=Math.max(w.wow,p.yawn,speech)
    const end=-curve*.28-oval*3
    c.moveTo(-size,end)
    c.bezierCurveTo(-size*(.75+.25*oval),mid+33*oval,size*(.75+.25*oval),mid+33*oval,size,end)
    if(openness>.04){
      c.bezierCurveTo(size*.99,mid-79*openness+38*oval,-size*.99,mid-79*openness+38*oval,-size,end)
      c.closePath()
    }
    c.stroke();c.shadowBlur=6;c.stroke();c.restore();c.restore()
  }
}
