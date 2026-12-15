// Window-scoped accessibility actions. Never send global mouse or keyboard events.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Windows.Automation;
class ComputerUse {
  public class Request {
    public long window;
    public string action, owner, text;
    public double[] geometry;
    public double x,y;
  }
  [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left,Top,Right,Bottom; }
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect rect);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint type);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr h,IntPtr dc,uint flags);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr context);
  static void Check(bool condition) { if(!condition) throw new Exception("Bring the shared window to the front and request a new screenshot."); }
  static object Run(Request req){
    SetProcessDpiAwarenessContext(new IntPtr(-4));
    var h=new IntPtr(req.window);
    int pid;
    Check(GetWindowThreadProcessId(h,out pid)!=0 && IsWindowVisible(h) && !IsIconic(h) && GetAncestor(h,2)==h);
    string owner=pid+":"+Process.GetProcessById(pid).StartTime.ToUniversalTime().Ticks;
    if(req.action=="inspect")return new {pid,owner};
    Check(owner==req.owner && GetForegroundWindow()==h);
    Rect r; Check(GetWindowRect(h,out r));
    int w=r.Right-r.Left, height=r.Bottom-r.Top;
    Check(w>0 && height>0 && (long)w*height<=20000000);
    int[] geometry={r.Left,r.Top,w,height};
    if(req.action=="screenshot"){
      using(var b=new Bitmap(w,height,PixelFormat.Format24bppRgb))
      using(var ms=new MemoryStream()){
        using(var g=Graphics.FromImage(b)){
          var dc=g.GetHdc();
          try{ Check(PrintWindow(h,dc,2)); }finally{g.ReleaseHdc(dc);}
        }
        Check(GetForegroundWindow()==h);
        b.Save(ms,ImageFormat.Png);
        return new {width=w,height,geometry,image=Convert.ToBase64String(ms.ToArray())};
      }
    }
    for(int i=0;i<4;i++) Check(req.geometry[i]==geometry[i]);
    Check(req.x>=0&&req.x<1&&req.y>=0&&req.y<1);
    var el=AutomationElement.FromPoint(new System.Windows.Point(r.Left+(int)(w*req.x),r.Top+(int)(height*req.y)));
    var root=AutomationElement.FromHandle(h);
    var parent=el;
    while(parent!=null&&!Automation.Compare(parent,root))parent=TreeWalker.RawViewWalker.GetParent(parent);
    Check(parent!=null&&el.Current.ProcessId==pid&&!el.Current.IsPassword&&el.Current.IsEnabled&&GetForegroundWindow()==h);
    if(req.action=="click") ((InvokePattern)el.GetCurrentPattern(InvokePattern.Pattern)).Invoke();
    else if(req.action=="fill"&&el.Current.ControlType==ControlType.Edit)
      ((ValuePattern)el.GetCurrentPattern(ValuePattern.Pattern)).SetValue(req.text);
    else throw new Exception("Unsupported control");
    return new {ok=true};
  }
  static void Main(){
    Console.InputEncoding=new System.Text.UTF8Encoding(false);
    Console.OutputEncoding=new System.Text.UTF8Encoding(false);
    var json=new JavaScriptSerializer { MaxJsonLength=12000000 };
    try{ Console.Write(json.Serialize(Run(json.Deserialize<Request>(Console.In.ReadToEnd())))); }
    catch(Exception e){Console.Write(json.Serialize(new {error=e.Message}));}
  }
}
