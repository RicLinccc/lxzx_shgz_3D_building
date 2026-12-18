param([string]$Frame)
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public class L {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  public static List<string> Kids(IntPtr p) { var list = new List<string>();
    EnumChildWindows(p, delegate(IntPtr h, IntPtr l) {
      var cn = new StringBuilder(256); GetClassName(h, cn, 256); RECT r; GetWindowRect(h, out r);
      list.Add(String.Format("{0} cls={1} rect={2},{3},{4},{5} vis={6} size={7}x{8}", h, cn, r.L, r.T, r.R, r.B, IsWindowVisible(h), r.R-r.L, r.B-r.T));
      return true; }, IntPtr.Zero); return list; }
}
"@
[L]::Kids([IntPtr][Int64]$Frame) | Where-Object { $_ -match "MKS|GuestWindow|AtlAxWin" } | ForEach-Object { $_ }