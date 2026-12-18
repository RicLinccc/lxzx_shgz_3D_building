param([string]$Frame, [string]$Op, [string]$A, [string]$B)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class H {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public MOUSEINPUT mi; }
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
  public static void Move(int x, int y) {
    int sw = 2560, sh = 1600;
    int ax = (int)Math.Round(x * 65535.0 / (sw - 1));
    int ay = (int)Math.Round(y * 65535.0 / (sh - 1));
    INPUT[] a = new INPUT[1]; a[0].type = 0; a[0].mi.dx = ax; a[0].mi.dy = ay; a[0].mi.dwFlags = 0x0001 | 0x8000;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Btn(uint flag) { INPUT[] a = new INPUT[1]; a[0].type = 0; a[0].mi.dwFlags = flag; SendInput(1, a, Marshal.SizeOf(typeof(INPUT))); }
}
"@
if ($Op -eq "clickat") { [H]::Move([int]$A, [int]$B); Start-Sleep -Milliseconds 150; [H]::Btn(0x0002); Start-Sleep -Milliseconds 100; [H]::Btn(0x0004); "CLICKAT " + $A + "," + $B }
Start-Sleep -Milliseconds 400
"FG=" + [H]::GetForegroundWindow()