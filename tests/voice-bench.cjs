// No input devices or playback. Measure the native worker with an included
// recording, then recognize fixed synthesized Chinese utterances.
'use strict'
const {Speech}=require('../app/voice.cjs')
const {run}=require('../app/voice-worker.cjs')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
process.chdir(path.join(__dirname,'../local-ai/voice'))
const sherpa=require(path.resolve('node_modules/sherpa-onnx-node'))
const measure=(label,fn)=>{
  const start=performance.now(),cpu=process.cpuUsage()
  const value=fn(),used=process.cpuUsage(cpu)
  console.log(label,Math.round(performance.now()-start),'ms',
    Math.round((used.user+used.system)/1000),'CPU ms',Math.round(process.memoryUsage().rss/1048576),'MiB RSS')
  return value
}
async function main(){
  const asr=fs.readdirSync('.').find(s=>s.startsWith('sherpa-onnx-sense')&&!s.includes('.tar'))
  const {samples,sampleRate}=sherpa.readWave(asr+'/test_wavs/zh.wav')
  assert.equal(sampleRate,16000)
  measure('init',()=>run({action:'prepare'}))
  for(let i=0;i<2;i++){
    const result=measure('SenseVoice',()=>run({action:'recognize',samples}))
    console.log((samples.length/16000).toFixed(2),'s',result.text)
    assert.match(result.text,/时间早上9点至下午5点/)
  }
  for(const sid of [3,6,9]){
    const audio=measure('Kokoro '+sid,()=>run({action:'speak',text:'你好呀，我是小星。今天想聊点什么？',speed:1.05,sid}))
    const resampler=new sherpa.LinearResampler(audio.sampleRate,16000)
    const pcm=resampler.flush(audio.samples)
    const result=measure('ASR',()=>run({action:'recognize',samples:pcm}))
    console.log((pcm.length/16000).toFixed(2),'s',result.text)
    assert.match(result.text,/你好/)
  }
  const win=await new Speech().command('speak',{text:'你好小星，请给我讲个故事。',speed:1,sid:-1})
  assert(win.windows)
  const reply=measure('Windows sample ASR',()=>run({action:'recognize',samples:win.samples}))
  console.log(reply.text)
  assert.match(reply.text,/故事/)
  console.log('peak',Math.round(process.resourceUsage().maxRSS/1024),'MiB')
}
main().catch(e=>{console.error(e);process.exitCode=1})
