Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class W {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
[W]::SetProcessDPIAware() | Out-Null
$p = Get-Process vmware -ErrorAction SilentlyContinue
foreach ($x in $p) { if ($x.MainWindowHandle -ne 0) { $r = New-Object W+RECT; [W]::GetWindowRect($x.MainWindowHandle, [ref]$r) | Out-Null; $sb = New-Object System.Text.StringBuilder 512; [W]::GetWindowText($x.MainWindowHandle, $sb, 512) | Out-Null; "VMWARE PID=$($x.Id) RECT=$($r.Left),$($r.Top),$($r.Right),$($r.Bottom) TITLE=$($sb.ToString())" } }
"SCREEN=" + [System.Windows.Forms.SystemInformation]::VirtualScreen
$fg = [W]::GetForegroundWindow(); $sb2 = New-Object System.Text.StringBuilder 512; [W]::GetWindowText($fg, $sb2, 512) | Out-Null; "FOREGROUND=" + $sb2.ToString()
Add-Type -AssemblyName System.Drawing; $g=[System.Drawing.Graphics]::FromHwnd([IntPtr]::Zero); "DPI=" + $g.DpiX; $g.Dispose()