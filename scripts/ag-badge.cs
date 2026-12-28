using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;

[ComImport, Guid("ea1afb91-9e28-4b86-90e9-9e9f8a5eefaf"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface ITaskbarList3 {
  void HrInit(); void AddTab(IntPtr h); void DeleteTab(IntPtr h); void ActivateTab(IntPtr h); void SetActiveAlt(IntPtr h);
  void MarkFullscreenWindow(IntPtr h, [MarshalAs(UnmanagedType.Bool)] bool f);
  void SetProgressValue(IntPtr h, UInt64 c, UInt64 t); void SetProgressState(IntPtr h, int s);
  void RegisterTab(IntPtr hT, IntPtr hM); void UnregisterTab(IntPtr hT); void SetTabOrder(IntPtr hT, IntPtr hB);
  void SetTabActive(IntPtr hT, IntPtr hM, uint f); void ThumbBarAddButtons(IntPtr h, uint c, IntPtr p);
  void ThumbBarUpdateButtons(IntPtr h, uint c, IntPtr p); void ThumbBarSetImageList(IntPtr h, IntPtr l);
  void SetOverlayIcon(IntPtr h, IntPtr hIcon, [MarshalAs(UnmanagedType.LPWStr)] string desc);
}

[ComImport, Guid("56fdf344-fd6d-11d0-958a-006097c9a090"), ClassInterface(ClassInterfaceType.None)]
public class TaskbarList {}

class Program {
  [DllImport("user32.dll", CharSet = CharSet.Auto)]
  static extern IntPtr LoadImage(IntPtr hInst, string lpszName, uint uType, int cx, int cy, uint fuLoad);
  [DllImport("user32.dll")]
  static extern bool DestroyIcon(IntPtr hIcon);

  [STAThread]
  static int Main(string[] args) {
    try {
      int count = 0;
      if (args.Length > 0) int.TryParse(args[0], out count);
      string baseDir = AppDomain.CurrentDomain.BaseDirectory;
      string icoPath = "";
      if (count > 0) {
        string name = count >= 10 ? "dot-9p.ico" : ("dot-" + count + ".ico");
        icoPath = Path.Combine(baseDir, "done-icons", name);
        if (!File.Exists(icoPath)) icoPath = Path.Combine(baseDir, "done-dot.ico");
      }

      var tb = (ITaskbarList3)new TaskbarList();
      tb.HrInit();
      IntPtr hIcon = IntPtr.Zero;
      if (count > 0 && File.Exists(icoPath)) {
        hIcon = LoadImage(IntPtr.Zero, icoPath, 1, 32, 32, 0x0010);
      }

      int touched = 0;
      foreach (var p in Process.GetProcessesByName("Antigravity")) {
        if (p.MainWindowHandle == IntPtr.Zero) continue;
        if (count > 0 && hIcon != IntPtr.Zero) {
          tb.SetOverlayIcon(p.MainWindowHandle, hIcon, count + " 个已完成对话");
        } else {
          tb.SetOverlayIcon(p.MainWindowHandle, IntPtr.Zero, null);
        }
        touched++;
      }
      if (hIcon != IntPtr.Zero) DestroyIcon(hIcon);
      Console.WriteLine("OK count=" + count + " touched=" + touched);
      return 0;
    } catch (Exception ex) {
      Console.Error.WriteLine(ex.Message);
      return 1;
    }
  }
}
