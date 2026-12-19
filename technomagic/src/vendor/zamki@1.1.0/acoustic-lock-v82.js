/**
 * Fictional beat-gated vault: an audio/motor-control puzzle, not instructions
 * for defeating real mechanisms. Pure functions allow frame-independent tests.
 */
export const ACOUSTIC_BEAT_SECONDS_V82 = 0.8;
export const ACOUSTIC_BAR_V82 = 4;
export const ACOUSTIC_PATTERN_V82 = Object.freeze([1,3,2]); // zero-based beats
export const ACOUSTIC_NORMAL_WINDOW_V82 = 0.28;
export const ACOUSTIC_ASSIST_WINDOW_V82 = 0.44;
const valid=s=>s?.active&&s.family==='acoustic'&&!s.finished;
export function acousticPositionV82(clock){
 const t=Math.max(0,Number.isFinite(clock)?clock:0),absolute=Math.floor(t/ACOUSTIC_BEAT_SECONDS_V82);
 return {absolute,beat:absolute%ACOUSTIC_BAR_V82,elapsed:t-absolute*ACOUSTIC_BEAT_SECONDS_V82};
}
export function advanceAcousticV82(s,dt){
 if(!valid(s)||!Number.isFinite(dt)||dt<=0)return s;
 return {...s,clock:(s.clock??0)+Math.min(dt,.25)};
}
export function pressAcousticV82(s){
 if(!valid(s))return s;
 const {absolute,beat,elapsed}=acousticPositionV82(s.clock);
 // One press per beat. Button-mashing neither gains a free hit nor racks up
 // hundreds of misses from a single held key.
 if(absolute===s.lastAttemptBeat)return s;
 const target=ACOUSTIC_PATTERN_V82[s.progress];
 const window=s.assisted?ACOUSTIC_ASSIST_WINDOW_V82:ACOUSTIC_NORMAL_WINDOW_V82;
 const success=beat===target&&elapsed<=window;
 const base={...s,lastAttemptBeat:absolute,moves:s.moves+1};
 if(!success)return {...base,misses:s.misses+1,tone:'warn',message:beat!==target?
   `Не та доля: сейчас ${beat+1}-я, нужен акцент ${target+1}-й. Металл звякнул.`:
   `Поздно: ${Math.round(elapsed*1000)} мс после удара. Слушай начало доли.`};
 const progress=s.progress+1,finished=progress===ACOUSTIC_PATTERN_V82.length;
 return {...base,progress,fixed:[...s.fixed.slice(0,progress).map(()=>true),...s.fixed.slice(progress)],finished,assisted:false,tone:finished?'success':'set',message:finished?
   'Три резонатора совпали! Сейф снабжения открылся.':
   `Чистый щелчок! Резонатор ${progress}/3 закреплён. Слушай новый акцент.`};
}
export function rehearseAcousticV82(s){
 if(!valid(s))return s;
 const target=ACOUSTIC_PATTERN_V82[s.progress]+1;
 return {...s,scans:s.scans+1,tone:'hint',message:`На каждые четыре удара отстучи ${target}-й. Окно щелчка — первые ${Math.round(ACOUSTIC_NORMAL_WINDOW_V82*1000)} мс этой доли.`};
}
export function primeAcousticV82(s){
 if(!valid(s)||s.assisted)return s;
 return {...s,assisted:true,scans:s.scans+1,tone:'hint',message:'Зонд усилил резонанс: окно точного попадания расширено до следующего верного щелчка.'};
}
