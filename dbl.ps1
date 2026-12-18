param([string]$X, [string]$Y)
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class M {
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public MOUSEINPUT mi; }
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  public static void Move(int x, int y) {
    int ax = (int)Math.Round(x * 65535.0 / 2559.0); int ay = (int)Math.Round(y * 65535.0 / 1599.0);
    INPUT[] a = new INPUT[1]; a[0].type = 0; a[0].mi.dx = ax; a[0].mi.dy = ay; a[0].mi.dwFlags = 0x0001 | 0x8000;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Btn(uint flag) { INPUT[] a = new INPUT[1]; a[0].type = 0; a[0].mi.dwFlags = flag; SendInput(1, a, Marshal.SizeOf(typeof(INPUT))); }
}
"@
[M]::Move([int]$X, [int]$Y)
Start-Sleep -Milliseconds 300
[M]::Btn(0x0002); Start-Sleep -Milliseconds 60; [M]::Btn(0x0004)
Start-Sleep -Milliseconds 120
[M]::Btn(0x0002); Start-Sleep -Milliseconds 60; [M]::Btn(0x0004)
"DBL " + $X + "," + $Y