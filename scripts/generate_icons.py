import os
from PIL import Image, ImageDraw, ImageFont

def create_diatrack_icons():
    build_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "build")
    os.makedirs(build_dir, exist_ok=True)

    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Background badge: Deep navy-indigo rounded rectangle with glossy gradient feel
    padding = 24
    corner_radius = 110
    
    # Outer subtle glow / border
    draw.rounded_rectangle(
        [padding - 4, padding - 4, size - padding + 4, size - padding + 4],
        radius=corner_radius + 4,
        fill=(15, 23, 42, 220), # Slate 900
        outline=(59, 130, 246, 180), # Blue 500
        width=6
    )

    # Core background
    draw.rounded_rectangle(
        [padding, padding, size - padding, size - padding],
        radius=corner_radius,
        fill=(15, 23, 42, 255) # Deep navy background
    )

    # Isometric / Circular Pipe Caliper & Chart Symbol
    center_x, center_y = size // 2, size // 2 - 16

    # Draw outer concentric InchDia circle ring (representing pipe diameter)
    outer_r = 175
    draw.ellipse(
        [center_x - outer_r, center_y - outer_r, center_x + outer_r, center_y + outer_r],
        outline=(30, 64, 175, 255), # Deep blue ring
        width=18
    )

    # Vibrant cyan/blue progress arc
    draw.arc(
        [center_x - outer_r, center_y - outer_r, center_x + outer_r, center_y + outer_r],
        start=-45, end=210,
        fill=(56, 189, 248, 255), # Sky blue highlight arc
        width=20
    )

    # Caliper / Inch Dia Tick Marks
    for deg in range(0, 360, 30):
        import math
        rad = math.radians(deg)
        x1 = center_x + (outer_r - 20) * math.cos(rad)
        y1 = center_y + (outer_r - 20) * math.sin(rad)
        x2 = center_x + (outer_r - 6) * math.cos(rad)
        y2 = center_y + (outer_r - 6) * math.sin(rad)
        draw.line([x1, y1, x2, y2], fill=(147, 197, 253, 200), width=3)

    # Modern bar chart columns rising inside the ring (Analytics)
    bars = [
        (-80, 70, 28, (99, 102, 241)),   # Indigo bar
        (-40, 110, 28, (37, 99, 235)),   # Blue bar
        (0, 150, 28, (16, 185, 129)),    # Emerald green bar
        (40, 120, 28, (245, 158, 11)),   # Amber bar
        (80, 85, 28, (239, 68, 68))      # Crimson bar
    ]
    base_line_y = center_y + 80
    for bx, bh, bw, bcolor in bars:
        left = center_x + bx - bw // 2
        top = base_line_y - bh
        right = left + bw
        draw.rounded_rectangle([left, top, right, base_line_y], radius=8, fill=bcolor)

    # Caliper line / Pipe Axis line across the chart
    draw.line([center_x - outer_r + 15, center_y, center_x + outer_r - 15, center_y], fill=(255, 255, 255, 80), width=4)

    # Golden diameter compass needle / pulse symbol
    draw.line([center_x, center_y - 120, center_x, center_y + 40], fill=(245, 158, 11, 240), width=5)
    draw.ellipse([center_x - 12, center_y - 12, center_x + 12, center_y + 12], fill=(245, 158, 11, 255), outline=(255, 255, 255, 255), width=3)

    # "DIATRACK" bottom typography / brand pill
    badge_w, badge_h = 320, 56
    b_left = center_x - badge_w // 2
    b_top = size - padding - badge_h - 18
    draw.rounded_rectangle([b_left, b_top, b_left + badge_w, b_top + badge_h], radius=28, fill=(30, 58, 138, 240), outline=(59, 130, 246, 255), width=3)

    try:
        font = ImageFont.truetype("arialbd.ttf", 34)
    except Exception:
        font = ImageFont.load_default()

    draw.text((center_x, b_top + badge_h // 2), "DIATRACK", fill=(255, 255, 255), font=font, anchor="mm")

    # Save PNG icon (512x512)
    png_path = os.path.join(build_dir, "icon.png")
    img.save(png_path, "PNG")
    print(f"Saved PNG icon to {png_path}")

    # Also save to frontend/public for browser / favicon
    frontend_public_png = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "frontend", "public", "icon.png")
    img.save(frontend_public_png, "PNG")

    # Save Multi-resolution ICO (256, 128, 64, 48, 32, 16)
    ico_path = os.path.join(build_dir, "icon.ico")
    icon_sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
    img.save(ico_path, format="ICO", sizes=icon_sizes)
    print(f"Saved ICO icon to {ico_path}")

    # Save Tray Icon (32x32)
    tray_img = img.resize((32, 32), Image.Resampling.LANCZOS)
    tray_path = os.path.join(build_dir, "tray-icon.png")
    tray_img.save(tray_path, "PNG")
    print(f"Saved Tray icon to {tray_path}")

if __name__ == "__main__":
    create_diatrack_icons()
