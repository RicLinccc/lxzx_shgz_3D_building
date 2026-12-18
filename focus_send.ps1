param([string]$Frame, [string]$Op, [string]$A)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class H {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr h);
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public KEYBDINPUT ki; }
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr c, string cls, string t);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  public static void FocusWindow(IntPtr h) {
    IntPtr fg = GetForegroundWindow(); uint p; uint tf = GetWindowThreadProcessId(fg, out p); uint tm = GetCurrentThreadId();
    AttachThreadInput(tm, tf, true); ShowWindow(h, 9); SetForegroundWindow(h); SetFocus(h); AttachThreadInput(tm, tf, false);
  }
  public static void Key(ushort vk, bool down) {
    INPUT[] a = new INPUT[1]; a[0].type = 1; a[0].ki.wVk = vk; a[0].ki.dwFlags = down ? 0u : 2u;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
}
"@
$h = [IntPtr][Int64]$Frame
[H]::FocusWindow($h)
Start-Sleep -Milliseconds 500
"FG_BEFORE=" + [H]::GetForegroundWindow()
if ($Op -eq "combo") { foreach ($v in $A.Split(",")) { [H]::Key([uint16][Convert]::ToInt32($v,16), $true); Start-Sleep -Milliseconds 80 }; $arr = $A.Split(","); for ($i=$arr.Length-1; $i -ge 0; $i--) { [H]::Key([uint16][Convert]::ToInt32($arr[$i],16), $false); Start-Sleep -Milliseconds 80 } }
Start-Sleep -Milliseconds 600
"FG_AFTER=" + [H]::GetForegroundWindow()