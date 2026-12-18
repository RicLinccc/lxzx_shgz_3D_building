param([string]$Frame, [string]$Out)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Text; using System.Runtime.InteropServices;
public class C {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  public static IntPtr FindBig(IntPtr parent, string cls) {
    IntPtr best = IntPtr.Zero; int bestArea = 0;
    EnumChildWindows(parent, delegate(IntPtr h, IntPtr l) {
      var cn = new StringBuilder(256); GetClassName(h, cn, 256);
      if (cn.ToString() == cls && IsWindowVisible(h)) { RECT r; GetWindowRect(h, out r); int a = (r.R-r.L)*(r.B-r.T); if (a > bestArea) { bestArea = a; best = h; } }
      return true; }, IntPtr.Zero);
    return best;
  }
  public static string Cap(IntPtr h, string path) {
    RECT r; GetWindowRect(h, out r); int w = r.R-r.L, ht = r.B-r.T;
    var bmp = new System.Drawing.Bitmap(w, ht);
    var g = System.Drawing.Graphics.FromImage(bmp);
    IntPtr hdc = g.GetHdc(); PrintWindow(h, hdc, 2); g.ReleaseHdc(hdc); g.Dispose();
    bmp.Save(path, System.Drawing.Imaging.ImageFormat.Png); bmp.Dispose();
    return String.Format("{0}x{1} at {2},{3}", w, ht, r.L, r.T);
  }
}
"@
[C]::SetProcessDPIAware() | Out-Null
$f = [IntPtr][Int64]$Frame
$mks = [C]::FindBig($f, "MKSEmbedded")
$gd = [C]::FindBig($f, "VMware.GuestWindow")
"MKS=" + $mks + " GD=" + $gd
"MKS_RECT=" + [C]::Cap($mks, $Out)