param([string]$Frame, [string]$Op, [string]$A, [string]$B, [string]$OutFile)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class A {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool f);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct MINPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public MOUSEINPUT mi; }
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, MINPUT[] p, int cb);
  public static void Focus(IntPtr h) {
    IntPtr fg = GetForegroundWindow(); uint p; uint tf = GetWindowThreadProcessId(fg, out p); uint tm = GetCurrentThreadId();
    AttachThreadInput(tm, tf, true); ShowWindow(h, 9); BringWindowToTop(h); SetForegroundWindow(h); AttachThreadInput(tm, tf, false);
  }
  public static void Key(ushort vk, bool down) { INPUT[] a = new INPUT[1]; a[0].type = 1; a[0].ki.wVk = vk; a[0].ki.dwFlags = down ? 0u : 2u; SendInput(1, a, Marshal.SizeOf(typeof(INPUT))); }
  public static void Move(int x, int y) { INPUT[] a = new MINPUT[1]; a[0].type = 0; a[0].mi.dx = (int)Math.Round(x*65535.0/2559.0); a[0].mi.dy = (int)Math.Round(y*65535.0/1599.0); a[0].mi.dwFlags = 0x0001|0x8000; SendInput(1, a, Marshal.SizeOf(typeof(MINPUT))); }
  public static void Btn(uint f) { MINPUT[] a = new MINPUT[1]; a[0].type = 0; a[0].mi.dwFlags = f; SendInput(1, a, Marshal.SizeOf(typeof(MINPUT))); }
}
"@
[void][A]::Focus([IntPtr][Int64]$Frame)
Start-Sleep -Milliseconds 400
$log = "FG=" + [A]::GetForegroundWindow()
if ($Op -eq "winr") { [A]::Key(0x5B,$true); Start-Sleep -Milliseconds 100; [A]::Key(0x52,$true); Start-Sleep -Milliseconds 100; [A]::Key(0x52,$false); Start-Sleep -Milliseconds 100; [A]::Key(0x5B,$false); $log += " WINR" }
elseif ($Op -eq "click") { [A]::Move([int]$A, [int]$B); Start-Sleep -Milliseconds 300; [A]::Btn(0x0002); Start-Sleep -Milliseconds 80; [A]::Btn(0x0004); $log += " CLICK" }
elseif ($Op -eq "dblclick") { [A]::Move([int]$A, [int]$B); Start-Sleep -Milliseconds 300; [A]::Btn(0x0002); Start-Sleep -Milliseconds 60; [A]::Btn(0x0004); Start-Sleep -Milliseconds 120; [A]::Btn(0x0002); Start-Sleep -Milliseconds 60; [A]::Btn(0x0004); $log += " DBL" }
Start-Sleep -Milliseconds 500
$log += " | FG2=" + [A]::GetForegroundWindow()
$log | Set-Content -Path $OutFile -Encoding UTF8