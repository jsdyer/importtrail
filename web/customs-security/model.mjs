// Whole CAD inputs keep the half-balance calculation exact to the cent.
export const examples={
  steady:Array(12).fill(20000),
  rush:[10000,10000,10000,10000,10000,10000,10000,10000,10000,10000,20000,120000],
  small:Array(12).fill(3000),
  large:Array(12).fill(24000000)
};
export function security(months){
  if(months.length!==12||months.some(v=>!Number.isSafeInteger(v)||v<0||v>999999999999))return null;
  const peak=Math.max(...months);
  if(!peak)return null;
  const mean=months.reduce((s,x)=>s+x,0)/12;
  return {peak,mean,deposit:Math.min(peak,10000000),agreement:Math.min(Math.max(peak/2,5000),10000000)};
}
