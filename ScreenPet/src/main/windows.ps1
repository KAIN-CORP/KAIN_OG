param(
  [Parameter(Mandatory=$true)][string]$Action,
  [string]$Text = "",
  [int]$Backspaces = 0,
  [int]$X = 0,
  [int]$Y = 0,
  [int]$Delta = 0
)

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;

public class ScreenPetWin32 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  public static extern bool SetCursorPos(int X, int Y);

  [DllImport("user32.dll")]
  public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);
}
"@

if ($Action -eq "active") {
  $hwnd = [ScreenPetWin32]::GetForegroundWindow()
  $sb = New-Object System.Text.StringBuilder 512
  [void][ScreenPetWin32]::GetWindowText($hwnd, $sb, 512)
  [uint32]$procId = 0
  [void][ScreenPetWin32]::GetWindowThreadProcessId($hwnd, [ref]$procId)
  $procName = ""
  if ($procId -gt 0) {
    try { $procName = (Get-Process -Id $procId -ErrorAction Stop).ProcessName } catch {}
  }
  $rect = New-Object ScreenPetWin32+RECT
  [void][ScreenPetWin32]::GetWindowRect($hwnd, [ref]$rect)
  $obj = @{
    title = $sb.ToString()
    processName = $procName
    x = $rect.Left
    y = $rect.Top
    width = [Math]::Max(0, $rect.Right - $rect.Left)
    height = [Math]::Max(0, $rect.Bottom - $rect.Top)
  }
  $obj | ConvertTo-Json -Compress
}
elseif ($Action -eq "replace") {
  Add-Type -AssemblyName System.Windows.Forms
  if ($Backspaces -gt 0) {
    $bs = "{BACKSPACE}" * [Math]::Min($Backspaces, 120)
    [System.Windows.Forms.SendKeys]::SendWait($bs)
  }
  if ($Text.Length -gt 0) {
    $escaped = $Text -replace '([+^%~(){}\[\]])', '{$1}'
    [System.Windows.Forms.SendKeys]::SendWait($escaped)
  }
  '{"ok":true}'
}
elseif ($Action -eq "move") {
  [void][ScreenPetWin32]::SetCursorPos($X, $Y)
  '{"ok":true}'
}
elseif ($Action -eq "click") {
  [void][ScreenPetWin32]::SetCursorPos($X, $Y)
  Start-Sleep -Milliseconds 40
  [ScreenPetWin32]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
  [ScreenPetWin32]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  '{"ok":true}'
}
elseif ($Action -eq "scroll") {
  [ScreenPetWin32]::mouse_event(0x0800, 0, 0, $Delta, [UIntPtr]::Zero)
  '{"ok":true}'
}
