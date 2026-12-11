import type { EngineeringTargets } from './brandTypes';
export interface PlanningDiagnostic {id:string;message:string}
/** Advisory results only. Never passed to exportGate, wire sizing or critical equipment checks. */
export function brandPlanningDiagnostics(targets:EngineeringTargets, metrics:{sourceVolts:number;mainDropVolts:number|null;portAreaSqInPerFt3:number|null}):PlanningDiagnostic[]{
 const out:PlanningDiagnostic[]=[];
 if(metrics.mainDropVolts!==null&&Number.isFinite(metrics.mainDropVolts)&&metrics.mainDropVolts>=0&&Number.isFinite(metrics.sourceVolts)&&metrics.sourceVolts>0){
  const pct=metrics.mainDropVolts/metrics.sourceVolts*100;
  if(pct>targets.maxVoltageDropPct)out.push({id:'voltage-drop-target',message:'Estimated main-run voltage drop '+pct.toFixed(1)+'% exceeds the '+targets.maxVoltageDropPct+'% planning target. Existing wire/fuse and equipment checks are unchanged.'});
 }
 if(metrics.portAreaSqInPerFt3!==null&&Number.isFinite(metrics.portAreaSqInPerFt3)&&metrics.portAreaSqInPerFt3<targets.minPortAreaSqInPerCuFt)out.push({id:'port-area-target',message:'Calculated port area '+metrics.portAreaSqInPerFt3.toFixed(1)+' in²/ft³ is below the '+targets.minPortAreaSqInPerCuFt+' preliminary target.'});
 return out;
}
