"""Generate NotepadPeak Windows ICO (with DIB BMP frames) and NSIS BMP branding assets."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SVG_PATH = ROOT / "public" / "logo.svg"
ICONS_DIR = ROOT / "src-tauri" / "icons"
ICO_OUT = ICONS_DIR / "icon.ico"
HEADER_BMP_OUT = ICONS_DIR / "nsis-header.bmp"
SIDEBAR_BMP_OUT = ICONS_DIR / "nsis-sidebar.bmp"


def _paeth_predictor(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa = abs(p - a)
    pb = abs(p - b)
    pc = abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    if pb <= pc:
        return b
    return c


def decode_png_rgba(png_bytes: bytes) -> tuple[int, int, bytearray]:
    """Decode an 8-bit non-interlaced RGB/RGBA PNG into (width, height, rgba_bytes)."""
    if png_bytes[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Invalid PNG signature")

    pos = 8
    width = 0
    height = 0
    color_type = 0
    idat_chunks: list[bytes] = []

    while pos < len(png_bytes):
        length, chunk_type = struct.unpack(">I4s", png_bytes[pos : pos + 8])
        data = png_bytes[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if chunk_type == b"IHDR":
            width, height, bit_depth, color_type, comp, flt, interlace = struct.unpack(
                ">IIBBBBB", data
            )
            if bit_depth != 8 or comp != 0 or flt != 0 or interlace != 0:
                raise ValueError("Unsupported PNG encoding parameters")
        elif chunk_type == b"IDAT":
            idat_chunks.append(data)
        elif chunk_type == b"IEND":
            break

    if color_type not in (2, 6):
        raise ValueError(f"Unsupported PNG color type: {color_type}")

    bpp = 4 if color_type == 6 else 3
    raw = zlib.decompress(b"".join(idat_chunks))
    stride = width * bpp
    rgba = bytearray(width * height * 4)
    prev_row = bytearray(stride)

    src = 0
    for y in range(height):
        flt = raw[src]
        src += 1
        row = bytearray(raw[src : src + stride])
        src += stride

        if flt == 1:
            for i in range(bpp, stride):
                row[i] = (row[i] + row[i - bpp]) & 0xFF
        elif flt == 2:
            for i in range(stride):
                row[i] = (row[i] + prev_row[i]) & 0xFF
        elif flt == 3:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + ((left + prev_row[i]) >> 1)) & 0xFF
        elif flt == 4:
            for i in range(stride):
                left = row[i - bpp] if i >= bpp else 0
                up = prev_row[i]
                up_left = prev_row[i - bpp] if i >= bpp else 0
                row[i] = (row[i] + _paeth_predictor(left, up, up_left)) & 0xFF
        elif flt != 0:
            raise ValueError(f"Unsupported PNG filter: {flt}")

        out_base = y * width * 4
        if bpp == 4:
            rgba[out_base : out_base + width * 4] = row
        else:
            for x in range(width):
                r, g, b = row[x * 3 : x * 3 + 3]
                rgba[out_base + x * 4 : out_base + x * 4 + 4] = bytes((r, g, b, 255))
        prev_row = row

    return width, height, rgba


def encode_bmp_24(width: int, height: int, rgba: bytearray) -> bytes:
    """Encode RGBA buffer into standard NSIS-compatible 24-bit BI_RGB bottom-up BMP."""
    row_raw = width * 3
    row_stride = (row_raw + 3) & ~3
    pad = b"\x00" * (row_stride - row_raw)
    pixel_data = bytearray()

    for y in range(height - 1, -1, -1):
        row_start = y * width * 4
        for x in range(width):
            i = row_start + x * 4
            r, g, b = rgba[i], rgba[i + 1], rgba[i + 2]
            pixel_data.extend((b, g, r))
        if pad:
            pixel_data.extend(pad)

    image_size = len(pixel_data)
    file_size = 14 + 40 + image_size
    file_header = struct.pack("<2sIHHI", b"BM", file_size, 0, 0, 54)
    dib_header = struct.pack(
        "<IiiHHIIiiII", 40, width, height, 1, 24, 0, image_size, 2835, 2835, 0, 0
    )
    return file_header + dib_header + bytes(pixel_data)


def encode_ico_dib_frame(width: int, height: int, rgba: bytearray) -> bytes:
    """Encode an RGBA square image as a 32-bit BGRA ICO DIB + 1bpp AND mask."""
    xor_data = bytearray(width * height * 4)
    for y in range(height):
        src_y = height - 1 - y
        src_row = src_y * width * 4
        dst_row = y * width * 4
        for x in range(width):
            si = src_row + x * 4
            di = dst_row + x * 4
            xor_data[di] = rgba[si + 2]
            xor_data[di + 1] = rgba[si + 1]
            xor_data[di + 2] = rgba[si]
            xor_data[di + 3] = rgba[si + 3]

    and_row_stride = ((width + 31) // 32) * 4
    and_data = bytearray(and_row_stride * height)
    for y in range(height):
        src_y = height - 1 - y
        src_row = src_y * width * 4
        dst_row = y * and_row_stride
        for x in range(width):
            alpha = rgba[src_row + x * 4 + 3]
            if alpha < 16:
                and_data[dst_row + (x >> 3)] |= 1 << (7 - (x & 7))

    dib_header = struct.pack(
        "<IiiHHIIiiII",
        40,
        width,
        height * 2,
        1,
        32,
        0,
        len(xor_data) + len(and_data),
        0,
        0,
        0,
        0,
    )
    return dib_header + bytes(xor_data) + bytes(and_data)


def build_ico(frames: list[tuple[int, bytes]]) -> bytes:
    """Assemble multi-resolution Windows ICO from (size, payload_bytes) entries."""
    count = len(frames)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = bytearray()
    payloads = bytearray()

    for size, data in frames:
        dim = 0 if size >= 256 else size
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        payloads.extend(data)
        offset += len(data)

    return header + bytes(entries) + bytes(payloads)


def make_svg_scaled(svg_markup: str, size: int) -> str:
    return (
        svg_markup.replace('width="64"', f'width="{size}"')
        .replace('height="64"', f'height="{size}"')
    )


def render_assets() -> None:
    svg_markup = SVG_PATH.read_text(encoding="utf-8")
    ICONS_DIR.mkdir(parents=True, exist_ok=True)

    ico_frames: list[tuple[int, bytes]] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # 1. Multi-resolution ICO frames from canonical public/logo.svg
        for size in (16, 24, 32, 48, 64, 256):
            page = browser.new_page(viewport={"width": size, "height": size}, device_scale_factor=1)
            html = (
                "<!doctype html><html><body style='margin:0;padding:0;background:transparent;"
                "overflow:hidden;display:flex;align-items:center;justify-content:center;'>"
                f"{make_svg_scaled(svg_markup, size)}"
                "</body></html>"
            )
            page.set_content(html)
            png_bytes = page.screenshot(omit_background=True)
            page.close()

            if size == 256:
                ico_frames.append((size, png_bytes))
            else:
                w, h, rgba = decode_png_rgba(png_bytes)
                ico_frames.append((size, encode_ico_dib_frame(w, h, rgba)))

        ICO_OUT.write_bytes(build_ico(ico_frames))

        # 2. NSIS Header BMP (150x57) — dark obsidian branded banner strip
        header_page = browser.new_page(viewport={"width": 150, "height": 57}, device_scale_factor=1)
        header_html = f"""<!doctype html>
<html>
  <body style="margin:0;padding:0;width:150px;height:57px;overflow:hidden;
    background:linear-gradient(135deg,#0B0E15 0%,#141C2E 58%,#1A2540 100%);
    font-family:'Segoe UI',system-ui,sans-serif;display:flex;align-items:center;
    justify-content:flex-end;padding-right:12px;box-sizing:border-box;
    border-bottom:1px solid #2A3858;">
    <div style="display:flex;align-items:center;gap:8px;">
      <div style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.15;">
        <span style="color:#E8EEFF;font-size:11.5px;font-weight:700;letter-spacing:0.2px;">NotepadPeak</span>
        <span style="color:#8EA7E8;font-size:8.5px;font-weight:500;">Installer</span>
      </div>
      <div style="width:34px;height:34px;flex-shrink:0;">{make_svg_scaled(svg_markup, 34)}</div>
    </div>
  </body>
</html>"""
        header_page.set_content(header_html)
        header_png = header_page.screenshot()
        header_page.close()
        hw, hh, hrgba = decode_png_rgba(header_png)
        HEADER_BMP_OUT.write_bytes(encode_bmp_24(hw, hh, hrgba))

        # 3. NSIS Welcome/Finish Sidebar BMP (164x314)
        sidebar_page = browser.new_page(viewport={"width": 164, "height": 314}, device_scale_factor=1)
        sidebar_html = f"""<!doctype html>
<html>
  <body style="margin:0;padding:0;width:164px;height:314px;overflow:hidden;
    background:radial-gradient(circle at 50% 34%, #202D4B 0%, #101624 58%, #0A0D13 100%);
    font-family:'Segoe UI',system-ui,sans-serif;display:flex;flex-direction:column;
    align-items:center;justify-content:space-between;padding:28px 14px 24px;box-sizing:border-box;
    border-right:1px solid #263352;">
    <div style="display:flex;flex-direction:column;align-items:center;gap:12px;margin-top:26px;">
      <div style="width:84px;height:84px;filter:drop-shadow(0 8px 18px rgba(124,156,255,0.28));">
        {make_svg_scaled(svg_markup, 84)}
      </div>
      <div style="text-align:center;">
        <div style="color:#F3F6FF;font-size:15px;font-weight:700;letter-spacing:0.3px;">NotepadPeak</div>
        <div style="color:#8BA4E8;font-size:10px;font-weight:500;margin-top:4px;">Code &amp; Text Studio</div>
      </div>
    </div>
    <div style="width:100%;display:flex;flex-direction:column;align-items:center;gap:8px;">
      <div style="width:52px;height:2px;border-radius:2px;background:linear-gradient(90deg,#7C9CFF,#9AD69E);"></div>
      <div style="color:#7A89A8;font-size:9px;letter-spacing:0.6px;text-transform:uppercase;">Fast · Calm · Powerful</div>
    </div>
  </body>
</html>"""
        sidebar_page.set_content(sidebar_html)
        sidebar_png = sidebar_page.screenshot()
        sidebar_page.close()
        sw, sh, srgba = decode_png_rgba(sidebar_png)
        SIDEBAR_BMP_OUT.write_bytes(encode_bmp_24(sw, sh, srgba))

        browser.close()

    print(f"Generated {ICO_OUT} ({ICO_OUT.stat().st_size} bytes)")
    print(f"Generated {HEADER_BMP_OUT} ({HEADER_BMP_OUT.stat().st_size} bytes)")
    print(f"Generated {SIDEBAR_BMP_OUT} ({SIDEBAR_BMP_OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    render_assets()
