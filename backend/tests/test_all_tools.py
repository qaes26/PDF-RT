"""Comprehensive real-engine test suite covering all 37 PDF Master tools and API endpoints."""

from __future__ import annotations

import base64
import io
from pathlib import Path
import time
import zipfile

from docx import Document as DocxDocument
from fastapi.testclient import TestClient
import fitz
from openpyxl import Workbook, load_workbook
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.util import Inches
import pytest
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle

from app.main import app
from app.models.schemas import JobCancelledError
from app.models.tools import TOOL_MAP, TOOLS
from app.services.capabilities import detect_capabilities
from app.services.dispatcher import TOOL_HANDLERS, execute_tool
from app.services.utils import find_arabic_font_path


# ---------------------------------------------------------------------------
# Helpers to generate real sample fixtures
# ---------------------------------------------------------------------------

def _make_sample_png_bytes(width: int = 240, height: int = 160, rgba: bool = True) -> bytes:
    mode = "RGBA" if rgba else "RGB"
    bg = (255, 255, 255, 0) if rgba else (245, 247, 250)
    img = Image.new(mode, (width, height), bg)
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, width - 20, height - 20], fill=(37, 99, 235, 255) if rgba else (37, 99, 235))
    draw.ellipse([width // 3, height // 4, 2 * width // 3, 3 * height // 4], fill=(239, 68, 68, 255) if rgba else (239, 68, 68))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _make_noisy_photo_jpeg(path: Path, width: int = 1800, height: int = 1200) -> Path:
    import numpy as np

    rng = np.random.default_rng(42)
    arr = rng.integers(30, 230, size=(height, width, 3), dtype=np.uint8)
    img = Image.fromarray(arr, mode="RGB")
    img.save(path, format="JPEG", quality=98)
    return path


def _make_text_pdf(path: Path, pages_text: list[str], *, embed_image_path: Path | None = None) -> Path:
    doc = fitz.open()
    for idx, txt in enumerate(pages_text):
        page = doc.new_page(width=595, height=842)
        page.insert_text((50, 80), txt, fontsize=14, color=(0.1, 0.15, 0.25))
        if embed_image_path and idx == 0:
            page.insert_image(fitz.Rect(60, 140, 260, 280), filename=str(embed_image_path))
    doc.save(str(path))
    doc.close()
    return path


def _make_scanned_pdf(path: Path, label: str = "INVOICE 2026 TOTAL 950 USD") -> Path:
    img = Image.new("RGB", (1100, 400), (255, 255, 255))
    draw = ImageDraw.Draw(img)
    font_path = find_arabic_font_path(bold=True)
    font = ImageFont.truetype(str(font_path), 56) if font_path else ImageFont.load_default()
    draw.text((60, 140), label, fill=(0, 0, 0), font=font)
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(fitz.Rect(40, 120, 555, 320), stream=buf.getvalue())
    doc.save(str(path))
    doc.close()
    return path


def _make_table_pdf(path: Path) -> Path:
    data = [
        ["Product", "Quarter", "Revenue"],
        ["Alpha", "Q1", "12500"],
        ["Beta", "Q2", "18400"],
        ["Gamma", "Q3", "21900"],
    ]
    tbl = Table(data)
    tbl.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 1, colors.black),
                ("BACKGROUND", (0, 0), (-1, 0), colors.lightgrey),
                ("PADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    SimpleDocTemplate(str(path), pagesize=A4).build([tbl])
    return path


@pytest.fixture
def fixtures(tmp_path: Path) -> dict[str, Path]:
    fx_dir = tmp_path / "fixtures"
    fx_dir.mkdir(parents=True, exist_ok=True)

    # Images
    png_path = fx_dir / "sample.png"
    png_path.write_bytes(_make_sample_png_bytes(320, 200, rgba=True))

    jpg_path = fx_dir / "sample.jpg"
    Image.open(io.BytesIO(_make_sample_png_bytes(400, 200, rgba=False))).convert("RGB").save(jpg_path, format="JPEG", quality=92)

    jpg_large = _make_noisy_photo_jpeg(fx_dir / "large_photo.jpg", 1600, 1100)

    webp_path = fx_dir / "sample.webp"
    Image.open(jpg_path).save(webp_path, format="WEBP", quality=90)

    bmp_path = fx_dir / "sample.bmp"
    Image.open(jpg_path).save(bmp_path, format="BMP")

    tiff_path = fx_dir / "sample.tiff"
    Image.open(jpg_path).save(tiff_path, format="TIFF")

    # DOCX
    docx_path = fx_dir / "sample.docx"
    d = DocxDocument()
    d.add_heading("PDF Master Quarterly Report", level=1)
    d.add_heading("تقرير الأداء الشهري", level=2)
    p = d.add_paragraph("Bold and regular text. ")
    r = p.add_run("Important Highlight")
    r.bold = True
    d.add_paragraph("مرحبا بكم في منصة PDF Master لتحويل المستندات.")
    tbl = d.add_table(rows=2, cols=2)
    tbl.cell(0, 0).text = "Item"
    tbl.cell(0, 1).text = "Value"
    tbl.cell(1, 0).text = "Docs"
    tbl.cell(1, 1).text = "100%"
    d.add_picture(io.BytesIO(_make_sample_png_bytes(160, 100, rgba=False)), width=Inches(2.0))
    d.save(str(docx_path))

    # XLSX
    xlsx_path = fx_dir / "sample.xlsx"
    wb = Workbook()
    ws1 = wb.active
    ws1.title = "Summary"
    ws1.append(["Item", "البند", "Amount"])
    ws1.append(["License", "ترخيص", 450])
    ws1.append(["Support", "دعم فني", 200])
    ws2 = wb.create_sheet("SheetTwo")
    ws2.append(["Month", "Users"])
    ws2.append(["Jan", 1200])
    wb.save(str(xlsx_path))
    wb.close()

    # PPTX
    pptx_path = fx_dir / "sample.pptx"
    prs = Presentation()
    s1 = prs.slides.add_slide(prs.slide_layouts[6])
    tb = s1.shapes.add_textbox(Inches(1), Inches(1), Inches(6), Inches(1.5))
    tb.text_frame.text = "PDF Master Presentation — عرض تقديمي"
    s1.shapes.add_picture(io.BytesIO(_make_sample_png_bytes(180, 120, rgba=False)), Inches(1), Inches(3), Inches(3), Inches(2))
    s2 = prs.slides.add_slide(prs.slide_layouts[6])
    tbl_shape = s2.shapes.add_table(2, 2, Inches(1), Inches(1), Inches(5), Inches(1.5))
    tbl_shape.table.cell(0, 0).text = "Metric"
    tbl_shape.table.cell(0, 1).text = "Score"
    tbl_shape.table.cell(1, 0).text = "Speed"
    tbl_shape.table.cell(1, 1).text = "Fast"
    prs.save(str(pptx_path))

    # HTML
    html_path = fx_dir / "sample.html"
    html_path.write_text(
        "<!doctype html><html><head><meta charset='utf-8'></head>"
        "<body><h1 onclick='alert(1)'>HTML Report تقرير</h1>"
        "<script>window.xss=true;</script>"
        "<p>Clean HTML paragraph content.</p></body></html>",
        encoding="utf-8",
    )

    # TXT (Arabic + English)
    txt_path = fx_dir / "sample.txt"
    txt_path.write_text(
        "مرحبا بكم في PDF Master\n"
        "Convert Arabic and English UTF-8 text cleanly.\n"
        "السطر الثالث يحتوي على أرقام 2026 ورموز.\n",
        encoding="utf-8",
    )

    # Multi-page PDF with embedded image & heavy PDF for compression
    pdf_multi = _make_text_pdf(
        fx_dir / "multi.pdf",
        ["PAGE_ONE_MARKER Hello World", "PAGE_TWO_MARKER Middle Page", "PAGE_THREE_MARKER Final Page"],
        embed_image_path=jpg_path,
    )
    pdf_two = _make_text_pdf(fx_dir / "two.pdf", ["EXTRA_A", "EXTRA_B"])

    # Heavy PDF with large photo for compression test
    pdf_heavy = fx_dir / "heavy.pdf"
    _make_text_pdf(pdf_heavy, ["Heavy image page"], embed_image_path=jpg_large)

    # Table PDF, Scanned PDF, Compare PDFs
    pdf_table = _make_table_pdf(fx_dir / "table.pdf")
    pdf_scanned = _make_scanned_pdf(fx_dir / "scanned.pdf")
    pdf_cmp_a = _make_text_pdf(fx_dir / "cmp_a.pdf", ["Contract Clause 1: Price 100", "Unchanged Page 2"])
    pdf_cmp_b = _make_text_pdf(fx_dir / "cmp_b.pdf", ["Contract Clause 1: Price 250", "Unchanged Page 2"])

    return {
        "png": png_path,
        "jpg": jpg_path,
        "jpg_large": jpg_large,
        "webp": webp_path,
        "bmp": bmp_path,
        "tiff": tiff_path,
        "docx": docx_path,
        "xlsx": xlsx_path,
        "pptx": pptx_path,
        "html": html_path,
        "txt": txt_path,
        "pdf_multi": pdf_multi,
        "pdf_two": pdf_two,
        "pdf_heavy": pdf_heavy,
        "pdf_table": pdf_table,
        "pdf_scanned": pdf_scanned,
        "pdf_cmp_a": pdf_cmp_a,
        "pdf_cmp_b": pdf_cmp_b,
    }


# ---------------------------------------------------------------------------
# Catalog & Capabilities Tests
# ---------------------------------------------------------------------------

def test_all_37_tools_registered():
    assert len(TOOLS) == 37
    assert set(TOOL_MAP.keys()) == set(TOOL_HANDLERS.keys())


def test_capabilities_detection():
    caps = detect_capabilities()
    assert caps.python_version
    assert caps.rapidocr.available is True
    assert len(caps.arabic_fonts) >= 1
    assert "office_conversion" in caps.tools_status


# ---------------------------------------------------------------------------
# Category 1: To-PDF (8 tools)
# ---------------------------------------------------------------------------

def test_word_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_word"
    res = execute_tool("word-to-pdf", [fixtures["docx"]], out, {"preserve_rtl": True})
    assert len(res.artifacts) == 1
    pdf_p = Path(res.artifacts[0].path)
    assert pdf_p.exists()
    with fitz.open(str(pdf_p)) as doc:
        assert doc.page_count >= 1
        text = "".join(p.get_text() for p in doc)
        assert "PDF Master" in text


def test_jpg_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_jpg"
    res = execute_tool(
        "jpg-to-pdf",
        [fixtures["jpg"], fixtures["jpg_large"]],
        out,
        {"page_size": "a4", "orientation": "auto", "margin": "small"},
    )
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 2


def test_png_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_png"
    res = execute_tool(
        "png-to-pdf",
        [fixtures["png"]],
        out,
        {"page_size": "fit", "orientation": "auto", "margin": "none"},
    )
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 1


def test_images_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_imgs"
    imgs = [fixtures["jpg"], fixtures["png"], fixtures["webp"], fixtures["bmp"], fixtures["tiff"]]
    res = execute_tool(
        "images-to-pdf",
        imgs,
        out,
        {"page_size": "letter", "orientation": "portrait", "margin": "large"},
    )
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 5


def test_powerpoint_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_pptx"
    res = execute_tool("powerpoint-to-pdf", [fixtures["pptx"]], out, {})
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 2
        text = "\n".join(p.get_text() for p in doc)
        assert "PDF Master" in text
        assert "Metric" in text


def test_excel_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_xlsx"
    res = execute_tool("excel-to-pdf", [fixtures["xlsx"]], out, {"orientation": "landscape"})
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count >= 2


def test_html_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_html"
    res = execute_tool("html-to-pdf", [fixtures["html"]], out, {"page_size": "a4"})
    assert len(res.artifacts) == 1
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count >= 1
        text = "".join(p.get_text() for p in doc)
        assert "Clean HTML paragraph" in text


def test_txt_to_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_txt"
    long_ar = tmp_path / "long_ar.txt"
    long_ar.write_text(
        "مرحبا بكم في PDF Master\n"
        "هذا نص عربي طويل جداً يختبر التفاف السطور بالاتجاه الصحيح من اليمين إلى اليسار مع الحفاظ على ترتيب الكلمات والسطور بشكل متكامل وواضح.\n"
        "Line in English with 2026 numbers.\n",
        encoding="utf-8",
    )
    res = execute_tool(
        "txt-to-pdf",
        [fixtures["txt"], long_ar],
        out,
        {"font_size": 13, "page_size": "a4", "direction": "auto"},
    )
    assert len(res.artifacts) == 2
    for art in res.artifacts:
        with fitz.open(art.path) as doc:
            assert doc.page_count >= 1
            text = "".join(p.get_text() for p in doc)
            assert "PDF Master" in text
            assert "2026" in text


# ---------------------------------------------------------------------------
# Category 2: From-PDF (7 tools)
# ---------------------------------------------------------------------------

def test_pdf_to_word(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_p2w"
    res = execute_tool("pdf-to-word", [fixtures["pdf_multi"]], out, {})
    assert len(res.artifacts) == 1
    doc = DocxDocument(res.artifacts[0].path)
    full_text = "\n".join(p.text for p in doc.paragraphs)
    assert "PAGE_ONE_MARKER" in full_text


def test_pdf_to_jpg(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_p2j"
    res = execute_tool("pdf-to-jpg", [fixtures["pdf_multi"]], out, {"dpi": 150, "quality": 88})
    assert len(res.artifacts) == 3
    for art in res.artifacts:
        with Image.open(art.path) as im:
            assert im.format == "JPEG"
            assert im.width > 500


def test_pdf_to_png(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_p2p"
    res = execute_tool("pdf-to-png", [fixtures["pdf_multi"]], out, {"dpi": 150})
    assert len(res.artifacts) == 3
    for art in res.artifacts:
        with Image.open(art.path) as im:
            assert im.format == "PNG"
            assert im.width > 500


def test_pdf_to_powerpoint(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_p2ppt"
    res = execute_tool("pdf-to-powerpoint", [fixtures["pdf_multi"]], out, {"dpi": 150})
    assert len(res.artifacts) == 1
    prs = Presentation(res.artifacts[0].path)
    assert len(prs.slides) == 3
    notes = prs.slides[0].notes_slide.notes_text_frame.text
    assert "PAGE_ONE_MARKER" in notes


def test_pdf_to_excel(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_p2x"
    res = execute_tool("pdf-to-excel", [fixtures["pdf_table"]], out, {})
    assert len(res.artifacts) == 1
    wb = load_workbook(res.artifacts[0].path)
    assert len(wb.worksheets) >= 1
    ws = wb.worksheets[0]
    vals = [ws.cell(r, c).value for r in range(1, ws.max_row + 1) for c in range(1, ws.max_column + 1)]
    joined = " ".join(str(v) for v in vals if v is not None)
    assert "Alpha" in joined and "12500" in joined
    wb.close()


def test_pdf_to_text_digital_and_ocr(fixtures: dict[str, Path], tmp_path: Path):
    out1 = tmp_path / "out_p2t_digital"
    res1 = execute_tool("pdf-to-text", [fixtures["pdf_multi"]], out1, {"enable_ocr": True})
    assert len(res1.artifacts) == 1
    txt1 = Path(res1.artifacts[0].path).read_text(encoding="utf-8")
    assert "PAGE_ONE_MARKER" in txt1
    assert res1.text_preview

    out2 = tmp_path / "out_p2t_ocr"
    res2 = execute_tool("pdf-to-text", [fixtures["pdf_scanned"]], out2, {"enable_ocr": True, "ocr_lang": "eng"})
    assert res2.stats["ocr_pages"] == 1
    txt2 = Path(res2.artifacts[0].path).read_text(encoding="utf-8").upper()
    assert "INVOICE" in txt2 or "2026" in txt2 or "950" in txt2

    out3 = tmp_path / "out_p2t_no_ocr"
    res3 = execute_tool("pdf-to-text", [fixtures["pdf_scanned"]], out3, {"enable_ocr": False})
    assert res3.stats["ocr_pages"] == 0


def test_extract_pdf_images(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_ext_img"
    res = execute_tool("extract-pdf-images", [fixtures["pdf_multi"]], out, {})
    assert len(res.artifacts) >= 1
    for art in res.artifacts:
        with Image.open(art.path) as im:
            assert im.width > 10 and im.height > 10


# ---------------------------------------------------------------------------
# Category 3: PDF Edit (15 tools)
# ---------------------------------------------------------------------------

def test_merge_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_merge"
    res = execute_tool("merge-pdf", [fixtures["pdf_multi"], fixtures["pdf_two"]], out, {})
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 5


def test_split_pdf_all_modes(fixtures: dict[str, Path], tmp_path: Path):
    res_all = execute_tool("split-pdf", [fixtures["pdf_multi"]], tmp_path / "sp_all", {"mode": "all"})
    assert len(res_all.artifacts) == 3

    res_n = execute_tool("split-pdf", [fixtures["pdf_multi"]], tmp_path / "sp_n", {"mode": "every_n", "every_n": 2})
    assert len(res_n.artifacts) == 2

    res_r = execute_tool("split-pdf", [fixtures["pdf_multi"]], tmp_path / "sp_r", {"mode": "ranges", "ranges": "1-2, 3"})
    assert len(res_r.artifacts) == 2
    with fitz.open(res_r.artifacts[0].path) as d0, fitz.open(res_r.artifacts[1].path) as d1:
        assert d0.page_count == 2
        assert d1.page_count == 1


def test_compress_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_cmp_pdf"
    res = execute_tool("compress-pdf", [fixtures["pdf_heavy"]], out, {"level": "high"})
    assert res.stats["compressed_bytes"] < res.stats["original_bytes"]
    assert res.stats["saved_percent"] > 0
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 1


def test_rotate_pdf(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_rot"
    res = execute_tool("rotate-pdf", [fixtures["pdf_multi"]], out, {"angle": 90, "pages": [2]})
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc[0].rotation == 0
        assert doc[1].rotation == 90
        assert doc[2].rotation == 0


def test_delete_pdf_pages(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_del"
    res = execute_tool("delete-pdf-pages", [fixtures["pdf_multi"]], out, {"pages": [2]})
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 2
        full = "\n".join(p.get_text() for p in doc)
        assert "PAGE_TWO_MARKER" not in full
        assert "PAGE_ONE_MARKER" in full and "PAGE_THREE_MARKER" in full


def test_reorder_pdf_pages(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_reord"
    res = execute_tool("reorder-pdf-pages", [fixtures["pdf_multi"]], out, {"order": [3, 1, 2]})
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 3
        assert "PAGE_THREE_MARKER" in doc[0].get_text()
        assert "PAGE_ONE_MARKER" in doc[1].get_text()


def test_extract_pdf_pages(fixtures: dict[str, Path], tmp_path: Path):
    res1 = execute_tool(
        "extract-pdf-pages",
        [fixtures["pdf_multi"]],
        tmp_path / "out_ext1",
        {"pages": [1, 3], "separate_files": False},
    )
    assert len(res1.artifacts) == 1
    with fitz.open(res1.artifacts[0].path) as doc:
        assert doc.page_count == 2

    res2 = execute_tool(
        "extract-pdf-pages",
        [fixtures["pdf_multi"]],
        tmp_path / "out_ext2",
        {"pages": [1, 3], "separate_files": True},
    )
    assert len(res2.artifacts) == 2


def test_add_page_numbers(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "add-page-numbers",
        [fixtures["pdf_multi"]],
        tmp_path / "out_num",
        {
            "position": "bottom-center",
            "start_number": 1,
            "format": "صفحة {n}",
            "numerals": "arabic",
            "font_size": 12,
            "color": "#1E3A8A",
        },
    )
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count == 3
        assert "١" in doc[0].get_text()


def test_add_watermark_text_and_image(fixtures: dict[str, Path], tmp_path: Path):
    res_txt = execute_tool(
        "add-watermark",
        [fixtures["pdf_multi"]],
        tmp_path / "out_wm_txt",
        {"text": "سري CONFIDENTIAL", "opacity": 0.3, "angle": 45, "font_size": 42, "color": "#7C3AED", "tile": True},
    )
    with fitz.open(res_txt.artifacts[0].path) as doc:
        assert doc.page_count == 3
        assert "CONFIDENTIAL" in doc[0].get_text()

    res_img = execute_tool(
        "add-watermark",
        [fixtures["pdf_multi"], fixtures["png"]],
        tmp_path / "out_wm_img",
        {"opacity": 0.35, "angle": 30, "tile": False},
    )
    with fitz.open(res_img.artifacts[0].path) as doc:
        assert doc.page_count == 3
        assert len(doc[1].get_images()) >= 1


def test_protect_and_unlock_pdf(fixtures: dict[str, Path], tmp_path: Path):
    res_prot = execute_tool(
        "protect-pdf",
        [fixtures["pdf_multi"]],
        tmp_path / "out_prot",
        {"user_password": "secret123", "owner_password": "owner456", "allow_printing": True, "allow_copying": False},
    )
    prot_path = Path(res_prot.artifacts[0].path)
    with fitz.open(str(prot_path)) as doc:
        assert doc.is_encrypted
        assert doc.needs_pass
        assert doc.authenticate("wrong") == 0
        assert doc.authenticate("secret123") > 0

    with pytest.raises(ValueError):
        execute_tool("unlock-pdf", [prot_path], tmp_path / "out_unlk_bad", {"password": "wrong"})

    res_unlk = execute_tool("unlock-pdf", [prot_path], tmp_path / "out_unlk_ok", {"password": "secret123"})
    with fitz.open(res_unlk.artifacts[0].path) as doc:
        assert not doc.needs_pass
        assert doc.page_count == 3


def test_sign_pdf(fixtures: dict[str, Path], tmp_path: Path):
    sig_b64 = base64.b64encode(_make_sample_png_bytes(180, 70, rgba=True)).decode("ascii")
    res = execute_tool(
        "sign-pdf",
        [fixtures["pdf_multi"]],
        tmp_path / "out_sign",
        {
            "signature_data_url": f"data:image/png;base64,{sig_b64}",
            "page": 2,
            "x": 0.6,
            "y": 0.75,
            "width": 0.25,
            "height": 0.1,
        },
    )
    with fitz.open(res.artifacts[0].path) as doc:
        assert len(doc[1].get_images()) >= 1

    res_txt_sig = execute_tool(
        "sign-pdf",
        [fixtures["pdf_multi"]],
        tmp_path / "out_sign_text",
        {
            "signature_text": "توقيع المدير",
            "page": 3,
            "x": 0.55,
            "y": 0.8,
            "width": 0.3,
            "height": 0.1,
        },
    )
    with fitz.open(res_txt_sig.artifacts[0].path) as doc:
        assert len(doc[2].get_images()) >= 1


def test_edit_pdf(fixtures: dict[str, Path], tmp_path: Path):
    img_b64 = base64.b64encode(_make_sample_png_bytes(120, 80, rgba=True)).decode("ascii")
    res = execute_tool(
        "edit-pdf",
        [fixtures["pdf_multi"]],
        tmp_path / "out_edit",
        {
            "annotations": [
                {
                    "type": "text",
                    "page": 1,
                    "x": 0.15,
                    "y": 0.4,
                    "width": 0.4,
                    "height": 0.08,
                    "text": "Approved موافق\nLine Two",
                    "fontSize": 18,
                    "color": "#DC2626",
                },
                {
                    "type": "image",
                    "page": 2,
                    "x": 0.2,
                    "y": 0.3,
                    "width": 0.3,
                    "height": 0.2,
                    "imageDataUrl": f"data:image/png;base64,{img_b64}",
                },
            ]
        },
    )
    with fitz.open(res.artifacts[0].path) as doc:
        page0_txt = doc[0].get_text()
        assert "Approved" in page0_txt
        assert "Line Two" in page0_txt
        assert len(doc[1].get_images()) >= 1


def test_crop_pdf(fixtures: dict[str, Path], tmp_path: Path):
    with fitz.open(str(fixtures["pdf_multi"])) as orig:
        orig_w, orig_h = orig[0].rect.width, orig[0].rect.height

    res = execute_tool(
        "crop-pdf",
        [fixtures["pdf_multi"]],
        tmp_path / "out_crop_pdf",
        {"pages": "all", "left": 0.1, "top": 0.1, "right": 0.85, "bottom": 0.85},
    )
    with fitz.open(res.artifacts[0].path) as cropped:
        assert cropped[0].rect.width < orig_w * 0.8
        assert cropped[0].rect.height < orig_h * 0.8


def test_compare_pdf(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "compare-pdf",
        [fixtures["pdf_cmp_a"], fixtures["pdf_cmp_b"]],
        tmp_path / "out_compare",
        {},
    )
    assert res.diff_summary is not None
    assert res.diff_summary["identical"] is False
    assert 1 in res.diff_summary["changed_pages"]
    assert res.text_preview
    assert len(res.artifacts) == 3  # 1 report PDF + 2 page diff PNGs
    with fitz.open(res.artifacts[0].path) as doc:
        assert doc.page_count >= 1
    with Image.open(res.artifacts[1].path) as im:
        assert im.format == "PNG"


# ---------------------------------------------------------------------------
# Category 4: Image Tools (7 tools)
# ---------------------------------------------------------------------------

def test_convert_image(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "convert-image",
        [fixtures["png"], fixtures["bmp"]],
        tmp_path / "out_img_conv",
        {"target_format": "webp", "quality": 85},
    )
    assert len(res.artifacts) == 2
    for art in res.artifacts:
        with Image.open(art.path) as im:
            assert im.format == "WEBP"


def test_compress_image(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool("compress-image", [fixtures["jpg_large"]], tmp_path / "out_img_cmp", {"quality": 50})
    assert res.stats["compressed_bytes"] < res.stats["original_bytes"]
    assert res.stats["saved_percent"] > 0
    with Image.open(res.artifacts[0].path) as im:
        assert im.size == (1600, 1100)


def test_resize_image(fixtures: dict[str, Path], tmp_path: Path):
    res1 = execute_tool(
        "resize-image",
        [fixtures["jpg"]],
        tmp_path / "out_rsz_pct",
        {"mode": "percent", "percent": 50},
    )
    with Image.open(res1.artifacts[0].path) as im:
        assert im.size == (200, 100)

    res2 = execute_tool(
        "resize-image",
        [fixtures["jpg"]],
        tmp_path / "out_rsz_px",
        {"mode": "pixels", "width": 160, "height": 0, "keep_aspect": True},
    )
    with Image.open(res2.artifacts[0].path) as im:
        assert im.size == (160, 80)


def test_crop_image(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "crop-image",
        [fixtures["jpg"]],
        tmp_path / "out_crop_img",
        {"x": 0.25, "y": 0.25, "width": 0.5, "height": 0.5, "normalized": True},
    )
    with Image.open(res.artifacts[0].path) as im:
        assert im.size == (200, 100)


def test_rotate_image(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "rotate-image",
        [fixtures["jpg"]],
        tmp_path / "out_rot_img",
        {"angle": 90, "flip_horizontal": True, "flip_vertical": False},
    )
    with Image.open(res.artifacts[0].path) as im:
        assert im.size == (200, 400)


def test_enhance_image(fixtures: dict[str, Path], tmp_path: Path):
    res = execute_tool(
        "enhance-image",
        [fixtures["jpg"]],
        tmp_path / "out_enh_img",
        {"sharpness": 1.5, "contrast": 1.2, "brightness": 1.05, "autocontrast": True, "upscale_2x": True},
    )
    with Image.open(res.artifacts[0].path) as im:
        assert im.size == (800, 400)


def test_remove_background(fixtures: dict[str, Path], tmp_path: Path):
    out = tmp_path / "out_rmbg"
    res = execute_tool("remove-background", [fixtures["jpg"]], out, {})
    assert len(res.artifacts) == 1
    assert res.stats["has_alpha"] is True
    with Image.open(res.artifacts[0].path) as im:
        assert im.format == "PNG"
        assert im.mode == "RGBA"
        assert im.size == (400, 200)
        alpha_min, alpha_max = im.getchannel("A").getextrema()
        assert alpha_min < 255 or alpha_max == 255


# ---------------------------------------------------------------------------
# FastAPI Integration, Security, Cancellation & Cleanup Tests
# ---------------------------------------------------------------------------

def test_cancel_check_interrupts_execution(fixtures: dict[str, Path], tmp_path: Path):
    with pytest.raises(JobCancelledError):
        execute_tool(
            "pdf-to-png",
            [fixtures["pdf_multi"]],
            tmp_path / "out_cancel",
            {"dpi": 150},
            cancel_check=lambda: True,
        )


def test_fastapi_e2e_job_inspect_zip_security_and_admin(fixtures: dict[str, Path]):
    with TestClient(app) as client:
        # Health, Capabilities, Tools
        assert client.get("/api/health").status_code == 200
        caps = client.get("/api/capabilities").json()
        assert caps["rapidocr"]["available"] is True
        tools_res = client.get("/api/tools").json()
        assert tools_res["total"] == 37

        # Inspect PDF & Image
        with open(fixtures["pdf_multi"], "rb") as f:
            r_pdf = client.post("/api/pdf/inspect", files={"file": ("multi.pdf", f, "application/pdf")})
        assert r_pdf.status_code == 200
        assert r_pdf.json()["page_count"] == 3
        assert r_pdf.json()["thumbnails_rendered"] == 3

        with open(fixtures["png"], "rb") as f:
            r_img = client.post("/api/image/inspect", files={"file": ("sample.png", f, "image/png")})
        assert r_img.status_code == 200
        assert r_img.json()["has_alpha"] is True

        # Security: disguised MZ executable as .pdf must be rejected
        r_bad = client.post(
            "/api/jobs/compress-pdf",
            files={"files": ("evil.pdf", b"MZ\x90\x00\x03\x00\x00\x00", "application/pdf")},
            data={"options": "{}"},
        )
        assert r_bad.status_code == 400

        # Submit multi-output job (pdf-to-png) -> poll -> download individual & ZIP
        with open(fixtures["pdf_multi"], "rb") as f:
            r_job = client.post(
                "/api/jobs/pdf-to-png",
                files={"files": ("multi.pdf", f, "application/pdf")},
                data={"options": '{"dpi": 150}'},
            )
        assert r_job.status_code == 200
        job_id = r_job.json()["job_id"]

        final_data = None
        for _ in range(60):
            r_poll = client.get(f"/api/jobs/{job_id}")
            assert r_poll.status_code == 200
            final_data = r_poll.json()
            if final_data["status"] in {"completed", "failed", "cancelled"}:
                break
            time.sleep(0.1)

        assert final_data is not None
        assert final_data["status"] == "completed"
        assert len(final_data["outputs"]) == 3
        assert final_data["zip_url"]

        dl_single = client.get(final_data["outputs"][0]["download_url"])
        assert dl_single.status_code == 200
        with Image.open(io.BytesIO(dl_single.content)) as im:
            assert im.format == "PNG"

        dl_zip = client.get(final_data["zip_url"])
        assert dl_zip.status_code == 200
        with zipfile.ZipFile(io.BytesIO(dl_zip.content)) as zf:
            assert len(zf.namelist()) == 3

        # Contact & Admin
        r_contact = client.post(
            "/api/contact",
            json={
                "name": "Test User",
                "email": "test@example.com",
                "subject": "Verification",
                "message": "Automated API test message.",
            },
        )
        assert r_contact.status_code == 200

        r_stats = client.get("/api/admin/stats")
        assert r_stats.status_code == 200
        assert r_stats.json()["total_jobs"] >= 1

        r_cleanup = client.post("/api/admin/cleanup")
        assert r_cleanup.status_code == 200
