
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class E {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  public static List<string> Top() {
    var list = new List<string>();
    EnumWindows((h,l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      var cn = new StringBuilder(256); GetClassName(h, cn, 256);
      RECT r; GetWindowRect(h, out r);
      uint pid; GetWindowThreadProcessId(h, out pid);
      list.Add(String.Format("HWND={0} PID={1} CLASS={2} RECT={3},{4},{5},{6} TITLE={7}", h, pid, cn, r.L, r.T, r.R, r.B, sb));
      return true;
    }, IntPtr.Zero);
    return list;
  }
  public static List<string> Kids(IntPtr p) {
    var list = new List<string>();
    EnumChildWindows(p, (h,l) => {
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      var cn = new StringBuilder(256); GetClassName(h, cn, 256);
      RECT r; GetWindowRect(h, out r);
      list.Add(String.Format("CHILD={0} CLASS={1} RECT={2},{3},{4},{5} VIS={6} TITLE={7}", h, cn, r.L, r.T, r.R, r.B, IsWindowVisible(h), sb));
      return true;
    }, IntPtr.Zero);
    return list;
  }
}
"@
[E]::Top() | Where-Object { $_ -match 'VMware|WINWORD|Chrome_WidgetWin|DeepSeek' } | ForEach-Object { $_ }
"---CHILDREN---"
$vmw = ([E]::Top() | Where-Object { $_ -match 'VMware Workstation' } | Select-Object -First 1)
$vmw
$h = [Int64]($vmw -replace '^HWND=(\d+) .*','$1')
[E]::Kids([IntPtr]$h) | Where-Object { $_ -match 'VIS=True' } | ForEach-Object { $_ }
