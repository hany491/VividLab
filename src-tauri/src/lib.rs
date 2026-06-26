use image::{DynamicImage, GenericImageView, ImageBuffer, Rgba};
use serde::Deserialize;
use std::{fs, path::PathBuf};
use uuid::Uuid;

#[derive(Debug, Deserialize)]
struct ProcessParams {
    brightness: i32,
    contrast: f32,
    saturation: f32,
    blur: f32,
    sharpen: f32,
    preset: String,
}

#[tauri::command]
fn process_image(input_path: String, params: ProcessParams) -> Result<String, String> {
    let img = image::open(&input_path).map_err(|e| e.to_string())?;
    let processed = apply_pipeline(img, &params);
    let mut out = cache_dir()?;
    out.push(format!("vividlab-{}.png", Uuid::new_v4()));
    processed.save(&out).map_err(|e| e.to_string())?;
    Ok(out.to_string_lossy().to_string())
}

#[tauri::command]
fn export_image(input_path: String, output_path: String) -> Result<String, String> {
    fs::copy(&input_path, &output_path).map_err(|e| e.to_string())?;
    Ok(output_path)
}

fn apply_pipeline(mut img: DynamicImage, params: &ProcessParams) -> DynamicImage {
    match params.preset.as_str() {
        "cinematic" => { img = img.adjust_contrast(28.0).brighten(-6); img = saturate(img, 0.88); }
        "vivid" => { img = img.adjust_contrast(18.0).brighten(6); img = saturate(img, 1.35); }
        "mono" => { img = img.grayscale().adjust_contrast(22.0); }
        "dream" => { img = img.blur(1.2).brighten(10); img = saturate(img, 1.12); }
        _ => {}
    }
    if params.brightness != 0 { img = img.brighten(params.brightness); }
    if params.contrast.abs() > f32::EPSILON { img = img.adjust_contrast(params.contrast); }
    if (params.saturation - 1.0).abs() > f32::EPSILON { img = saturate(img, params.saturation); }
    if params.blur > 0.0 { img = img.blur(params.blur); }
    if params.sharpen > 0.0 { img = img.unsharpen(params.sharpen, 1); }
    img
}

fn saturate(img: DynamicImage, factor: f32) -> DynamicImage {
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut out: ImageBuffer<Rgba<u8>, Vec<u8>> = ImageBuffer::new(w, h);
    for (x, y, pixel) in rgba.enumerate_pixels() {
        let [r, g, b, a] = pixel.0;
        let rf = r as f32;
        let gf = g as f32;
        let bf = b as f32;
        let gray = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        let nr = (gray + (rf - gray) * factor).clamp(0.0, 255.0) as u8;
        let ng = (gray + (gf - gray) * factor).clamp(0.0, 255.0) as u8;
        let nb = (gray + (bf - gray) * factor).clamp(0.0, 255.0) as u8;
        out.put_pixel(x, y, Rgba([nr, ng, nb, a]));
    }
    DynamicImage::ImageRgba8(out)
}

fn cache_dir() -> Result<PathBuf, String> {
    let mut dir = dirs::cache_dir().ok_or("Could not locate cache directory")?;
    dir.push("vividlab");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![process_image, export_image])
        .run(tauri::generate_context!())
        .expect("error while running VividLab");
}
