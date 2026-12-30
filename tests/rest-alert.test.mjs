import test from 'node:test';
import assert from 'node:assert/strict';
import {
 DEFAULT_ALERT_LEVEL,clampAlertLevel,readRestAlertLevel,setRestAlertLevel,
 restAlertPlan,scheduleRestAlert
} from '../rest-alert.js';

test('the new rest alert defaults to full in-app output, not the old soft tone',()=>{
 assert.equal(DEFAULT_ALERT_LEVEL,100);
 assert.equal(readRestAlertLevel({getItem:()=>null}),100);
 assert.equal(clampAlertLevel(120),100);
 assert.equal(clampAlertLevel(-10),0);
 assert.equal(clampAlertLevel('54'),50);
 assert.equal(clampAlertLevel('invalid'),100);
});
test('volume setting persists locally and is independent of any workout record',()=>{
 const saved=new Map();
 const storage={getItem:key=>saved.has(key)?saved.get(key):null,setItem:(key,value)=>saved.set(key,value)};
 assert.equal(setRestAlertLevel(70,storage),70);
 assert.equal(readRestAlertLevel(storage),70);
 assert.equal(setRestAlertLevel(0,storage),0);
 assert.equal(readRestAlertLevel(storage),0);
 assert.equal([...saved.keys()].length,1);
});
test('four alternating long pulses are clearly distinct from the previous three soft beeps',()=>{
 const plan=restAlertPlan(100);
 assert.equal(plan.length,4);
 assert.deepEqual(plan.map(p=>p.frequency),[820,1046,880,1318]);
 assert.equal(plan[1].offset,.36);
 assert.equal(plan[3].offset,1.08);
 assert.ok(plan.every(p=>p.duration>=.25));
 assert.ok(plan.every(p=>p.triangleGain>.2&&p.squareGain>.1));
 assert.ok(plan.every(p=>p.triangleGain+p.squareGain<.8));
 const soft=restAlertPlan(20);
 assert.ok(soft[0].triangleGain<plan[0].triangleGain);
});
function fakeAudioContext(state='running'){
 const oscillators=[],gains=[];
 const audio={
  state,currentTime:4.5,destination:{},
  createOscillator(){
   const obj={type:null,frequency:{setValueAtTime(v,t){obj.freq=v;obj.frequencyAt=t}},
    connect(dest){obj.destination=dest},
    start(at){obj.startAt=at},
    stop(at){obj.stopAt=at}};
   oscillators.push(obj);return obj;
  },
  createGain(){
   const obj={gain:{
    setValueAtTime(v,t){(obj.events??=[]).push({kind:'set',v,t})},
    linearRampToValueAtTime(v,t){(obj.events??=[]).push({kind:'ramp',v,t})},
    exponentialRampToValueAtTime(v,t){(obj.events??=[]).push({kind:'release',v,t})}
   },connect(dest){obj.destination=dest}};
   gains.push(obj);return obj;
  }
 };
 return {audio,oscillators,gains};
}
test('test alert and real alert can use the same safely ramped Web Audio signal',()=>{
 const {audio,oscillators,gains}=fakeAudioContext();
 assert.equal(scheduleRestAlert(audio,100),true);
 assert.equal(oscillators.length,8);
 assert.equal(gains.length,8);
 assert.equal(oscillators.filter(x=>x.type==='triangle').length,4);
 assert.equal(oscillators.filter(x=>x.type==='square').length,4);
 assert.ok(oscillators.every(x=>x.stopAt>x.startAt));
 assert.ok(oscillators.every(x=>x.startAt>=audio.currentTime));
 assert.ok(gains.every(x=>x.events[0].v===.0001));
 assert.ok(gains.every(x=>x.events.some(y=>y.kind==='release'&&y.v===.0001)));
 assert.ok(Math.max(...oscillators.map(x=>x.stopAt))-audio.currentTime>1.2);
});
test('muted and suspended audio schedule no pulses',()=>{
 const muted=fakeAudioContext();
 assert.equal(scheduleRestAlert(muted.audio,0),false);
 assert.equal(muted.oscillators.length,0);
 const suspended=fakeAudioContext('suspended');
 assert.equal(scheduleRestAlert(suspended.audio,100),false);
 assert.equal(suspended.oscillators.length,0);
});
