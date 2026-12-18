param([string]$Frame, [string]$Op, [string]$A, [string]$B)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class V {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint c, uint t);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  public static IntPtr FindBig(IntPtr parent, string cls) {
    IntPtr best = IntPtr.Zero; int bestArea = 0;
    EnumChildWindows(parent, delegate(IntPtr h, IntPtr l) {
      var cn = new StringBuilder(256); GetClassName(h, cn, 256);
      if (cn.ToString() == cls && IsWindowVisible(h)) {
        RECT r; GetWindowRect(h, out r); int a = (r.R-r.L)*(r.B-r.T);
        if (a > bestArea) { bestArea = a; best = h; }
      }
      return true;
    }, IntPtr.Zero);
    return best;
  }
  public static string Render(IntPtr mks, string outPath) {
    RECT r; GetWindowRect(mks, out r);
    int w = r.R - r.L, h = r.B - r.T;
    var bmp = new System.Drawing.Bitmap(w, h);
    var g = System.Drawing.Graphics.FromImage(bmp);
    IntPtr hdc = g.GetHdc();
    PrintWindow(mks, hdc, 2);
    g.ReleaseHdc(hdc); g.Dispose();
    bmp.Save(outPath, System.Drawing.Imaging.ImageFormat.Png);
    bmp.Dispose();
    return w + "x" + h;
  }
  public static void Key(IntPtr h, int vk, bool down) {
    int sc = (int)MapVirtualKey((uint)vk, 0);
    long lp = 1 | (sc << 16);
    if (!down) lp |= 0xC0000000L;
    PostMessage(h, down ? 0x0100u : 0x0101u, (IntPtr)vk, (IntPtr)lp);
  }
  public static void Char(IntPtr h, int ch) { PostMessage(h, 0x0102u, (IntPtr)ch, (IntPtr)1); }
  public static void Click(IntPtr h, int x, int y) {
    long lp = (y << 16) | (x & 0xFFFF);
    PostMessage(h, 0x0200u, IntPtr.Zero, (IntPtr)lp);
    PostMessage(h, 0x0201u, (IntPtr)1, (IntPtr)lp);
    PostMessage(h, 0x0202u, IntPtr.Zero, (IntPtr)lp);
  }
}
"@
$f = [IntPtr][Int64]$Frame
$mks = [V]::FindBig($f, "MKSEmbedded")
$gd = [V]::FindBig($f, "VMware.GuestWindow")
"MKS=" + $mks + " GD=" + $gd
if ($Op -eq "cap") { "CAP=" + [V]::Render($gd, $A) }
elseif ($Op -eq "winr") { [V]::Key($mks, 0x5B, $true); Start-Sleep -Milliseconds 100; [V]::Key($mks, 0x52, $true); Start-Sleep -Milliseconds 100; [V]::Key($mks, 0x52, $false); Start-Sleep -Milliseconds 100; [V]::Key($mks, 0x5B, $false); "SENT" }
elseif ($Op -eq "click") { [V]::Click($mks, [int]$A, [int]$B); "CLICKED" }
elseif ($Op -eq "dblclick") { [V]::Click($mks, [int]$A, [int]$B); Start-Sleep -Milliseconds 60; [V]::Click($mks, [int]$A, [int]$B); "DBLCLICKED" }
elseif ($Op -eq "type") { foreach ($c in $A.ToCharArray()) { [V]::Char($mks, [int]$c); Start-Sleep -Milliseconds 30 }; "TYPED" }
elseif ($Op -eq "keys") { foreach ($p in $A.Split(",")) { if ($p.Length -gt 0) { $k = [Convert]::ToInt32($p,16); [V]::Key($mks, $k, $true); [V]::Key($mks, $k, $false); Start-Sleep -Milliseconds 150 } }; "KEYS" }
elseif ($Op -eq "vk") { $parts = $A.Split(","); for ($i=0; $i -lt $parts.Length; $i++) { if ($parts[$i].Length -gt 0) { $k = [Convert]::ToInt32($parts[$i],16); [V]::Key($mks, $k, $true); Start-Sleep -Milliseconds 120; [V]::Key($mks, $k, $false); Start-Sleep -Milliseconds 120 } }; "VK" }