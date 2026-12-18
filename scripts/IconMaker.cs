using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public static class IconMaker
{
    public static void Main(string[] args)
    {
        Make(16, "public/favicon-16x16.png", false);
        Make(32, "public/favicon-32x32.png", false);
        Make(180, "public/apple-touch-icon.png", true);
        Make(192, "public/icon-192.png", false);
        Make(512, "public/icon-512.png", false);
    }

    public static void Make(int size, string path, bool round)
    {
        var bmp = new Bitmap(size, size);
        var g = Graphics.FromImage(bmp);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.Clear(Color.FromArgb(10, 10, 12));

        float s = size;
        // мягкое фиолетовое свечение
        var glowBrush = new SolidBrush(Color.FromArgb(140, 139, 108, 246));
        g.FillEllipse(glowBrush, s * 0.18f, s * 0.18f, s * 0.64f, s * 0.64f);
        glowBrush.Dispose();

        float pad = s * 0.30f;
        var sq = new RectangleF(pad, pad, s - 2 * pad, s - 2 * pad);
        float r = s * 0.16f;

        using (var path2 = new GraphicsPath())
        {
            path2.AddArc(sq.X, sq.Y, 2 * r, 2 * r, 180, 90);
            path2.AddArc(sq.Right - 2 * r, sq.Y, 2 * r, 2 * r, 270, 90);
            path2.AddArc(sq.Right - 2 * r, sq.Bottom - 2 * r, 2 * r, 2 * r, 0, 90);
            path2.AddArc(sq.X, sq.Bottom - 2 * r, 2 * r, 2 * r, 90, 90);
            path2.CloseFigure();

            using (var fill = new LinearGradientBrush(sq,
                Color.FromArgb(255, 255, 255, 150), Color.FromArgb(255, 255, 255, 40), 45f))
            {
                g.FillPath(fill, path2);
            }
            using (var border = new Pen(Color.FromArgb(200, 255, 255, 255), Math.Max(1f, s * 0.01f)))
            {
                g.DrawPath(border, path2);
            }
        }

        var p1 = new PointF(sq.X + sq.Width * 0.27f, sq.Y + sq.Height * 0.56f);
        var p2 = new PointF(sq.X + sq.Width * 0.44f, sq.Y + sq.Height * 0.72f);
        var p3 = new PointF(sq.X + sq.Width * 0.74f, sq.Y + sq.Height * 0.34f);
        using (var chk = new GraphicsPath())
        {
            chk.AddLine(p1, p2);
            chk.AddLine(p2, p3);
            using (var pen = new Pen(Color.FromArgb(255, 245, 245, 247), s * 0.055f))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                pen.LineJoin = LineJoin.Round;
                g.DrawPath(pen, chk);
            }
        }

        g.Dispose();
        bmp.Save(path, ImageFormat.Png);
        bmp.Dispose();
        Console.WriteLine("created " + path);
    }
}
