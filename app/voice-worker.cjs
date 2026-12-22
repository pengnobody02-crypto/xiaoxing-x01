'use strict'
// Native models run outside Electron's main and renderer processes. Paths are
// relative to local-ai/voice so native libraries never need an ANSI project path.
const path=require('node:path')
const asr='sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17/'
const tts='kokoro-int8-multi-lang-v1_1/'
const runtime={numThreads:4,provider:'cpu',debug:0}
let recognizer,speaker,customSpeaker,customReference,keyword
const sherpa=()=>require(path.resolve('node_modules/sherpa-onnx-node'))
function listen(){
  return recognizer??=new (sherpa().OfflineRecognizer)({
    featConfig:{sampleRate:16000,featureDim:80},
    modelConfig:{...runtime,tokens:asr+'tokens.txt',
      senseVoice:{model:asr+'model.int8.onnx',language:'auto',useInverseTextNormalization:1}},
    decodingMethod:'greedy_search'
  })
}
function talk(){
  return speaker??=new (sherpa().OfflineTts)({
    model:{...runtime,kokoro:{
      model:tts+'model.int8.onnx',voices:tts+'voices.bin',tokens:tts+'tokens.txt',
      lexicon:tts+'lexicon-zh.txt,'+tts+'lexicon-us-en.txt',
    }},maxNumSentences:1,ruleFsts:['phone','date','number'].map(n=>tts+n+'-zh.fst').join(',')
  })
}
// Optional local-only voice. Reference path/text are fixed and are never supplied by IPC.
const customId=100
const zip='sherpa-onnx-zipvoice-distill-int8-zh-en-emilia/'
function readCustomReference(){
  // Use ordinary JS-owned memory: native readWave may expose an external
  // ArrayBuffer, which Electron's V8 sandbox does not support.
  const fs=require('node:fs'),file='muse/x01_ref_b.wav'
  if(fs.statSync(file).size>2*1024*1024)throw Error('Invalid custom voice size')
  const b=fs.readFileSync(file)
  if(b.length<44||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE')throw Error('Invalid reference WAV')
  let rate,pcm
  for(let i=12;i+8<=b.length;){
    const type=b.toString('ascii',i,i+4),size=b.readUInt32LE(i+4),start=i+8
    if(start+size>b.length)throw Error('Truncated reference WAV')
    if(type==='fmt '){
      if(size<16||b.readUInt16LE(start)!==1||b.readUInt16LE(start+2)!==1||b.readUInt16LE(start+14)!==16)throw Error('Expected mono PCM16')
      rate=b.readUInt32LE(start+4)
    }
    if(type==='data')pcm=b.subarray(start,start+size)
    i=start+size+(size%2)
  }
  if(!rate||rate<8000||rate>48000||!pcm?.length||pcm.length%2||pcm.length/2>rate*10)throw Error('Invalid reference audio')
  const samples=new Float32Array(pcm.length/2)
  for(let i=0;i<samples.length;i++)samples[i]=pcm.readInt16LE(i*2)/32768
  return {samples,sampleRate:rate}
}
function talkCustom(){
  if(!customReference)customReference=readCustomReference()
  return customSpeaker??=new (sherpa().OfflineTts)({
    model:{...runtime,zipvoice:{
      tokens:zip+'tokens.txt',lexicon:zip+'lexicon.txt',
      encoder:zip+'encoder.int8.onnx',decoder:zip+'decoder.int8.onnx',vocoder:'vocos_24khz.onnx'
    }},maxNumSentences:1
  })
}
function run({action,samples,text,sid,speed,reset}){
  if(action==='keyword'){
    keyword??=new (require('./keyword.cjs').Keyword)()
    if(reset)keyword.reset()
    return {hit:samples?keyword.feed(samples):''}
  }
  if(action==='recognize'){
    const model=listen(),stream=model.createStream()
    stream.acceptWaveform({sampleRate:16000,samples})
    model.decode(stream)
    return {text:model.getResult(stream).text.replace(/<\|[^|]*\|>/g,'').trim()}
  }
  if(action==='prepare'){listen();sid===customId?talkCustom():talk();return {}}
  // Electron's V8 sandbox only accepts buffers copied into its own heap.
  if(sid===customId){
    const model=talkCustom()
    const out=model.generate({text,enableExternalBuffer:false,generationConfig:{
      referenceAudio:customReference.samples,referenceSampleRate:customReference.sampleRate,
      referenceText:'内心难免失落，人生路漫长。',numSteps:4,speed
    }})
    if(!out.samples?.length)throw Error('No custom speech')
    return {samples:out.samples,sampleRate:out.sampleRate,engine:'zipvoice'}
  }
  const out=talk().generate({text,sid,speed,enableExternalBuffer:false})
  if(!out.samples?.length)throw Error('No speech')
  return {samples:out.samples,sampleRate:out.sampleRate}
}
if(require.main===module){
  process.on('message',msg=>{
    try{process.send({id:msg.id,...run(msg)})}
    catch{process.send({id:msg.id,error:true})}
  })
  process.on('disconnect',()=>process.exit())
}
module.exports={run}
