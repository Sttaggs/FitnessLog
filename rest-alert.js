// Prominent but short rest-complete alert. Gain is capped within the Web Audio
// graph: device/media volume and iOS silent/background policies still apply.
const LEVEL_KEY='fitnesslog-rest-alert-volume-v1';
export const DEFAULT_ALERT_LEVEL=100;
export function clampAlertLevel(value){
 const n=Number(value);
 return Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n/10)*10)):DEFAULT_ALERT_LEVEL;
}
export function readRestAlertLevel(storage=typeof localStorage==='undefined'?null:localStorage){
 try {
  const stored=storage?.getItem?.(LEVEL_KEY);
  return stored==null?DEFAULT_ALERT_LEVEL:clampAlertLevel(stored);
 }catch{return DEFAULT_ALERT_LEVEL;}
}
export function setRestAlertLevel(value,storage=typeof localStorage==='undefined'?null:localStorage){
 const level=clampAlertLevel(value);
 try{storage?.setItem?.(LEVEL_KEY,String(level));}catch{}
 return level;
}
export function restAlertPlan(level=DEFAULT_ALERT_LEVEL){
 const scale=clampAlertLevel(level)/100;
 return [820,1046,880,1318].map((frequency,index)=>({
  frequency,
  offset:index*.36,
  duration:.27,
  triangleGain:.34*scale,
  squareGain:.19*scale
 }));
}
export function scheduleRestAlert(context,level=DEFAULT_ALERT_LEVEL){
 if(!context||context.state!=='running')return false;
 const plan=restAlertPlan(level);
 if(clampAlertLevel(level)===0)return false;
 const now=context.currentTime;
 for(const pulse of plan){
  for(const [wave,peak] of [['triangle',pulse.triangleGain],['square',pulse.squareGain]]){
   const osc=context.createOscillator();
   const amp=context.createGain();
   const start=now+pulse.offset;
   const end=start+pulse.duration;
   osc.type=wave;
   osc.frequency.setValueAtTime(pulse.frequency,start);
   amp.gain.setValueAtTime(.0001,start);
   amp.gain.linearRampToValueAtTime(peak,start+.018);
   amp.gain.setValueAtTime(peak,end-.045);
   amp.gain.exponentialRampToValueAtTime(.0001,end);
   osc.connect(amp);
   amp.connect(context.destination);
   osc.start(start);
   osc.stop(end+.005);
  }
 }
 return true;
}
