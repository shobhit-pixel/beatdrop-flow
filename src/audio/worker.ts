import { analyzeAudio } from './spectral.js'
self.onmessage=({data})=>self.postMessage(analyzeAudio(data.samples,data.rate))
