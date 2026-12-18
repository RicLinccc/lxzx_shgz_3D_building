param([string]$Frame)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class F {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr SetActiveWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
}
"@
$h = [IntPtr][Int64]$Frame
$fg = [F]::GetForegroundWindow()
$pidFg = 0
$tFg = [F]::GetWindowThreadProcessId($fg, [ref]$pidFg)
$tMe = [F]::GetCurrentThreadId()
[void][F]::AttachThreadInput($tMe, $tFg, $true)
[void][F]::ShowWindow($h, 9)
[void][F]::SetWindowPos($h, [IntPtr]::Zero, 0,0,0,0, 0x0001 -bor 0x0002 -bor 0x0040)
$ok = [F]::SetForegroundWindow($h)
[void][F]::BringWindowToTop($h)
[void][F]::SetFocus($h)
[void][F]::AttachThreadInput($tMe, $tFg, $false)
"FG_SET=" + $ok
Start-Sleep -Milliseconds 400
$now = [F]::GetForegroundWindow()
"NOW=" + $now