// Errors a caller chooses not to propagate still pass through here, so a real failure
// leaves a trace instead of vanishing in an empty catch.
// Tearing down Web Audio nodes or releasing a pointer that is already gone throws by design:
// those are dropped. Anything else is kept (last 50) and written at debug level.
const EXPECTED=new Set(['InvalidStateError','InvalidAccessError','NotFoundError']);
const LIMIT=50,log=[];
export function noteIgnored(error,where='studio'){
 if(error&&typeof error==='object'&&EXPECTED.has(error.name))return false;
 const message=error instanceof Error?error.name+': '+error.message:String(error);
 log.push({where,message,at:Date.now()});if(log.length>LIMIT)log.shift();
 if(typeof console!=='undefined'&&typeof console.debug==='function')console.debug('[WarLike Studio] erreur ignorée · '+where,error);
 return true;
}
export const ignoredErrors=()=>log.map(entry=>({...entry}));
export const clearIgnoredErrors=()=>{log.length=0;};
