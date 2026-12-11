import { defineConfig } from 'vite'
export default defineConfig(({mode})=>{
  const review=mode==='review'
  return {
    base:'./',
    build:{
      outDir:review?'.review-build':'dist',
      chunkSizeWarningLimit:850,
      rollupOptions:{output:{inlineDynamicImports:review}},
    },
  }
})
