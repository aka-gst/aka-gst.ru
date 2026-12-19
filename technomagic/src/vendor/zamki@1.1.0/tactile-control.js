/** Pointer-to-mechanism translator.
 * One discrete game step every `threshold` CSS pixels of intentional dragging.
 * Independent of lock rules, mouse sensitivity, camera direction and frame rate.
 */
export const DRAG_STEP_PX=24;
export function beginTactileGesture(index,y){
 if(!Number.isInteger(index)||index<0||!Number.isFinite(y))return null;
 return {index,startY:y,steps:0};
}
export function moveTactileGesture(gesture,y,{threshold=DRAG_STEP_PX,limit=5}={}){
 if(!gesture||!Number.isFinite(y)||threshold<=0)return {gesture,delta:0};
 const desired=Math.max(-limit,Math.min(limit,Math.trunc((gesture.startY-y)/threshold)))||0;
 const delta=desired-gesture.steps;
 return {gesture:{...gesture,steps:desired},delta};
}
export function wheelSelect(current,count,dy){
 if(!Number.isInteger(current)||!Number.isInteger(count)||count<1||!Number.isFinite(dy)||dy===0)return current;
 return Math.max(0,Math.min(count-1,current+(dy>0?1:-1)));
}
