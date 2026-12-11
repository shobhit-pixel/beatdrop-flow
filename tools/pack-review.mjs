import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'

const dir=resolve('.review-build'),output=resolve('review')
let html=await readFile(resolve(dir,'index.html'),'utf8')
const script=html.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/)
const style=html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
if(!script||!style)throw new Error('The review build must contain one script and one stylesheet.')
const js=await readFile(resolve(dir,script[1]),'utf8')
const css=await readFile(resolve(dir,style[1]),'utf8')
html=html.replace(script[0],()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
html=html.replace(style[0],()=>'<style>'+css+'</style>')
const notices=await readFile('THIRD_PARTY_NOTICES.txt','utf8')
html=html.replace('</html>',()=>'</html>\n<!--\n'+notices+'-->\n')
await mkdir(output,{recursive:true})
await writeFile(resolve(output,'Beatdrop-Flow.html'),html)
