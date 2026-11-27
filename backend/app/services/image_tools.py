"""Image processing engines (7 tools): Convert, Compress, Resize, Crop, Rotate, Enhance, Remove BG."""

from __future__ import annotations

import importlib.util
import io
import os
from pathlib import Path
from typing import Any, Optional

from PIL import Image, ImageEnhance, ImageFilter, ImageOps

from app.models.schemas import CancelCheck, OutputArtifact, ProgressCallback, ToolResult
from app.services.utils import (
    check_cancel,
    load_image_exif_corrected,
    report_progress,
    unique_path,
)

_FORMAT_MAP: dict[str, tuple[str, str, str]] = {
    "png": ("PNG", "png", "image/png"),
    "jpg": ("JPEG", "jpg", "image/jpeg"),
    "jpeg": ("JPEG", "jpg", "image/jpeg"),
    "webp": ("WEBP", "webp", "image/webp"),
    "bmp": ("BMP", "bmp", "image/bmp"),
    "tiff": ("TIFF", "tiff", "image/tiff"),
    "tif": ("TIFF", "tiff", "image/tiff"),
}

_REMBG_SESSIONS: dict[str, Any] = {}


def _save_image_in_format(
    img: Image.Image,
    out_path: Path,
    pil_fmt: str,
    quality: int = 90,
) -> None:
    save_img = img
    if pil_fmt in {"JPEG", "BMP"}:
        if "A" in save_img.getbands():
            bg = Image.new("RGB", save_img.size, (255, 255, 255))
            rgba = save_img.convert("RGBA")
            bg.paste(rgba, mask=rgba.getchannel("A"))
            save_img = bg
        elif save_img.mode not in ("RGB", "L"):
            save_img = save_img.convert("RGB")
    elif pil_fmt == "PNG":
        if save_img.mode not in ("RGB", "RGBA", "L", "LA", "P"):
            save_img = save_img.convert("RGBA" if "A" in save_img.getbands() else "RGB")
    elif pil_fmt == "WEBP":
        if save_img.mode not in ("RGB", "RGBA"):
            save_img = save_img.convert("RGBA" if "A" in save_img.getbands() else "RGB")

    kwargs: dict[str, Any] = {}
    if pil_fmt == "JPEG":
        kwargs = {"quality": quality, "optimize": True}
    elif pil_fmt == "WEBP":
        kwargs = {"quality": quality, "method": 4}
    elif pil_fmt == "PNG":
        kwargs = {"optimize": True, "compress_level": 9}

    save_img.save(out_path, format=pil_fmt, **kwargs)


def _format_from_path(path: Path) -> tuple[str, str, str]:
    ext = path.suffix.lower().lstrip(".")
    return _FORMAT_MAP.get(ext, ("PNG", "png", "image/png"))


# ---------------------------------------------------------------------------
# 1. Convert Image Format
# ---------------------------------------------------------------------------

def run_convert_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    raw_fmt = str(options.get("target_format", "png")).strip().lower()
    if raw_fmt not in _FORMAT_MAP:
        raise ValueError(f"Unsupported target image format: {raw_fmt}")
    pil_fmt, ext, mime = _FORMAT_MAP[raw_fmt]
    quality = max(10, min(100, int(options.get("quality", 90) or 90)))

    artifacts: list[OutputArtifact] = []
    total = len(input_paths)
    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int(((idx + 1) / max(total, 1)) * 85)
        report_progress(
            progress_cb,
            pct,
            f"Converting {src.name} to {ext.upper()}...",
            f"جارٍ تحويل {src.name} إلى {ext.upper()}...",
        )
        img = load_image_exif_corrected(src)
        out_path = unique_path(output_dir, f"{src.stem}.{ext}")
        _save_image_in_format(img, out_path, pil_fmt, quality=quality)
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Converted {len(artifacts)} image(s) to {ext.upper()}.",
        message_ar=f"تم تحويل {len(artifacts)} صورة إلى صيغة {ext.upper()}.",
        stats={"target_format": ext, "files_converted": len(artifacts)},
    )


# ---------------------------------------------------------------------------
# 2. Compress Image
# ---------------------------------------------------------------------------

def run_compress_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    quality = max(10, min(98, int(options.get("quality", 75) or 75)))
    artifacts: list[OutputArtifact] = []
    total_before = 0
    total_after = 0
    total = len(input_paths)

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 10 + int(((idx + 1) / max(total, 1)) * 85)
        report_progress(
            progress_cb,
            pct,
            f"Compressing {src.name}...",
            f"جارٍ ضغط الصورة {src.name}...",
        )
        orig_bytes = src.stat().st_size
        total_before += orig_bytes
        pil_fmt, ext, mime = _format_from_path(src)
        img = load_image_exif_corrected(src)
        out_path = unique_path(output_dir, f"{src.stem}_compressed.{ext}")

        if pil_fmt == "PNG":
            buf_opt = io.BytesIO()
            work = img if img.mode in ("RGB", "RGBA", "L", "LA", "P") else img.convert("RGBA" if "A" in img.getbands() else "RGB")
            work.save(buf_opt, format="PNG", optimize=True, compress_level=9)
            best_bytes = buf_opt.getvalue()

            if quality < 92:
                try:
                    colors_count = max(16, min(256, int(round(quality * 2.56))))
                    q_source = work.convert("RGBA") if "A" in work.getbands() else work.convert("RGB")
                    method = Image.Quantize.FASTOCTREE if q_source.mode == "RGBA" else Image.Quantize.MEDIANCUT
                    quantized = q_source.quantize(colors=colors_count, method=method)
                    buf_q = io.BytesIO()
                    quantized.save(buf_q, format="PNG", optimize=True, compress_level=9)
                    if len(buf_q.getvalue()) < len(best_bytes):
                        best_bytes = buf_q.getvalue()
                except Exception:
                    pass
            out_path.write_bytes(best_bytes)
        else:
            _save_image_in_format(img, out_path, pil_fmt, quality=quality)

        after_bytes = out_path.stat().st_size
        total_after += after_bytes
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=after_bytes,
            )
        )

    saved_pct = (
        max(0, round(((total_before - total_after) / total_before) * 100))
        if total_before > 0
        else 0
    )

    return ToolResult(
        artifacts=artifacts,
        message=f"Compressed {len(artifacts)} image(s) ({saved_pct}% saved).",
        message_ar=f"تم ضغط {len(artifacts)} صورة وتوفير {saved_pct}% من الحجم.",
        stats={
            "original_bytes": total_before,
            "compressed_bytes": total_after,
            "saved_percent": saved_pct,
            "quality": quality,
        },
    )


# ---------------------------------------------------------------------------
# 3. Resize Image
# ---------------------------------------------------------------------------

def run_resize_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    mode = str(options.get("mode", "percent")).strip().lower()
    percent = max(1.0, min(500.0, float(options.get("percent", 50) or 50)))
    req_w = int(options.get("width", 0) or 0)
    req_h = int(options.get("height", 0) or 0)
    keep_aspect = bool(options.get("keep_aspect", True))

    artifacts: list[OutputArtifact] = []
    final_dims: list[str] = []

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 15 + int(((idx + 1) / max(len(input_paths), 1)) * 80)
        report_progress(progress_cb, pct, f"Resizing {src.name}...", f"جارٍ تغيير أبعاد {src.name}...")

        pil_fmt, ext, mime = _format_from_path(src)
        img = load_image_exif_corrected(src)
        orig_w, orig_h = img.size

        if mode == "percent" or (req_w <= 0 and req_h <= 0):
            new_w = max(1, int(round(orig_w * (percent / 100.0))))
            new_h = max(1, int(round(orig_h * (percent / 100.0))))
        else:
            if req_w > 0 and req_h > 0:
                if keep_aspect:
                    # Respect primary width if slightly skewed, otherwise keep exact user-locked pair
                    new_w = req_w
                    new_h = req_h
                else:
                    new_w, new_h = req_w, req_h
            elif req_w > 0:
                new_w = req_w
                new_h = max(1, int(round(orig_h * (req_w / float(orig_w))))) if keep_aspect else orig_h
            else:
                new_h = req_h
                new_w = max(1, int(round(orig_w * (req_h / float(orig_h))))) if keep_aspect else orig_w

        new_w = max(1, min(12000, new_w))
        new_h = max(1, min(12000, new_h))

        resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
        out_path = unique_path(output_dir, f"{src.stem}_{new_w}x{new_h}.{ext}")
        _save_image_in_format(resized, out_path, pil_fmt, quality=92)
        final_dims.append(f"{new_w}x{new_h}")
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Resized {len(artifacts)} image(s) ({', '.join(final_dims)}).",
        message_ar=f"تم تعديل أبعاد {len(artifacts)} صورة ({', '.join(final_dims)}).",
        stats={"dimensions": final_dims},
    )


# ---------------------------------------------------------------------------
# 4. Crop Image
# ---------------------------------------------------------------------------

def run_crop_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    normalized = bool(options.get("normalized", True))
    raw_x = float(options.get("x", 0.0) or 0.0)
    raw_y = float(options.get("y", 0.0) or 0.0)
    raw_w = float(options.get("width", 1.0) if options.get("width") is not None else 1.0)
    raw_h = float(options.get("height", 1.0) if options.get("height") is not None else 1.0)

    artifacts: list[OutputArtifact] = []
    cropped_dims: list[str] = []

    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 15 + int(((idx + 1) / max(len(input_paths), 1)) * 80)
        report_progress(progress_cb, pct, f"Cropping {src.name}...", f"جارٍ قص الصورة {src.name}...")

        pil_fmt, ext, mime = _format_from_path(src)
        img = load_image_exif_corrected(src)
        iw, ih = img.size

        if normalized:
            left = max(0, min(iw - 1, int(round(raw_x * iw))))
            top = max(0, min(ih - 1, int(round(raw_y * ih))))
            right = max(left + 1, min(iw, int(round((raw_x + raw_w) * iw))))
            bottom = max(top + 1, min(ih, int(round((raw_y + raw_h) * ih))))
        else:
            left = max(0, min(iw - 1, int(round(raw_x))))
            top = max(0, min(ih - 1, int(round(raw_y))))
            right = max(left + 1, min(iw, left + max(1, int(round(raw_w)))))
            bottom = max(top + 1, min(ih, top + max(1, int(round(raw_h)))))

        cropped = img.crop((left, top, right, bottom))
        out_path = unique_path(output_dir, f"{src.stem}_cropped.{ext}")
        _save_image_in_format(cropped, out_path, pil_fmt, quality=92)
        cropped_dims.append(f"{cropped.width}x{cropped.height}")
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Cropped {len(artifacts)} image(s) ({', '.join(cropped_dims)}).",
        message_ar=f"تم قص {len(artifacts)} صورة ({', '.join(cropped_dims)}).",
        stats={"dimensions": cropped_dims},
    )


# ---------------------------------------------------------------------------
# 5. Rotate & Flip Image
# ---------------------------------------------------------------------------

def run_rotate_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    angle = float(options.get("angle", 90) if options.get("angle") is not None else 90)
    flip_h = bool(options.get("flip_horizontal", False))
    flip_v = bool(options.get("flip_vertical", False))

    artifacts: list[OutputArtifact] = []
    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 15 + int(((idx + 1) / max(len(input_paths), 1)) * 80)
        report_progress(progress_cb, pct, f"Transforming {src.name}...", f"جارٍ تدوير وعكس {src.name}...")

        pil_fmt, ext, mime = _format_from_path(src)
        img = load_image_exif_corrected(src)

        if flip_h:
            img = ImageOps.mirror(img)
        if flip_v:
            img = ImageOps.flip(img)

        norm_angle = angle % 360
        if norm_angle != 0:
            # Negative angle matches clockwise CSS rotate(deg) preview
            fill = (255, 255, 255, 0) if "A" in img.getbands() else (255, 255, 255)
            img = img.rotate(-norm_angle, expand=True, resample=Image.Resampling.BICUBIC, fillcolor=fill)

        out_path = unique_path(output_dir, f"{src.stem}_rotated.{ext}")
        _save_image_in_format(img, out_path, pil_fmt, quality=92)
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Rotated/flipped {len(artifacts)} image(s).",
        message_ar=f"تم تدوير/عكس {len(artifacts)} صورة بنجاح.",
        stats={"angle": angle, "flip_horizontal": flip_h, "flip_vertical": flip_v},
    )


# ---------------------------------------------------------------------------
# 6. Enhance Image
# ---------------------------------------------------------------------------

def run_enhance_image(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    sharpness = max(0.2, min(3.0, float(options.get("sharpness", 1.4) or 1.4)))
    contrast = max(0.2, min(3.0, float(options.get("contrast", 1.15) or 1.15)))
    brightness = max(0.2, min(3.0, float(options.get("brightness", 1.05) or 1.05)))
    autocontrast = bool(options.get("autocontrast", True))
    upscale_2x = bool(options.get("upscale_2x", False))

    artifacts: list[OutputArtifact] = []
    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 15 + int(((idx + 1) / max(len(input_paths), 1)) * 80)
        report_progress(progress_cb, pct, f"Enhancing {src.name}...", f"جارٍ تحسين جودة {src.name}...")

        pil_fmt, ext, mime = _format_from_path(src)
        img = load_image_exif_corrected(src)

        alpha_band = img.getchannel("A") if "A" in img.getbands() else None
        rgb = img.convert("RGB")

        if autocontrast:
            rgb = ImageOps.autocontrast(rgb, cutoff=0.5)
        if abs(brightness - 1.0) > 1e-3:
            rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
        if abs(contrast - 1.0) > 1e-3:
            rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
        if abs(sharpness - 1.0) > 1e-3:
            rgb = ImageEnhance.Sharpness(rgb).enhance(sharpness)

        if upscale_2x:
            new_size = (min(12000, rgb.width * 2), min(12000, rgb.height * 2))
            rgb = rgb.resize(new_size, Image.Resampling.LANCZOS)
            rgb = rgb.filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=2))
            if alpha_band is not None:
                alpha_band = alpha_band.resize(new_size, Image.Resampling.LANCZOS)

        if alpha_band is not None:
            out_img = rgb.convert("RGBA")
            out_img.putalpha(alpha_band)
        else:
            out_img = rgb

        out_path = unique_path(output_dir, f"{src.stem}_enhanced.{ext}")
        _save_image_in_format(out_img, out_path, pil_fmt, quality=94)
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type=mime,
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Enhanced {len(artifacts)} image(s).",
        message_ar=f"تم تحسين جودة {len(artifacts)} صورة بنجاح.",
        stats={"upscale_2x": upscale_2x, "autocontrast": autocontrast},
    )


# ---------------------------------------------------------------------------
# 7. Remove Background (rembg)
# ---------------------------------------------------------------------------

def _pick_rembg_model(requested_model: Optional[str] = None) -> str:
    if requested_model:
        return requested_model
    u2net_home = Path(os.environ.get("U2NET_HOME") or (Path.home() / ".u2net"))
    rembg_home = Path(os.environ.get("REMBG_HOME") or (Path.home() / ".rembg"))
    for candidate in ("u2net", "u2netp", "isnet-general-use", "bria-rmbg", "silueta"):
        if (u2net_home / f"{candidate}.onnx").exists() or (rembg_home / "models" / candidate / f"{candidate}.onnx").exists():
            return candidate
    return "u2netp"


def run_remove_background(
    input_paths: list[Path],
    output_dir: Path,
    options: dict[str, Any],
    progress_cb: Optional[ProgressCallback] = None,
    cancel_check: Optional[CancelCheck] = None,
) -> ToolResult:
    if importlib.util.find_spec("rembg") is None:
        raise RuntimeError(
            "Background removal requires the 'rembg' library, which is not installed in this environment."
        )

    report_progress(progress_cb, 15, "Loading AI segmentation engine (rembg)...", "جارٍ تهيئة محرك إزالة الخلفية (rembg)...")
    try:
        from rembg import new_session, remove
    except Exception as exc:
        raise RuntimeError(f"Unable to initialize rembg background removal engine: {exc}") from exc

    model_name = _pick_rembg_model(options.get("model"))
    session = _REMBG_SESSIONS.get(model_name)
    if session is None:
        try:
            session = new_session(model_name)
            _REMBG_SESSIONS[model_name] = session
        except Exception as exc:
            raise RuntimeError(
                f"Background removal model '{model_name}' could not be loaded or downloaded "
                f"(offline environment or network error): {exc}. "
                f"To use offline, place '{model_name}.onnx' in ~/.u2net/."
            ) from exc

    artifacts: list[OutputArtifact] = []
    total = len(input_paths)
    for idx, src in enumerate(input_paths):
        check_cancel(cancel_check)
        pct = 25 + int(((idx + 1) / max(total, 1)) * 70)
        report_progress(
            progress_cb,
            pct,
            f"Removing background from {src.name}...",
            f"جارٍ إزالة خلفية {src.name}...",
        )
        img = load_image_exif_corrected(src).convert("RGBA")
        cutout = remove(img, session=session)
        if not isinstance(cutout, Image.Image):
            cutout = Image.open(io.BytesIO(cutout))
        cutout = cutout.convert("RGBA")

        out_path = unique_path(output_dir, f"{src.stem}_nobg.png")
        cutout.save(out_path, format="PNG", optimize=True)
        artifacts.append(
            OutputArtifact(
                filename=out_path.name,
                path=str(out_path),
                mime_type="image/png",
                size_bytes=out_path.stat().st_size,
            )
        )

    return ToolResult(
        artifacts=artifacts,
        message=f"Removed background from {len(artifacts)} image(s) as transparent PNG.",
        message_ar=f"تمت إزالة خلفية {len(artifacts)} صورة بصيغة PNG شفافة.",
        stats={"model": model_name, "has_alpha": True},
    )
