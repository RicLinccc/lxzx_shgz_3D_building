param([string]$Op, [string]$A, [string]$B)
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class S {
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] public struct MINPUT { [FieldOffset(0)] public uint type; [FieldOffset(4)] public MOUSEINPUT mi; }
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, INPUT[] p, int cb);
  [DllImport("user32.dll", SetLastError=true)] public static extern uint SendInput(uint n, MINPUT[] p, int cb);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  public static void Key(ushort vk, bool down) {
    INPUT[] a = new INPUT[1]; a[0].type = 1; a[0].ki.wVk = vk; a[0].ki.dwFlags = down ? 0u : 2u; a[0].ki.time = 0;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Uni(char c, bool down) {
    INPUT[] a = new INPUT[1]; a[0].type = 1; a[0].ki.wVk = 0; a[0].ki.wScan = c; a[0].ki.dwFlags = 4u | (down ? 0u : 2u); a[0].ki.time = 0;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
  }
  public static void Mouse(int dx, int dy, uint flags) {
    MINPUT[] a = new MINPUT[1]; a[0].type = 0; a[0].mi.dx = dx; a[0].mi.dy = dy; a[0].mi.dwFlags = flags; a[0].mi.time = 0;
    SendInput(1, a, Marshal.SizeOf(typeof(MINPUT)));
  }
}
"@
if ($Op -eq "key") { $vk = [Convert]::ToInt32($A,16); [S]::Key([uint16]$vk, $true); Start-Sleep -Milliseconds 60; [S]::Key([uint16]$vk, $false); "KEY " + $A }
elseif ($Op -eq "combo") { $vks = $A.Split(",") | ForEach-Object { [uint16][Convert]::ToInt32($_,16) }; foreach ($v in $vks) { [S]::Key($v, $true); Start-Sleep -Milliseconds 60 }; for ($i=$vks.Length-1; $i -ge 0; $i--) { [S]::Key($vks[$i], $false); Start-Sleep -Milliseconds 60 }; "COMBO" }
elseif ($Op -eq "text") { foreach ($c in $A.ToCharArray()) { [S]::Uni($c, $true); Start-Sleep -Milliseconds 15; [S]::Uni($c, $false); Start-Sleep -Milliseconds 15 }; "TEXT" }
elseif ($Op -eq "click") { [S]::Mouse([int]$A, [int]$B, 0x0001 -bor 0x8000); Start-Sleep -Milliseconds 200; [S]::Mouse([int]$A, [int]$B, 0x0002); Start-Sleep -Milliseconds 80; [S]::Mouse([int]$A, [int]$B, 0x0004); "CLICK" }