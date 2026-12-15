const { quotaAction, showQuota } = require("../core/quota");

function workspaceAccounts(entries, model, group, disabled) {
  return entries.flatMap((entry) => {
    const { auth, usageLimits } = entry.snapshot;
    if (
      entry.driverKind !== "codex" ||
      auth.status !== "authenticated" ||
      !auth.email ||
      !usageLimits ||
      usageLimits.unavailable
    )
      return [];
    return [
      {
        id: entry.instanceId,
        label: entry.displayName,
        email: auth.email,
        checked: Date.parse(usageLimits.checkedAt),
        windows: usageLimits.windows.map((w) => ({
          id: w.id,
          modelIds: w.modelIds,
          remaining: Number.isFinite(w.usedPercent)
            ? 100 - w.usedPercent
            : null,
          reset: w.resetsAt ? Date.parse(w.resetsAt) : null,
        })),
        ready:
          entry.enabled &&
          entry.installed &&
          entry.isAvailable &&
          entry.status === "ready" &&
          (!group || group === entry.continuationGroupKey) &&
          entry.models.some(
            (m) => m.slug === model && !m.isHidden && !m.isUnavailable,
          ) &&
          !disabled?.(entry.instanceId, model),
      },
    ];
  });
}

function patchQuota(src) {
  // Pinned ChatComposer bindings. Use the same model selection and thread
  // compatibility checks as the picker. Hooks must precede memoized branches.
  const anchor = "let ni=ti,ri=$c(a,Oc)";
  if (
    src.split(anchor).length !== 2 ||
    !src.includes(
      "onProviderModelSelect:ze,onOpenProviderSetup:Be,getModelDisabledReason:Ve",
    ) ||
    !src.includes(
      "providerInstanceEntries:Hr,selectedProviderEntry:Ur,lockedContinuationGroupKey:Wr",
    )
  )
    throw Error("ChatComposer quota bindings changed");
  return (
    [quotaAction, showQuota, workspaceAccounts].join("\n") +
    "\n" +
    src.replace(
      anchor,
      `
    const gpQuota=Z.useRef({seen:new Map()});
    Z.useEffect(()=>{
      if(!v||!o||m!==null||!Ur||qr!=="codex"||j||S)return;
      const state=gpQuota.current;
      if(state.thread!==_||state.environment!==a){
        state.thread=_;state.environment=a;state.seen.clear();state.pending=null;
      }
      if(state.pending && state.pending.target===Kr){
        showQuota(state.pending.message);
        state.pending=null;
      }
      const action=quotaAction(workspaceAccounts(Hr,Xr,Wr,Ve),Kr,Xr,
        C==="running"||T||w||D||k||L||N.length||I.length,state.seen);
      if(!action)return;
      if(!action.target)return showQuota(action.message);
      state.pending=action;
      ze(action.target,Xr,{focusComposer:false});
    },[v,o,m,Ur,qr,j,S,_,a,Kr,Hr,Xr,Wr,Ve,C,T,w,D,k,L,N,I,ze]);
  ` + anchor,
    )
  );
}
module.exports = { patchQuota, workspaceAccounts };
