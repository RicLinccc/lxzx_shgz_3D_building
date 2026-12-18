param([string]$Frame)
Add-Type -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public class Q {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetFocus();
  [DllImport("user32.dll")] public static extern IntPtr SetActiveWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static IntPtr FindBig(IntPtr parent, string cls) { IntPtr best = IntPtr.Zero; int ba = 0;
    EnumChildWindows(parent, delegate(IntPtr h, IntPtr l) { var cn = new StringBuilder(256); GetClassName(h, cn, 256);
      if (cn.ToString() == cls && IsWindowVisible(h)) { RECT r; GetWindowRect(h, out r); int a = (r.R-r.L)*(r.B-r.T); if (a > ba) { ba = a; best = h; } } return true; }, IntPtr.Zero); return best; }
}
"@
$f = [IntPtr][Int64]$Frame
$mks = [Q]::FindBig($f, "MKSEmbedded")
"MKS=" + $mks
$pidv = 0; $tv = [Q]::GetWindowThreadProcessId($f, [ref]$pidv)
$tm = [Q]::GetCurrentThreadId()
"THREADS vm=" + $tv + " me=" + $tm
[void][Q]::AttachThreadInput($tm, $tv, $true)
[void][Q]::SetActiveWindow($f)
[void][Q]::SetForegroundWindow($f)
$r1 = [Q]::SetFocus($mks)
"SETFOCUS_RET=" + $r1
"FOCUS_NOW=" + [Q]::GetFocus()
[void][Q]::AttachThreadInput($tm, $tv, $false)
"STYLE=" + [Q]::GetWindowLong($mks, -16)