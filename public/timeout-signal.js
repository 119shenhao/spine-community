// AbortSignal.timeout arrived later than AbortController in mobile WebViews.
// Keep the same request deadlines without requiring the newer static method.
export function timeoutSignal(ms) {
 if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);
 if(typeof AbortController==='undefined')return undefined;
 const controller=new AbortController();
 setTimeout(()=>controller.abort(),ms);
 return controller.signal;
}
