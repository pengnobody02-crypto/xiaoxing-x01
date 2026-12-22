'use strict'
// Runs in a dedicated process with cwd local-ai/voice. No transcription in standby.
const path=require('node:path')
const dir='sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20/'
const file=type=>dir+type+'-epoch-13-avg-2-chunk-8-left-64.onnx'
class Keyword{
  constructor(){
    const {KeywordSpotter}=require(path.resolve('node_modules/sherpa-onnx-node'))
    this.model=new KeywordSpotter({
      featConfig:{sampleRate:16000,featureDim:80},
      modelConfig:{transducer:{encoder:file('encoder'),decoder:file('decoder'),joiner:file('joiner')},
        tokens:dir+'tokens.txt',numThreads:1,provider:'cpu',debug:0},
      keywordsFile:'../../app/wake-words.txt',keywordsScore:1,keywordsThreshold:.32,
      maxActivePaths:4,numTrailingBlanks:1
    })
    this.reset()
  }
  reset(){this.stream=this.model.createStream()}
  feed(samples){
    const m=this.model,s=this.stream
    s.acceptWaveform({samples,sampleRate:16000})
    while(m.isReady(s)){
      m.decode(s)
      const hit=m.getResult(s).keyword
      if(hit){this.reset();return hit}
    }
    return ''
  }
}
module.exports={Keyword}
