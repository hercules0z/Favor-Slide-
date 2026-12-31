// Favor Slides as one Windows program.
//
// The app, with everything it needs, is packed inside. The first start unpacks it to
// %LOCALAPPDATA%\Favor Slides. After that it runs in the background, with an icon beside
// the clock, and opens in the browser. It is built with the C# compiler that is part of
// Windows (see app/scripts/build-exe.mjs), so it uses C# 5.

using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

[assembly: AssemblyTitle("Favor Slides")]
[assembly: AssemblyProduct("Favor Slides")]
[assembly: AssemblyDescription("Move your slides with your voice")]

static class FavorSlides
{
    static readonly string Port = Environment.GetEnvironmentVariable("FAVOR_PORT") ?? "4321";
    static readonly string Address = "http://localhost:" + Port + "/";
    static readonly string Home = Path.Combine(
        Environment.GetEnvironmentVariable("LOCALAPPDATA"), "Favor Slides");
    static readonly string Data = Path.Combine(Home, "data");
    static readonly string Log = Path.Combine(Data, "log.txt");

    [STAThread]
    static void Main(string[] args)
    {
        bool openBrowser = !args.Contains("--no-browser");
        Application.EnableVisualStyles();
        bool isFirst;
        using (new Mutex(true, "FavorSlides-" + Port, out isFirst))
        {
            if (!isFirst || IsRunning())
            {
                if (openBrowser) OpenBrowser();
                return;
            }
            try
            {
                Run(openBrowser);
            }
            catch (Exception error)
            {
                MessageBox.Show("Favor Slides could not start.\n\n" + error.Message,
                    "Favor Slides", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }
    }

    static void Run(bool openBrowser)
    {
        Process server = null;
        using (var job = new Job())
        using (var wait = new WaitWindow())
        {
            Exception problem = null;
            wait.Shown += async delegate
            {
                try
                {
                    await Task.Run(() =>
                    {
                        string folder = Unpack();
                        server = StartServer(folder, job);
                        WaitUntilRunning(server);
                    });
                }
                catch (Exception error) { problem = error; }
                wait.Close();
            };
            Application.Run(wait);
            if (problem != null) throw problem;

            using (var icon = new NotifyIcon())
            {
                icon.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                icon.Text = "Favor Slides";
                icon.ContextMenuStrip = new ContextMenuStrip();
                icon.ContextMenuStrip.Items.Add("Open Favor Slides", null, delegate { OpenBrowser(); });
                icon.ContextMenuStrip.Items.Add("Quit", null, delegate { Application.Exit(); });
                icon.DoubleClick += delegate { OpenBrowser(); };
                icon.Visible = true;
                icon.ShowBalloonTip(8000, "Favor Slides is running",
                    "Find it beside the clock to open it again or to quit.", ToolTipIcon.None);

                bool failed = false;
                var watch = new System.Windows.Forms.Timer { Interval = 2000 };
                watch.Tick += delegate
                {
                    if (!server.HasExited) return;
                    watch.Stop();
                    failed = true;
                    Application.Exit();
                };
                watch.Start();
                if (openBrowser) OpenBrowser();
                Application.Run();
                icon.Visible = false;
                if (failed) throw new Exception("It stopped by itself. Start it again.\nDetails: " + Log);
            }
        }
        // Closing the job also stops the server and everything it started.
    }

    /// Unpacks this version once, and removes the versions before it.
    static string Unpack()
    {
        var self = Assembly.GetExecutingAssembly();
        string version;
        using (var reader = new StreamReader(self.GetManifestResourceStream("version")))
            version = reader.ReadToEnd();
        string folder = Path.Combine(Home, "app-" + version);
        if (!Directory.Exists(folder))
        {
            string partial = folder + ".partial";
            if (Directory.Exists(partial)) Directory.Delete(partial, true);
            using (var zip = new ZipArchive(self.GetManifestResourceStream("payload")))
                zip.ExtractToDirectory(partial);
            // Renamed only when complete, so that a half unpacked copy is never used.
            Directory.Move(partial, folder);
        }
        foreach (string old in Directory.GetDirectories(Home, "app-*").Where(name => name != folder))
        {
            try { Directory.Delete(old, true); }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
        return folder;
    }

    static Process StartServer(string folder, Job job)
    {
        Directory.CreateDirectory(Data);
        var start = new ProcessStartInfo(Path.Combine(folder, "node.exe"),
            "\"" + Path.Combine(folder, @"app\scripts\serve.mjs") + "\" " + Port)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            WorkingDirectory = Data,
        };
        start.EnvironmentVariables["FAVOR_DATA"] = Data;
        start.EnvironmentVariables.Remove("NODE_OPTIONS");

        var server = new Process { StartInfo = start };
        var log = TextWriter.Synchronized(new StreamWriter(Log) { AutoFlush = true });
        DataReceivedEventHandler write = (sender, line) => { if (line.Data != null) log.WriteLine(line.Data); };
        server.OutputDataReceived += write;
        server.ErrorDataReceived += write;
        server.Start();
        job.Add(server);
        server.BeginOutputReadLine();
        server.BeginErrorReadLine();
        return server;
    }

    static void WaitUntilRunning(Process server)
    {
        var clock = Stopwatch.StartNew();
        while (!IsRunning())
        {
            if (server.HasExited)
                throw new Exception("Another program may be using port " + Port + ".\nDetails: " + Log);
            if (clock.Elapsed.TotalSeconds > 60)
                throw new Exception("It took too long. Restart the computer, then try again.\nDetails: " + Log);
            Thread.Sleep(200);
        }
    }

    static bool IsRunning()
    {
        try
        {
            var request = (HttpWebRequest)WebRequest.Create(Address);
            request.Timeout = 2000;
            request.Proxy = null;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
                return reader.ReadToEnd().Contains("<title>Favor Slides</title>");
        }
        catch (WebException) { return false; }
    }

    /// Chrome first, because Favor Slides is tested with it. Edge is on every Windows 10 and 11.
    static void OpenBrowser()
    {
        foreach (string browser in new[] { "chrome.exe", "msedge.exe" })
        {
            try
            {
                Process.Start(browser, Address);
                return;
            }
            catch (Win32Exception) { }
        }
        Process.Start(Address);
    }
}

/// Shown while the app starts. Only the first start takes more than a moment.
class WaitWindow : Form
{
    public WaitWindow()
    {
        Text = "Favor Slides";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        ControlBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new Size(380, 120);
        BackColor = Color.FromArgb(0x14, 0x26, 0x4A);
        ForeColor = Color.White;
        Font = new Font("Segoe UI", 11);
        Controls.Add(new Label
        {
            Text = "Getting Favor Slides ready…\nThe first time takes up to a minute.",
            Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleCenter,
        });
    }
}

/// Windows stops every program in the job when this program ends, even after a crash.
class Job : IDisposable
{
    const int ExtendedLimits = 9;
    const uint KillOnClose = 0x2000;
    readonly IntPtr handle = CreateJobObject(IntPtr.Zero, null);

    public Job()
    {
        var limits = new Limits { Flags = KillOnClose };
        if (!SetInformationJobObject(handle, ExtendedLimits, ref limits, Marshal.SizeOf(limits)))
            throw new Win32Exception();
    }

    public void Add(Process process)
    {
        if (!AssignProcessToJobObject(handle, process.Handle)) throw new Win32Exception();
    }

    public void Dispose() { CloseHandle(handle); }

    [StructLayout(LayoutKind.Sequential)]
    struct Limits
    {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr MinimumSet, MaximumSet;
        public uint ActiveProcesses;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
        public ulong Reads, Writes, Others, ReadBytes, WriteBytes, OtherBytes;
        public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
    [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")]
    static extern bool CloseHandle(IntPtr handle);
}
