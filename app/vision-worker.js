/* Dedicated classic worker. A frame is consumed once, never queued or saved. */
'use strict'
importScripts('./vendor/vision/vision_bundle.js')
const base=new URL('./vendor/vision/',self.location.href).href
const wasm={wasmLoaderPath:base+'wasm/vision_wasm_internal.js',wasmBinaryPath:base+'wasm/vision_wasm_internal.wasm'}
let face=null,hand=null,last=0,mode='VIDEO'
async function initHands(enable){
  if(!enable){hand?.close();hand=null;return}
  if(hand)return
  hand=await Vision.HandLandmarker.createFromOptions(wasm,{
    baseOptions:{modelAssetPath:base+'hand_landmarker.task',delegate:'CPU'},
    runningMode:mode,numHands:2,minHandDetectionConfidence:.51,minHandPresenceConfidence:.49,minTrackingConfidence:.45
  })
}
async function run(msg){
  const img=msg.img
  try{
    if(msg.kind==='init'){
      mode=msg.pictures?'IMAGE':'VIDEO'
      face=await Vision.FaceDetector.createFromOptions(wasm,{
        baseOptions:{modelAssetPath:base+'blaze_face_short_range.tflite',delegate:'CPU'},
        runningMode:mode,minDetectionConfidence:.48,minSuppressionThreshold:.3
      })
      try{await initHands(msg.hands)}catch(e){postMessage({kind:'hand-error',reason:String(e)})}
      postMessage({kind:'ready',hand:!!hand})
      return
    }
    if(msg.kind==='hands'){
      try{await initHands(msg.hands)}catch(e){postMessage({kind:'hand-error',reason:String(e)})}
      postMessage({kind:'updated',hand:!!hand});return
    }
    if(msg.kind!=='frame')return
    const start=performance.now(),w=img.width,h=img.height
    const time=last=Math.max(msg.stamp,last+1)
    const result=mode==='IMAGE'?face.detect(img):face.detectForVideo(img,time)
    const faces=result.detections.map(d=>{
      const b=d.boundingBox
      return {x:(b.originX+b.width/2)/w,y:(b.originY+b.height/2)/h,
        width:b.width/w,height:b.height/h,score:d.categories[0].score,
        eyes:d.keypoints.slice(0,2).map(p=>[p.x,p.y])}
    })
    let hands
    if(hand&&msg.hands){
      try{
        const res=mode==='IMAGE'?hand.detect(img):hand.detectForVideo(img,time)
        hands=res.landmarks.map(coords=>coords.map(p=>[p.x,p.y]))
      }catch(e){hand.close();hand=null;postMessage({kind:'hand-error',reason:String(e)})}
    }
    postMessage({kind:'result',faces,hands,width:w,height:h,stamp:msg.stamp,cost:performance.now()-start})
  }catch(err){
    postMessage({kind:'failure',reason:String(err)})
  }finally{img?.close()}
}
let queue=Promise.resolve()
onmessage=e=>{queue=queue.then(()=>run(e.data))}

