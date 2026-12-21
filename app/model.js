import * as T from './vendor/three.module.min.js'

const PI=Math.PI, TAU=2*PI
const v=(x,y,z)=>new T.Vector3(x,y,z)
function part(parent,node,x=0,y=0,z=0){
  parent.add(node);node.position.set(x,y,z);return node
}
function group(parent,...p){return part(parent,new T.Group(),...p)}
function mesh(parent,geo,mat,...p){return part(parent,new T.Mesh(geo,mat),...p)}
const sphere=new T.SphereGeometry(1,48,28)
function oval(parent,mat,x,y,z,a,b,c){
  const m=mesh(parent,sphere,mat,x,y,z);m.scale.set(a,b,c);return m
}
// All light intensities below are specified in display space. A studio key,
// a cool bounce, strip lights and a soft contact term keep the shell readable
// against both the studio backdrop and an arbitrary desktop.
const vert=`
  varying vec3 N;varying vec3 P;varying vec3 V;varying vec2 U;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    N=normalMatrix*normal;P=position;V=-p.xyz;U=uv;
    gl_Position=projectionMatrix*p;
  }`
const lighting=`
  varying vec3 N;varying vec3 P;varying vec3 V;varying vec2 U;
  float sat(float x){return clamp(x,0.,1.);}
  float panel(vec3 r,vec3 aim,vec2 ext,float edge){
    vec3 d=normalize(aim);vec3 x=normalize(cross(d,vec3(0.,1.,0.)));
    vec3 y=cross(x,d);
    vec2 p=abs(vec2(dot(r,x),dot(r,y)))/ext;
    return smoothstep(.1,.4,dot(r,d))*(1.-smoothstep(1.-edge,1.+edge,pow(pow(p.x,4.)+pow(p.y,4.),.25)));
  }`
function ceramic(base,gloss=.8,zone=0){
  return new T.ShaderMaterial({uniforms:{tint:{value:v(...base)},gloss:{value:gloss},zone:{value:zone}},
    vertexShader:vert,fragmentShader:lighting+`
    uniform vec3 tint;uniform float gloss;uniform float zone;
    void main(){
      vec3 n=normalize(N),view=normalize(V),r=reflect(-view,n);
      float k=dot(n,normalize(vec3(-.63,.9,.74)));
      float rim=pow(1.-max(dot(n,view),0.),3.);
      vec3 fill=mix(vec3(.48,.54,.68),vec3(1.,.987,.98),smoothstep(-.84,1.,k));
      fill+=vec3(.052,.055,.079)*sat(n.x*.87+n.y*.37+n.z*.32);
      fill+=vec3(.16,.124,.112)*pow(sat(-n.y),2.);
      float occ=1.;
      if(zone==1.){
        occ-=.26*smoothstep(.70,1.3,P.y);
        occ-=.14*(1.-smoothstep(.00,.22,P.y));
        occ-=.115*smoothstep(.48,.85,abs(P.x))*smoothstep(.24,.65,P.y);
      }
      if(zone==2.)occ-=.13*(1.-smoothstep(0.,.23,P.y));
      if(zone==3.)occ-=.15*(1.-smoothstep(0.,.135,P.y));
      float a=panel(r,vec3(-1.,1.3,.55),vec2(.27,.49),.6);
      float b=panel(r,vec3(.9,.58,-.4),vec2(.18,.55),.6);
      float c=panel(r,vec3(-1.,.13,-.82),vec2(.20,.55),.45);
      float speck=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5;
      vec3 col=tint*fill*occ*.965+(a*.12+b*.16+c*.17+rim*.19)*gloss+speck*.012;
      col=mix(col,vec3(.98,.986,1.),.17*smoothstep(.81,1.06,col.r));
      col=1.-max(1.-col,vec3(.012));
      gl_FragColor=vec4(col,1.);
    }`})
}
function glass(tex){
  return new T.ShaderMaterial({vertexShader:vert,uniforms:{faceTex:{value:tex},power:{value:1}},
    fragmentShader:lighting+`
    uniform sampler2D faceTex;uniform float power;
    void main(){
      vec3 n=normalize(N),r=reflect(-normalize(V),n);
      vec2 p=U*2.-1.;
      float k=pow(pow(abs(p.x),3.)+pow(abs(p.y),3.),.333333);
      vec3 face=texture2D(faceTex,U).rgb;
      vec3 c=face*power;
      c+=vec3(.04,.055,.10)*smoothstep(.62,1.,k);
      c+=vec3(.018,.025,.055)*max(0.,p.y);
      float fl=panel(r,vec3(-.88,.62,.39),vec2(.14,.54),.18);
      float fr=panel(r,vec3(.76,1.,.48),vec2(.5,.13),.27);
      float ft=panel(r,vec3(.22,1.,.78),vec2(.74,.24),.6);
      float el=pow(sat(1.-dot(n,normalize(V))),3.);
      float bar=panel(r,vec3(-1.,.7,-.6),vec2(.16,.58),.27);
      c+=vec3(.75,.856,1.)*((fl*.57+fr*.44+ft*.09+bar*.51)*smoothstep(.51,1.,k)+el*.5);
      vec2 l=vec2(p.x+.767,p.y-.58);
      l=vec2(.66*l.x+.75*l.y,.75*l.x-.66*l.y);
      float streak=(1.-smoothstep(.81,1.,length(l/vec2(.26,.045))))*smoothstep(.72,.98,k);
      c+=vec3(.41,.51,.67)*streak;
      c+=vec3(.025,.075,.105)*smoothstep(.88,1.,k)*sat(-p.y);
      gl_FragColor=vec4(c,1.);
    }`})
}
// Parametric, closed rings. Use a shared seam vertex so normals stay continuous.
function loops(rows,n=112){
  let p=[],uv=[],index=[]
  rows.forEach((fn,j)=>{
    for(let i=0;i<n;i++){
      const [x,y,z,u=0,w=0]=fn(TAU*i/n)
      p.push(x,y,z);uv.push(u,w)
      if(j>0){
        const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n
        index.push(a,b,a+n,b,b+n,a+n)
      }
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index);geo.computeVertexNormals()
  return geo
}
function bezel(rows,w,h,p=3.05){
  return loops(rows.map(([f,z])=>a=>{
    const x=Math.cos(a),y=Math.sin(a),d=f/Math.pow(Math.pow(Math.abs(x),p)+Math.pow(Math.abs(y),p),1/p)
    return [w*d*x,h*d*y,z,.5+.5*d*x,.5+.5*d*y]
  }),144)
}
function lathe(parent,mat,points){
  const path=new T.CatmullRomCurve3(points.map(([x,y])=>v(x,y,0)),false,'centripetal')
  return mesh(parent,new T.LatheGeometry(path.getPoints(points.length*4).map(q=>new T.Vector2(q.x,q.y)),72),mat)
}
function ring(parent,mat,y,r,minor){
  let m=mesh(parent,new T.TorusGeometry(r,minor,14,88),mat,0,y,0)
  m.rotation.x=PI/2;return m
}
function stud(parent,mat,x,y,z,r,depth){
  return mesh(parent,new T.CylinderGeometry(r,r,depth,48),mat,x,y,z)
}
function leafGeometry(rows){
  return loops(rows.map(([ratio,z])=>a=>{
    const x=Math.cos(a),s=Math.sin(a),f=.5*(1+s*ratio)
    return [.407*x*ratio*(1-.59*f)*(.85+.15*Math.abs(x))+.075*f*f,
      f*1.24+.01,z+(f-.5)*.08-.06*f*f]
  }),84)
}
function fourStar(r){
  const path=new T.Shape()
  path.moveTo(0,r)
  for(let i=0;i<4;i++){
    const t=i*PI/2,at=(a,b)=>[a*Math.cos(t)-b*Math.sin(t),a*Math.sin(t)+b*Math.cos(t)]
    path.bezierCurveTo(...at(-.15*r,.19*r),...at(-.19*r,.15*r),...at(-r,0))
  }
  return new T.ExtrudeGeometry(path,{depth:.008,bevelSegments:4,bevelSize:.009,bevelThickness:.008,curveSegments:12})
}
function aura(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=96
  let c=canvas.getContext('2d'),g=c.createRadialGradient(48,48,0,48,48,48)
  g.addColorStop(0,'rgba(88,209,255,.90)');g.addColorStop(.3,'rgba(66,179,255,.42)');g.addColorStop(1,'rgba(56,126,255,0)')
  c.fillStyle=g;c.fillRect(0,0,96,96);return new T.CanvasTexture(canvas)
}
export function makeModel(canvas,screen){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'})
  renderer.setClearColor(0,0)
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(22,1,.01,90)
  const pivot=group(scene),body=group(pivot)
  const white=ceramic([1,.984,.976]),pearl=ceramic([1,.985,.975],.72,1),armMat=ceramic([1,.99,.985],.75,2)
  const blue=ceramic([.675,.829,1],1.35),metal=ceramic([.69,.75,.84],1.2),navy=ceramic([.115,.161,.25])
  const seam=ceramic([.47,.5,.57]),ice=ceramic([.80,.887,1],1.05,3)
  // Weighted base with separate silicone sole, shoulder shell and moving neck.
  lathe(body,seam,[[0,.012],[.58,.012],[.64,.012],[.675,.034],[.668,.063],[.619,.063],[0,.065]])
  lathe(body,white,[[0,.025],[.60,.025],[.635,.025],[.701,.054],[.749,.11],[.777,.176],[.774,.20],[.76,.2],[.72,.2],[.1,.2],[0,.2]])
  ring(body,seam,.194,.773,.008)
  lathe(body,pearl,[[0,.197],[.73,.197],[.768,.197],[.782,.207],[.79,.29],[.781,.46],[.73,.7],[.634,.94],[.52,1.115],[.37,1.199],[.23,1.215],[0,1.21]])
  ring(body,metal,1.155,.446,.014)
  stud(body,blue,0,1.22,0,.372,.109);ring(body,metal,1.27,.356,.013)
  oval(body,seam,0,1.29,0,.30,.172,.30)
  const arms=[]
  for(const s of [-1,1]){
    const arm=group(body,s*.506,.98,.191)
    arms.push(arm)
    oval(arm,metal,0,0,0,.118,.126,.118)
    oval(arm,armMat,0,-.326,0,.191,.468,.214)
  }
  const star=mesh(body,fourStar(.137),new T.MeshBasicMaterial({color:0xa7ebff}),0,.769,.713)
  star.rotation.x=-.358
  const light=new T.Sprite(new T.SpriteMaterial({map:aura(),transparent:true,depthWrite:false}))
  part(body,light,0,.785,.762);light.scale.set(.51,.51,1)
  const neck=group(body,0,1.31,0),head=group(neck,0,1.153,.016)
  const shell=[]
  for(let i=0;i<=32;i++){
    const a=i/32*PI/2
    shell.push([Math.sin(a),-1.02*Math.cos(a)])
  }
  shell.push([1,.064],[.999,.136],[.998,.19],[.994,.268],[.986,.391],[.972,.5],[.956,.596],[.932,.673],[.901,.73],[.875,.76],[.853,.76],[.84,.745],[.833,.71],[.82,.668])
  mesh(head,bezel(shell,1.54,1.115),white)
  mesh(head,bezel([[.9994,.103],[1,.107],[1,.112],[.9994,.117]],1.54,1.115),metal)
  mesh(head,bezel([[1,.719],[.999,.744],[.991,.757],[.976,.76],[.968,.75]],1.335,.968),navy)
  const tex=new T.CanvasTexture(screen)
  tex.generateMipmaps=false;tex.minFilter=T.LinearFilter;tex.magFilter=T.LinearFilter
  const screenMat=glass(tex),glassRings=[]
  for(let i=0;i<=44;i++){
    const t=i/44*Math.PI/2,r=Math.cos(t)
    glassRings.push([r,.748+.228*Math.sin(t)+.05*(1-r*r)])
  }
  const visor=mesh(head,bezel(glassRings,1.30,.936),screenMat)
  const ears=[]
  for(const s of [-1,1]){
    const joint=group(head,s*1.078,.86,-.044)
    joint.rotation.y=-s*.15
    oval(joint,metal,0,0,0,.20,.125,.18)
    oval(joint,seam,0,.09,0,.133,.148,.131)
    const ear=group(joint,0,.046,0)
    ears.push(ear)
    oval(ear,white,0,.096,0,.16,.148,.155)
    const shell=group(ear,0,.119,-.012)
    mesh(shell,leafGeometry([[0,-.196],[.28,-.186],[.55,-.152],[.77,-.117],[.9,-.083],[.97,-.03],[1,.035],[1,.088],[.973,.152],[.934,.184],[.86,.202],[.78,.194],[.75,.175],[.738,.132]]),white)
    mesh(shell,leafGeometry([[.778,.159],[.75,.169],[.72,.17],[.55,.182],[.3,.193],[0,.196]]),ice)
    oval(ear,metal,0,.096,.149,.061,.061,.018)
    oval(ear,white,0,.096,.16,.051,.051,.014)
  }
  const sprout=group(head,.165,1.058,-.017)
  mesh(sprout,new T.TubeGeometry(new T.CubicBezierCurve3(v(0,0,0),v(.024,.265,0),v(.119,.40,0),v(.235,.48,0)),24,.037,16,false),white)
  const tip=oval(sprout,blue,.246,.49,0,.133,.133,.133)
  const ray=new T.Raycaster(),pointer=new T.Vector2()
  const hasParent=(obj,g)=>{for(;obj;obj=obj.parent)if(obj===g)return true;return false}
  let radius=2.65,aspect=1
  function resize(w,h){
    aspect=w/h;cam.aspect=aspect;cam.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio,1.28),1.8,1900/w))
    renderer.setSize(w,h,false)
  }
  function draw(f,zoom,rot,pitch,pet,dirty){
    radius=Math.max(pet?2.79:2.83,2.70/aspect)/zoom
    cam.position.set(0,2.36+Math.sin(.075+pitch)*radius*5.15,Math.cos(.075+pitch)*radius*5.15)
    cam.lookAt(0,2.36,0)
    pivot.rotation.y=rot
    body.scale.y=1+f.breath*.006
    body.position.y=f.bounce
    neck.rotation.order='YXZ'
    neck.rotation.set(.012+f.nod+(f.headY??f.lookY)*.123,-.035+(f.headX??f.lookX)*.24,f.tilt+f.playful*.22,'YXZ')
    ears[0].rotation.z=f.leftEar;ears[1].rotation.z=f.rightEar
    sprout.rotation.z=.052*f.breath+f.tilt*.22
    arms[0].rotation.set(-.29-f.wave*.38,.05,-.535-f.wave*1.83+f.breath*.029,'ZXY')
    arms[1].rotation.set(-.31,-.04,.54+f.breath*.038+f.reach,'ZXY')
    light.material.opacity=(.64+f.breath*.24)*f.brightness
    star.material.color.setRGB(.31+.18*f.breath,.75+.14*f.breath,1)
    tip.scale.setScalar(.136+.004*f.breath)
    if(dirty)tex.needsUpdate=true
    screenMat.uniforms.power.value=f.brightness
    renderer.render(scene,cam)
  }
  function hit(x,y){
    pointer.set(x*2-1,1-y*2);ray.setFromCamera(pointer,cam)
    const obj=ray.intersectObject(pivot,true).find(i=>i.object.isMesh)?.object
    return !obj?'':hasParent(obj,head)?'head':'body'
  }
  return {draw,resize,hit,renderer,scene,visor}
}
