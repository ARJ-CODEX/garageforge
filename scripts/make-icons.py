#!/usr/bin/env python3
"""GarageForge icon generator. Copyright (c) A.R.J.
Flat 2D mark: glossy-black squircle frame (fully inside the circular
launcher mask), gold garage arch with door slats, red car front with
gold headlights. No white anywhere; transparent outside the frame."""
from PIL import Image, ImageDraw, ImageFilter
import os

ROOT = os.path.join(os.path.dirname(__file__), "..")
SS = 2            # supersample factor
N = 1024 * SS

BLACK_TOP = (34, 34, 44, 255)
BLACK_BOT = (8, 8, 12, 255)
PANEL = (18, 18, 24, 255)
GOLD = (245, 197, 66, 255)
GOLD_DARK = (196, 138, 20, 255)
GOLD_LIGHT = (255, 224, 138, 255)
RED = (224, 30, 38, 255)
RED_DARK = (150, 12, 20, 255)
GLASS = (24, 28, 40, 255)

def s(v): return v * SS
def box(x0,y0,x1,y1): return [s(x0),s(y0),s(x1),s(y1)]

def vertical_gradient(size, top, bot):
    img = Image.new("RGBA", (1, size))
    for y in range(size):
        t = y / max(1, size-1)
        img.putpixel((0,y), tuple(int(top[i]+(bot[i]-top[i])*t) for i in range(4)))
    return img.resize((size, size))

def draw_icon(maskable=False):
    img = Image.new("RGBA", (N, N), (0,0,0,0))
    d = ImageDraw.Draw(img, "RGBA")
    # Frame: inset squircle, entirely inside inscribed circle (r=512)
    inset = 150 if maskable else 92
    radius = 300 if maskable else 262
    frame_mask = Image.new("L", (N,N), 0)
    ImageDraw.Draw(frame_mask).rounded_rectangle(box(inset,inset,1024-inset,1024-inset), radius=s(radius), fill=255)
    grad = vertical_gradient(N, BLACK_TOP, BLACK_BOT)
    img.paste(grad, (0,0), frame_mask)
    d = ImageDraw.Draw(img, "RGBA")
    # Gloss sweep (pale gold, never white), clipped to frame
    gloss = Image.new("RGBA", (N,N), (0,0,0,0))
    gd = ImageDraw.Draw(gloss)
    gd.polygon([(s(180),s(1024)),(s(560),s(0)),(s(760),s(0)),(s(380),s(1024))], fill=(255,214,110,26))
    gloss.putalpha(Image.composite(gloss.split()[3], Image.new("L",(N,N),0), frame_mask))
    img.alpha_composite(gloss)
    d = ImageDraw.Draw(img, "RGBA")
    # Gold inner border
    b = inset + 26
    d.rounded_rectangle(box(b,b,1024-b,1024-b), radius=s(radius-26), outline=GOLD_DARK, width=s(10))

    # Garage arch: gold outline, dark panel, horizontal door slats
    ax0, ay0, ax1, ay1 = 262, 210, 762, 820
    arch_mask = Image.new("L", (N,N), 0)
    ad = ImageDraw.Draw(arch_mask)
    ad.pieslice(box(ax0, ay0, ax1, ay0+(ax1-ax0)), 180, 360, fill=255)
    ad.rectangle(box(ax0, ay0+(ax1-ax0)//2, ax1, ay1), fill=255)
    panel = Image.new("RGBA", (N,N), PANEL)
    img.paste(panel, (0,0), arch_mask)
    d = ImageDraw.Draw(img, "RGBA")
    # door slats in upper half (door partly open above the car)
    slat_clip = Image.new("L", (N,N), 0)
    ImageDraw.Draw(slat_clip).rectangle(box(ax0, ay0, ax1, 470), fill=255)
    slats = Image.new("RGBA", (N,N), (0,0,0,0))
    sd = ImageDraw.Draw(slats)
    for i, y in enumerate(range(300, 475, 44)):
        sd.line([(s(ax0+18), s(y)), (s(ax1-18), s(y))], fill=(120, 88, 26, 255), width=s(9))
    slats.putalpha(Image.composite(slats.split()[3], Image.new("L",(N,N),0),
                   Image.composite(arch_mask, Image.new("L",(N,N),0), slat_clip)))
    img.alpha_composite(slats)
    d = ImageDraw.Draw(img, "RGBA")
    # arch outline: arc + sides
    d.arc(box(ax0, ay0, ax1, ay0+(ax1-ax0)), 180, 360, fill=GOLD, width=s(26))
    d.line([(s(ax0), s(ay0+(ax1-ax0)//2)), (s(ax0), s(ay1))], fill=GOLD, width=s(26))
    d.line([(s(ax1), s(ay0+(ax1-ax0)//2)), (s(ax1), s(ay1))], fill=GOLD, width=s(26))
    d.line([(s(ax0-6), s(ay1)), (s(ax1+6), s(ay1))], fill=GOLD, width=s(20))
    # gold keystone dot at arch crown
    d.ellipse(box(512-26, 196, 512+26, 248), fill=RED, outline=GOLD, width=s(8))

    # Red car front silhouette
    # cabin
    d.rounded_rectangle(box(368, 500, 656, 640), radius=s(64), fill=RED_DARK)
    d.rounded_rectangle(box(392, 522, 632, 618), radius=s(44), fill=GLASS)
    d.line([(s(512), s(522)), (s(512), s(618))], fill=RED_DARK, width=s(14))
    # body
    d.rounded_rectangle(box(308, 606, 716, 762), radius=s(58), fill=RED)
    d.rounded_rectangle(box(308, 606, 716, 668), radius=s(30), fill=(240, 62, 66, 255))
    # grille
    d.rounded_rectangle(box(452, 676, 572, 724), radius=s(20), fill=(16,16,20,255), outline=GOLD_DARK, width=s(6))
    for x in (482, 512, 542):
        d.line([(s(x), s(684)), (s(x), s(716))], fill=GOLD, width=s(8))
    # headlights: shiny gold
    for cx in (372, 652):
        d.ellipse(box(cx-40, 648, cx+40, 728), fill=GOLD_LIGHT, outline=GOLD_DARK, width=s(8))
        d.ellipse(box(cx-16, 664, cx+16, 696), fill=GOLD)
    # bumper line + wheels with gold hubs
    d.line([(s(330), s(742)), (s(694), s(742))], fill=RED_DARK, width=s(12))
    for cx in (368, 656):
        d.ellipse(box(cx-46, 724, cx+46, 816), fill=(10,10,14,255), outline=GOLD_DARK, width=s(9))
        d.ellipse(box(cx-17, 753, cx+17, 787), fill=GOLD)
    return img.resize((1024,1024), Image.LANCZOS)

def save(img, name, size):
    img.resize((size,size), Image.LANCZOS).save(os.path.join(ROOT, name))
    print(name, size)

icon = draw_icon()
maskable = draw_icon(maskable=True)
save(icon, "icon-1024.png", 1024)
save(icon, "icon-512.png", 512)
save(icon, "icon-192.png", 192)
save(maskable, "icon-maskable-512.png", 512)
save(icon, "apple-touch-icon.png", 180)
icon.resize((256,256), Image.LANCZOS).save(os.path.join(ROOT,"favicon.ico"),
    sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
print("favicon.ico")
# Android mipmap densities
for folder, size in [("mipmap-mdpi",48),("mipmap-hdpi",72),("mipmap-xhdpi",96),
                     ("mipmap-xxhdpi",144),("mipmap-xxxhdpi",192)]:
    path = os.path.join(ROOT, "android/res", folder)
    os.makedirs(path, exist_ok=True)
    icon.resize((size,size), Image.LANCZOS).save(os.path.join(path,"ic_launcher.png"))
    icon.resize((size,size), Image.LANCZOS).save(os.path.join(path,"ic_launcher_round.png"))
    maskable.resize((size*2,size*2), Image.LANCZOS).save(os.path.join(path,"ic_launcher_foreground.png"))
print("android mipmaps")

# ---- framing proof: masks + small sizes on dark backdrop ----
def masked(img, shape, size=300):
    im = img.resize((size,size), Image.LANCZOS)
    m = Image.new("L",(size,size),0); md = ImageDraw.Draw(m)
    if shape=="circle": md.ellipse([0,0,size,size],fill=255)
    elif shape=="squircle": md.rounded_rectangle([0,0,size,size],radius=int(size*0.36),fill=255)
    else: md.rounded_rectangle([0,0,size,size],radius=int(size*0.22),fill=255)
    out = Image.new("RGBA",(size,size),(0,0,0,0)); out.paste(im,(0,0),m); return out

W,H = 1400, 760
proof = Image.new("RGBA",(W,H),(24,24,30,255))
pd = ImageDraw.Draw(proof)
for i,(shape,label) in enumerate([("circle","Circle mask"),("squircle","Squircle mask"),("rounded","Rounded-square mask")]):
    x = 60 + i*360
    proof.alpha_composite(masked(icon, shape, 300), (x, 50))
    pd.text((x+70, 368), label, fill=GOLD_LIGHT)
# unmasked (transparent shown on backdrop)
proof.alpha_composite(icon.resize((300,300), Image.LANCZOS), (1140-40, 50))
pd.text((1170, 368), "Unmasked", fill=GOLD_LIGHT)
x = 60
for size in (96,64,48,32):
    proof.alpha_composite(icon.resize((size,size), Image.LANCZOS), (x, 470))
    pd.text((x, 470+size+14), f"{size}px", fill=GOLD_LIGHT)
    x += size + 90
proof.alpha_composite(maskable.resize((300,300), Image.LANCZOS), (760, 430))
pd.text((800, 736-6), "Maskable (extra safe-zone padding)", fill=GOLD_LIGHT)
proof.convert("RGB").save(os.path.join(ROOT,"docs/icon-framing-proof.png"))
print("docs/icon-framing-proof.png")

# verify: no white / off-white pixels, transparent corners
px = icon.load(); whites = 0
for y in range(1024):
    for x in range(1024):
        r,g,b,a = px[x,y]
        if a > 200 and r > 245 and g > 245 and b > 235: whites += 1
print("white-ish pixels:", whites, "| corner alpha:", px[2,2][3], px[1021,2][3])
