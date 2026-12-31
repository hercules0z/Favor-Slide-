// Controls the PowerPoint that is open on this laptop, so animations and videos are kept.
//
// The app starts this program and talks to it in lines of JSON: requests come in on
// standard input, answers and changes go out on standard output. It opens no network
// port, and it ends when the app does. It is built with the C# compiler that is part
// of Windows, so it uses C# 5.

using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

static class FavorPowerPoint
{
    const int Running = 1, Black = 3, Done = 5;
    const int PollMs = 250;
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static TextWriter output;
    static string lastState = "";

    [STAThread]
    static void Main()
    {
        var utf8 = new UTF8Encoding(false);
        output = new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
        var input = new StreamReader(Console.OpenStandardInput(), utf8);
        var lines = new BlockingCollection<string>();
        var reader = new Thread(() =>
        {
            string line;
            while ((line = input.ReadLine()) != null) lines.Add(line);
            lines.CompleteAdding();
        });
        reader.IsBackground = true;
        reader.Start();

        while (!lines.IsCompleted)
        {
            string line;
            if (lines.TryTake(out line, PollMs)) Answer(line);
            ReportState();
        }
    }

    static void Answer(string line)
    {
        var request = Json.Deserialize<Dictionary<string, object>>(line);
        var answer = new Dictionary<string, object> { { "id", request["id"] } };
        try
        {
            answer["result"] = Patiently(() => Handle(request));
        }
        catch (Exception error)
        {
            answer["error"] = error.Message;
        }
        output.WriteLine(Json.Serialize(answer));
    }

    /// PowerPoint refuses calls while it is busy, for example during a dialog.
    static T Patiently<T>(Func<T> work)
    {
        const int Rejected = unchecked((int)0x80010001), RetryLater = unchecked((int)0x8001010A);
        for (int tries = 0; ; tries++)
        {
            try { return work(); }
            catch (COMException error)
            {
                if (tries >= 15 || (error.ErrorCode != Rejected && error.ErrorCode != RetryLater)) throw;
                Thread.Sleep(100);
            }
        }
    }

    static object Handle(Dictionary<string, object> request)
    {
        switch ((string)request["do"])
        {
            case "start": return Start();
            case "slides": return ReadSlides();
            case "picture": return SavePicture((int)request["slide"], (string)request["file"]);
            case "end": return End();
            default:
                return Run((string)request["do"], request.ContainsKey("slide") ? (int)request["slide"] : 0);
        }
    }

    static dynamic FindPowerPoint()
    {
        try { return Marshal.GetActiveObject("PowerPoint.Application"); }
        catch (COMException) { return null; }
    }

    static dynamic FindShow()
    {
        dynamic app = FindPowerPoint();
        return app == null || app.SlideShowWindows.Count == 0 ? null : app.SlideShowWindows.Item(1);
    }

    static dynamic FindPresentation()
    {
        dynamic show = FindShow();
        if (show != null) return show.Presentation;
        dynamic app = FindPowerPoint();
        // A file in Protected View has no window here until the user enables editing.
        return app == null || app.Windows.Count == 0 ? null : app.ActivePresentation;
    }

    static dynamic NeedPresentation()
    {
        dynamic presentation = FindPresentation();
        if (presentation == null) throw new Exception("Open your presentation in PowerPoint first.");
        return presentation;
    }

    static int CurrentSlide(dynamic show)
    {
        // After the last slide PowerPoint shows an end screen, which is not a slide.
        return (int)show.View.State == Done
            ? (int)show.Presentation.Slides.Count
            : (int)show.View.Slide.SlideIndex;
    }

    static void ReportState()
    {
        Dictionary<string, object> state;
        try { state = Patiently(() => ReadState()); }
        // PowerPoint was closing, or the slide was changing. The next look will tell.
        catch (Exception) { return; }
        string text = Json.Serialize(state);
        if (text == lastState) return;
        lastState = text;
        output.WriteLine(text);
    }

    static Dictionary<string, object> ReadState()
    {
        var state = new Dictionary<string, object>();
        dynamic show = FindShow();
        dynamic presentation = FindPresentation();
        state["status"] = show != null ? "showing"
            : presentation != null ? "ready"
            : FindPowerPoint() != null ? "no-presentation" : "no-powerpoint";
        if (presentation != null)
        {
            state["name"] = Path.GetFileNameWithoutExtension((string)presentation.Name);
            state["total"] = (int)presentation.Slides.Count;
        }
        if (show != null)
        {
            state["slide"] = CurrentSlide(show);
            state["black"] = (int)show.View.State == Black;
        }
        return state;
    }

    static object Start()
    {
        dynamic presentation = NeedPresentation();
        if (FindShow() == null)
        {
            // Our own presenter view replaces PowerPoint's. The user's file keeps its settings.
            dynamic settings = presentation.SlideShowSettings;
            int saved = (int)presentation.Saved, presenterView = (int)settings.ShowPresenterView;
            settings.ShowPresenterView = 0;
            settings.Run();
            dynamic show = FindShow();
            if (show != null && CurrentSlide(show) != FirstShown(show)) show.View.GotoSlide(FirstShown(show));
            settings.ShowPresenterView = presenterView;
            presentation.Saved = saved;
        }
        return true;
    }

    static object End()
    {
        dynamic show = FindShow();
        if (show != null) show.View.Exit();
        return true;
    }

    static object Run(string command, int number)
    {
        dynamic show = FindShow();
        if (show == null) return Outcome(false, "The show is not running in PowerPoint");
        dynamic view = show.View;
        int total = (int)show.Presentation.Slides.Count;
        int before = CurrentSlide(show);
        bool black = (int)view.State == Black;

        switch (command)
        {
            case "black":
                if (black) return Outcome(false, "The screen is already black");
                view.State = Black;
                return Outcome(true, "Screen is black");
            case "resume":
                if (!black) return Outcome(false, "The slide is already showing");
                view.State = Running;
                return Outcome(true, "Back on slide " + before);
            case "next":
                if ((int)view.State == Done || IsAtEnd(show, before))
                    return Outcome(false, "This is the last slide");
                if (black) view.State = Running;
                view.Next();
                break;
            case "back":
                if (before == FirstShown(show) && (int)view.State != Done && (int)view.GetClickIndex() <= 0)
                    return Outcome(false, "This is the first slide");
                if (black) view.State = Running;
                view.Previous();
                break;
            case "first":
                view.GotoSlide(FirstShown(show));
                break;
            case "last":
                view.GotoSlide(LastShown(show));
                break;
            case "goto":
                if (number < 1 || number > total) return Outcome(false, "There is no slide " + number);
                view.GotoSlide(number);
                break;
            default:
                return Outcome(false, "PowerPoint cannot do that");
        }

        int after = CurrentSlide(show);
        if (after != before || black) return Outcome(true, "Moved to slide " + after);
        if (command == "next") return Outcome(true, "Next step on slide " + after);
        if (command == "back") return Outcome(true, "Back one step on slide " + after);
        return Outcome(true, "Started slide " + after + " again");
    }

    static bool IsAtEnd(dynamic show, int slide)
    {
        return slide >= LastShown(show) && (int)show.View.GetClickIndex() >= (int)show.View.GetClickCount();
    }

    static int FirstShown(dynamic show)
    {
        int total = (int)show.Presentation.Slides.Count;
        for (int i = 1; i <= total; i++) if (!IsHidden(show.Presentation, i)) return i;
        return 1;
    }

    static int LastShown(dynamic show)
    {
        int total = (int)show.Presentation.Slides.Count;
        for (int i = total; i >= 1; i--) if (!IsHidden(show.Presentation, i)) return i;
        return total;
    }

    static bool IsHidden(dynamic presentation, int slide)
    {
        return (int)presentation.Slides.Item(slide).SlideShowTransition.Hidden != 0;
    }

    static object Outcome(bool changed, string message)
    {
        return new Dictionary<string, object> { { "changed", changed }, { "message", message } };
    }

    /// Words and notes of every slide, for topic search and for the presenter.
    static object ReadSlides()
    {
        dynamic presentation = NeedPresentation();
        var slides = new List<object>();
        int total = (int)presentation.Slides.Count;
        for (int i = 1; i <= total; i++)
        {
            dynamic slide = presentation.Slides.Item(i);
            string title = (int)slide.Shapes.HasTitle != 0 ? TextOf(slide.Shapes.Title) : "";
            var text = new StringBuilder();
            foreach (dynamic shape in slide.Shapes) text.Append(TextOf(shape)).Append(' ');
            string notes = "";
            foreach (dynamic shape in slide.NotesPage.Shapes)
            {
                const int Placeholder = 14, Body = 2;
                if ((int)shape.Type == Placeholder && (int)shape.PlaceholderFormat.Type == Body) notes = TextOf(shape);
            }
            slides.Add(new Dictionary<string, object> { { "title", title }, { "text", text.ToString() }, { "notes", notes } });
        }
        return slides;
    }

    static string TextOf(dynamic shape)
    {
        if ((int)shape.HasTextFrame == 0) return "";
        // PowerPoint marks new lines with these two characters.
        return ((string)shape.TextFrame.TextRange.Text).Replace('\r', '\n').Replace('\v', '\n').Trim();
    }

    static object SavePicture(int slide, string file)
    {
        dynamic presentation = NeedPresentation();
        double ratio = (double)presentation.PageSetup.SlideHeight / (double)presentation.PageSetup.SlideWidth;
        presentation.Slides.Item(slide).Export(Path.GetFullPath(file), "PNG", 1280, (int)Math.Round(1280 * ratio));
        return true;
    }
}
