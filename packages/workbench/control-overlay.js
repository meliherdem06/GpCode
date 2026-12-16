const path = require("node:path");

function controlOverlay(stop) {
  const { BrowserWindow, screen, ipcMain } = require("electron");
  let layer, bar, idle;
  function hide() {
    clearTimeout(idle);
    ipcMain.removeListener("gp:control-stop", onStop);
    screen.removeListener("display-metrics-changed", stop);
    screen.removeListener("display-removed", stop);
    for (const panel of [layer,bar]) {
      if (panel && !panel.isDestroyed()) panel.destroy();
    }
    layer = bar = undefined;
  }
  function onStop(event) {
    if (bar && event.sender === bar.webContents) stop();
  }
  function show() {
    hide();
    const {bounds,workArea} = screen.getPrimaryDisplay();
    function panel(rect,kind) {
      const window = new BrowserWindow({
        ...rect, show:false, type:"panel", frame:false, transparent:true,
        focusable:false, resizable:false, movable:false, hasShadow:false, skipTaskbar:true,
        webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
          preload:path.join(__dirname,"control-preload.js")},
      });
      window.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true});
      window.setAlwaysOnTop(true,"screen-saver");
      if(kind==="layer") window.setIgnoreMouseEvents(true);
      window.webContents.setWindowOpenHandler(()=>({action:"deny"}));
      window.webContents.on("will-navigate", event=>event.preventDefault());
      window.webContents.once("render-process-gone",stop);
      window.on("close",stop);
      window.loadFile(path.join(__dirname,"control.html"),{hash:kind})
        .then(()=>{if(!window.isDestroyed())window.showInactive();})
        .catch(()=>{if(!window.isDestroyed())stop();});
      return window;
    }
    ipcMain.on("gp:control-stop",onStop);
    screen.on("display-metrics-changed",stop);
    screen.on("display-removed",stop);
    layer = panel(bounds,"layer");
    bar = panel({x:workArea.x+Math.round((workArea.width-324)/2),y:workArea.y+8,width:324,height:56},"bar");
  }
  function effect({name,app,geometry,x,y}) {
    const labels={screenshot:"Ekranı inceliyor",list_windows:"Uygulamaları buluyor",view_window:"İnceliyor",
      focus_window:"Öne getiriyor",scroll:"Kaydırıyor",click:"Tıklıyor",type:"Yazıyor",fill:"Düzenliyor"};
    const [left,top,w,h] = geometry?.slice(-4) ?? [];
    const payload={label:[app,labels[name]].filter(Boolean).join(" · "), x:left+x*w,y:top+y*h};
    function send(data) {
      for (const panel of [layer,bar]) {
        if(panel && !panel.isDestroyed()) panel.webContents.send("gp:control-effect",data);
      }
    }
    send(payload);
    clearTimeout(idle);
    idle = setTimeout(()=>send({label:"Masaüstü erişimi açık"}),1800);
  }
  return {show,hide,effect};
}
module.exports={controlOverlay};
