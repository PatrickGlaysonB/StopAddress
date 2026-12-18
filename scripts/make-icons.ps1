$code = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

namespace StopAddressIcons
{
public static class IconMaker
{
    public static void Make(int size, string path, bool round)
    {
        var bmp = new Bitmap(size, size);
        var g = Graphics.FromImage(bmp);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.InterpolationMode = InterpolationMode.HighQualityBicubic;
        g.Clear(Color.FromArgb(10, 10, 12));

        // мягкое фиолетовое свечение — радиальный градиент из наложенных эллипсов
        // (избегает PathGradientBrush: его API различается между сборками System.Drawing)
        float s = size;
        float cx = s * 0.5f, cy = s * 0.5f, rw = s * 0.34f, rh = s * 0.34f;
        int steps = 14;
        for (int i = steps; i >= 1; i--)
        {
            float f = i / (float)steps;
            int alpha = (int)(190f * (1f - f) * (1f - f));
            if (alpha <= 0) { continue; }
            float er = rw * f;
            using (var br = new SolidBrush(Color.FromArgb(alpha, 139, 108, 246)))
            {
                g.FillEllipse(br, new RectangleF(cx - er, cy - er, 2 * er, 2 * er));
            }
        }

        // подложка
        float pad = s * 0.30f;
        var sq = new RectangleF(pad, pad, s - 2 * pad, s - 2 * pad);
        float r = s * 0.16f;

        using (var slab = new GraphicsPath())
        {
            slab.AddArc(sq.X, sq.Y, 2 * r, 2 * r, 180, 90);
            slab.AddArc(sq.Right - 2 * r, sq.Y, 2 * r, 2 * r, 270, 90);
            slab.AddArc(sq.Right - 2 * r, sq.Bottom - 2 * r, 2 * r, 2 * r, 0, 90);
            slab.AddArc(sq.X, sq.Bottom - 2 * r, 2 * r, 2 * r, 90, 90);
            slab.CloseFigure();

            using (var fill = new LinearGradientBrush(sq,
                Color.FromArgb(150, 255, 255, 255), Color.FromArgb(40, 255, 255, 255), 45f))
            {
                g.FillPath(fill, slab);
            }
            using (var border = new Pen(Color.FromArgb(200, 255, 255, 255), Math.Max(1f, s * 0.01f)))
            {
                g.DrawPath(border, slab);
            }
        }

        // щит: знак «защиты адресов» — контур + галочка внутри
        float w = sq.Width, h = sq.Height;
        PointF T  = new PointF(sq.X + w * 0.50f, sq.Y + h * 0.14f);
        PointF TL = new PointF(sq.X + w * 0.24f, sq.Y + h * 0.24f);
        PointF BL = new PointF(sq.X + w * 0.24f, sq.Y + h * 0.56f);
        PointF B  = new PointF(sq.X + w * 0.50f, sq.Y + h * 0.82f);
        PointF BR = new PointF(sq.X + w * 0.76f, sq.Y + h * 0.56f);
        PointF TR = new PointF(sq.X + w * 0.76f, sq.Y + h * 0.24f);
        using (var shd = new GraphicsPath())
        {
            shd.AddLine(T, TL);
            shd.AddLine(TL, BL);
            shd.AddLine(BL, B);
            shd.AddLine(B, BR);
            shd.AddLine(BR, TR);
            shd.AddLine(TR, T);
            using (var pen = new Pen(Color.FromArgb(255, 245, 245, 247), Math.Max(1f, s * 0.035f)))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                pen.LineJoin = LineJoin.Round;
                g.DrawPath(pen, shd);
            }
        }
        // галочка внутри щита
        var p1 = new PointF(sq.X + w * 0.38f, sq.Y + h * 0.42f);
        var p2 = new PointF(sq.X + w * 0.46f, sq.Y + h * 0.52f);
        var p3 = new PointF(sq.X + w * 0.63f, sq.Y + h * 0.30f);
        using (var chk = new GraphicsPath())
        {
            chk.AddLine(p1, p2);
            chk.AddLine(p2, p3);
            using (var pen = new Pen(Color.FromArgb(255, 245, 245, 247), Math.Max(1f, s * 0.04f)))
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
}
'@

# Компilierуем с классическим System.Drawing (GAC .NET Framework), чтобы GDI+ работал.
$sd = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Drawing.dll'
if (-not (Test-Path $sd)) { $sd = 'C:\Windows\Microsoft.NET\Framework\v4.0.30319\System.Drawing.dll' }
$asm = Add-Type -TypeDefinition $code -ReferencedAssemblies $sd -PassThru

$dir = 'public'
New-Item -ItemType Directory -Force $dir | Out-Null
[StopAddressIcons.IconMaker]::Make(16,  "$dir\favicon-16x16.png", $false)
[StopAddressIcons.IconMaker]::Make(32,  "$dir\favicon-32x32.png", $false)
[StopAddressIcons.IconMaker]::Make(180, "$dir\apple-touch-icon.png", $false)
[StopAddressIcons.IconMaker]::Make(192, "$dir\icon-192.png", $true)
[StopAddressIcons.IconMaker]::Make(512, "$dir\icon-512.png", $true)
