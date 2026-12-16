using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PenLab {
    public sealed class MainWindow : Form {
        private const string Host = "app.penlab.example";
        private readonly WebView2 browser = new WebView2 { Dock = DockStyle.Fill };
        private static readonly string[] external = {
            "github.com", "raw.githubusercontent.com", "doi.org", "creativecommons.org",
            "norvig.com", "www.norvig.com", "riri-y.github.io", "developer.microsoft.com"
        };
        [STAThread]
        public static void Main() {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainWindow());
        }
        public MainWindow() {
            Text = "PenLab";
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            BackColor = Color.FromArgb(247,249,252);
            StartPosition = FormStartPosition.CenterScreen;
            var bounds = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(1320, bounds.Width), Math.Min(920, bounds.Height));
            MinimumSize = new Size(420, 480);
            Controls.Add(browser);
            Shown += Start;
        }
        private static void OpenExternal(string url) {
            if (!Uri.TryCreate(url, UriKind.Absolute, out var u) || u.Scheme != "https" ||
                !u.IsDefaultPort || u.UserInfo.Length != 0 || Array.IndexOf(external,u.Host)<0) return;
            try { Process.Start(new ProcessStartInfo(u.AbsoluteUri){ UseShellExecute=true }); }
            catch { MessageBox.Show("Open this link in your browser.\n" + url, "PenLab"); }
        }
        private async void Start(object sender, EventArgs e) {
            try {
                string root = Path.Combine(AppContext.BaseDirectory, "app");
                if (!File.Exists(Path.Combine(root,"index.html"))) throw new IOException("Extract the entire ZIP before opening PenLab.");
                string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PenLab","WebView2");
                var env = await CoreWebView2Environment.CreateAsync(null, data);
                if (IsDisposed) return;
                await browser.EnsureCoreWebView2Async(env);
                var view = browser.CoreWebView2;
                view.Settings.AreHostObjectsAllowed=false;
                view.Settings.IsWebMessageEnabled=false;
                view.Settings.IsStatusBarEnabled=false;
                view.Settings.IsPasswordAutosaveEnabled=false;
                view.Settings.IsGeneralAutofillEnabled=false;
                view.SetVirtualHostNameToFolderMapping(Host, root, CoreWebView2HostResourceAccessKind.DenyCors);
                view.NavigationStarting += (_,ev) => {
                    if(ev.Uri.StartsWith("https://"+Host+"/",StringComparison.OrdinalIgnoreCase)) return;
                    if(ev.Uri.StartsWith("blob:https://"+Host+"/",StringComparison.OrdinalIgnoreCase)) return;
                    ev.Cancel=true;
                    if(ev.IsUserInitiated) OpenExternal(ev.Uri);
                };
                view.NewWindowRequested += (_,ev) => { ev.Handled=true; if(ev.IsUserInitiated) OpenExternal(ev.Uri); };
                view.PermissionRequested += (_,ev) => ev.State=CoreWebView2PermissionState.Deny;
                view.Navigate("https://"+Host+"/index.html");
            } catch(Exception ex) {
                if(IsDisposed) return;
                MessageBox.Show("PenLab could not start. Extract all files and check Microsoft Edge WebView2 Runtime.\n请完整解压文件，并检查 WebView2 运行时。\n\n"+ex.Message,"PenLab",MessageBoxButtons.OK,MessageBoxIcon.Error);
                Close();
            }
        }
    }
}
