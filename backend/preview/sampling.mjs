// Preserve the 8x8 sprite format. Use fewer distinct samples only when the
// remaining frames are unlikely to fit the CPU time left for this preview.
export function frameSpan(index, rendered, elapsedMs, budgetMs=8500){
 if(index===0||index===63)return 1;
 const remaining=64-index;
 const cost=elapsedMs/Math.max(1,rendered);
 const needed=Math.ceil(cost*remaining/Math.max(1,budgetMs-elapsedMs));
 return Math.min(63-index, Math.max(1,Math.min(8,needed)));
}
