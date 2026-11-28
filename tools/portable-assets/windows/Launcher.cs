using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class Launcher
{
    [STAThread]
    private static void Main()
    {
        try
        {
            string script = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "My3DLibrary-Portable", "Start.vbs");
            if (!File.Exists(script))
                throw new FileNotFoundException("Extract the entire ZIP before launching.", script);

            var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "wscript.exe"), "\"" + script + "\"");
            start.UseShellExecute = false;
            Process.Start(start);
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Warhammer Workbench", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
