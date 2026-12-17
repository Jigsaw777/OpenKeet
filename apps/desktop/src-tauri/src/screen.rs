//! One still of the screen for the answer model, taken only when the user asks. It never holds
//! an OpenKeet window: the caller excludes them from capture first, and the window picked as
//! the target is never one of OpenKeet's own.

use serde::Deserialize;

/// Pending snapshots held at once.
pub const MAX_SNAPSHOTS: usize = 4;
/// Claude reads images up to 2576 px on the long edge and scales larger ones down itself, as
/// do the OpenAI and Ollama routes. Text stays legible: crop first, then scale only past this.
#[cfg_attr(not(windows), allow(dead_code))]
const MAX_EDGE: i32 = 2_576;
/// Under every route's per-image limit; Claude's is 10 MB once base64-encoded.
pub const MAX_PNG_BYTES: usize = 5_000_000;
#[cfg_attr(not(windows), allow(dead_code))]
const THUMBNAIL_EDGE: i32 = 320;

/// What a snapshot shows.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Target {
    /// The window in front of OpenKeet, cropped to its frame.
    #[default]
    Window,
    /// The whole monitor that window is on.
    Screen,
}

pub struct Still {
    pub width: u32,
    pub height: u32,
    pub png: Vec<u8>,
    pub thumbnail: Vec<u8>,
}

#[cfg(not(windows))]
pub fn grab(_: Target) -> Result<Still, String> {
    Err("Screen snapshots are available on Windows.".into())
}

/// Copies the target from the composed desktop. Call it only after OpenKeet's windows are
/// excluded from capture.
#[cfg(windows)]
pub fn grab(target: Target) -> Result<Still, String> {
    use windows::Win32::{
        Foundation::RECT,
        Graphics::{
            Dwm::DwmFlush,
            Gdi::{
                GetDC, GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTOPRIMARY,
                MONITORINFO, MonitorFromPoint, MonitorFromWindow, ReleaseDC,
            },
        },
        UI::WindowsAndMessaging::{
            GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
            SM_YVIRTUALSCREEN,
        },
    };

    let window = front_window();
    // SAFETY: plain reads of monitor geometry. The window handle may close meanwhile; Windows
    // then answers for the nearest or primary monitor.
    let monitor = unsafe {
        let monitor = match window {
            Some((hwnd, _)) => MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST),
            None => MonitorFromPoint(Default::default(), MONITOR_DEFAULTTOPRIMARY),
        };
        let mut info = MONITORINFO {
            cbSize: size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        GetMonitorInfoW(monitor, &mut info)
            .ok()
            .map_err(|_| "Windows could not read the screen layout.")?;
        info.rcMonitor
    };
    let area = match (target, window) {
        (Target::Window, Some((_, frame))) => frame,
        _ => monitor,
    };
    // Monitors left of or above the primary one have negative coordinates. Clip to the desktop
    // that exists: past its edge GDI copies black.
    // SAFETY: GetSystemMetrics has no preconditions.
    let desktop = unsafe {
        let (x, y) = (
            GetSystemMetrics(SM_XVIRTUALSCREEN),
            GetSystemMetrics(SM_YVIRTUALSCREEN),
        );
        RECT {
            left: x,
            top: y,
            right: x + GetSystemMetrics(SM_CXVIRTUALSCREEN),
            bottom: y + GetSystemMetrics(SM_CYVIRTUALSCREEN),
        }
    };
    let area = RECT {
        left: area.left.max(desktop.left),
        top: area.top.max(desktop.top),
        right: area.right.min(desktop.right),
        bottom: area.bottom.min(desktop.bottom),
    };
    let (width, height) = (area.right - area.left, area.bottom - area.top);
    if width < 1 || height < 1 {
        return Err("There is nothing on screen to capture.".into());
    }
    // The exclusion applies from the next frame Windows composes. Wait for it.
    // SAFETY: DwmFlush only waits for composition.
    let _ = unsafe { DwmFlush() };
    // SAFETY: the screen DC is released below whatever happens in between.
    let screen = unsafe { GetDC(None) };
    let still = (|| {
        let fit = |edge: i32| -> (i32, i32) {
            let scale = (edge as f64 / width.max(height) as f64).min(1.0);
            (
                ((width as f64 * scale).round() as i32).max(1),
                ((height as f64 * scale).round() as i32).max(1),
            )
        };
        let (w, h) = fit(MAX_EDGE);
        let picture = Canvas::draw(screen, area, w, h)?;
        let (tw, th) = fit(THUMBNAIL_EDGE);
        let whole = RECT {
            left: 0,
            top: 0,
            right: w,
            bottom: h,
        };
        let thumbnail = encode(&Canvas::draw(picture.dc, whole, tw, th)?.rgb()?, tw, th)?;
        // Most screens compress far below the cap. A busy photo can need a smaller copy.
        let mut png = encode(&picture.rgb()?, w, h)?;
        let (mut w, mut h) = (w, h);
        while png.len() > MAX_PNG_BYTES {
            (w, h) = (w * 3 / 4, h * 3 / 4);
            png = encode(&Canvas::draw(picture.dc, whole, w, h)?.rgb()?, w, h)?;
        }
        Ok(Still {
            width: w as u32,
            height: h as u32,
            png,
            thumbnail,
        })
    })();
    // SAFETY: the DC came from GetDC(None) above.
    unsafe { ReleaseDC(None, screen) };
    still
}

/// The window the user was working in: the foreground one unless it is OpenKeet's, otherwise
/// the first eligible window in z-order, preferring ones that are not always on top.
#[cfg(windows)]
fn front_window() -> Option<(
    windows::Win32::Foundation::HWND,
    windows::Win32::Foundation::RECT,
)> {
    use windows::{
        Win32::{
            Foundation::{HWND, LPARAM},
            UI::WindowsAndMessaging::{EnumWindows, GetForegroundWindow},
        },
        core::BOOL,
    };

    // SAFETY: reads the current foreground window handle.
    let foreground = unsafe { GetForegroundWindow() };
    if let Some((rect, _)) = eligible(foreground) {
        return Some((foreground, rect));
    }
    unsafe extern "system" fn visit(hwnd: HWND, found: LPARAM) -> BOOL {
        // SAFETY: `found` points at the vector below for the whole enumeration.
        let found =
            unsafe { &mut *(found.0 as *mut Vec<(HWND, windows::Win32::Foundation::RECT, bool)>) };
        if let Some((rect, topmost)) = eligible(hwnd) {
            found.push((hwnd, rect, topmost));
        }
        BOOL(1)
    }
    let mut found: Vec<(HWND, windows::Win32::Foundation::RECT, bool)> = Vec::new();
    // SAFETY: the callback only touches `found`, which outlives the call.
    let _ = unsafe { EnumWindows(Some(visit), LPARAM(&mut found as *mut _ as isize)) };
    let pick = found
        .iter()
        .find(|(_, _, topmost)| !topmost)
        .or(found.first())?;
    Some((pick.0, pick.1))
}

/// A visible, uncloaked, unminimized app window of another process: its frame, and whether it
/// stays on top.
#[cfg(windows)]
fn eligible(
    hwnd: windows::Win32::Foundation::HWND,
) -> Option<(windows::Win32::Foundation::RECT, bool)> {
    use windows::Win32::{
        Foundation::RECT,
        Graphics::Dwm::{DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute},
        UI::WindowsAndMessaging::{
            GWL_EXSTYLE, GetClassNameW, GetWindowLongPtrW, GetWindowThreadProcessId, IsIconic,
            IsWindowVisible, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
        },
    };

    if hwnd.is_invalid() {
        return None;
    }
    // SAFETY: read-only queries on a window handle; a closed window just fails them.
    unsafe {
        if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
            return None;
        }
        let mut process = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut process));
        // Every OpenKeet window, whatever the screen-share privacy setting.
        if process == 0 || process == std::process::id() {
            return None;
        }
        let style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if style & WS_EX_TOOLWINDOW.0 != 0 {
            return None;
        }
        let mut name = [0u16; 32];
        let length = GetClassNameW(hwnd, &mut name).max(0) as usize;
        let class = String::from_utf16_lossy(&name[..length]);
        if class.starts_with("Shell_") && class.ends_with("TrayWnd") {
            return None;
        }
        let mut cloaked = 0u32;
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            (&mut cloaked as *mut u32).cast(),
            size_of::<u32>() as u32,
        )
        .is_ok()
            && cloaked != 0
        {
            return None;
        }
        // The visible frame, without the invisible resize border.
        let mut frame = RECT::default();
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            (&mut frame as *mut RECT).cast(),
            size_of::<RECT>() as u32,
        )
        .ok()?;
        (frame.right - frame.left >= 64 && frame.bottom - frame.top >= 64)
            .then_some((frame, style & WS_EX_TOPMOST.0 != 0))
    }
}

/// A bitmap in a memory DC, freed on drop.
#[cfg(windows)]
struct Canvas {
    dc: windows::Win32::Graphics::Gdi::HDC,
    bitmap: windows::Win32::Graphics::Gdi::HBITMAP,
    previous: windows::Win32::Graphics::Gdi::HGDIOBJ,
    width: i32,
    height: i32,
}

#[cfg(windows)]
impl Canvas {
    /// Copies `from` on `source` into a new `width` × `height` bitmap, averaging pixels when it
    /// shrinks.
    fn draw(
        source: windows::Win32::Graphics::Gdi::HDC,
        from: windows::Win32::Foundation::RECT,
        width: i32,
        height: i32,
    ) -> Result<Self, String> {
        use windows::Win32::Graphics::Gdi::{
            BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, HALFTONE, SRCCOPY, SelectObject,
            SetBrushOrgEx, SetStretchBltMode, StretchBlt,
        };

        let (w, h) = (from.right - from.left, from.bottom - from.top);
        // SAFETY: the DC and bitmap belong to the returned canvas, which frees them.
        unsafe {
            let dc = CreateCompatibleDC(Some(source));
            let bitmap = CreateCompatibleBitmap(source, width, height);
            let previous = SelectObject(dc, bitmap.into());
            let canvas = Self {
                dc,
                bitmap,
                previous,
                width,
                height,
            };
            let copied = if (w, h) == (width, height) {
                BitBlt(dc, 0, 0, w, h, Some(source), from.left, from.top, SRCCOPY).is_ok()
            } else {
                SetStretchBltMode(dc, HALFTONE);
                let _ = SetBrushOrgEx(dc, 0, 0, None);
                StretchBlt(
                    dc,
                    0,
                    0,
                    width,
                    height,
                    Some(source),
                    from.left,
                    from.top,
                    w,
                    h,
                    SRCCOPY,
                )
                .as_bool()
            };
            if !copied {
                return Err("Windows could not copy the screen.".into());
            }
            Ok(canvas)
        }
    }

    /// Top-down RGB rows.
    fn rgb(&self) -> Result<Vec<u8>, String> {
        use windows::Win32::Graphics::Gdi::{
            BI_RGB, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, GetDIBits,
        };

        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: self.width,
                // Negative: rows from the top.
                biHeight: -self.height,
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bgra = vec![0u8; self.width as usize * self.height as usize * 4];
        // SAFETY: the buffer holds exactly `height` rows of 32-bit pixels.
        let rows = unsafe {
            GetDIBits(
                self.dc,
                self.bitmap,
                0,
                self.height as u32,
                Some(bgra.as_mut_ptr().cast()),
                &mut info,
                DIB_RGB_COLORS,
            )
        };
        if rows != self.height {
            return Err("Windows could not read the screen copy.".into());
        }
        Ok(bgra
            .as_chunks::<4>()
            .0
            .iter()
            .flat_map(|[blue, green, red, _]| [*red, *green, *blue])
            .collect())
    }
}

#[cfg(windows)]
impl Drop for Canvas {
    fn drop(&mut self) {
        use windows::Win32::Graphics::Gdi::{DeleteDC, DeleteObject, SelectObject};
        // SAFETY: restores the DC's original bitmap before deleting both objects it created.
        unsafe {
            SelectObject(self.dc, self.previous);
            let _ = DeleteObject(self.bitmap.into());
            let _ = DeleteDC(self.dc);
        }
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
fn encode(rgb: &[u8], width: i32, height: i32) -> Result<Vec<u8>, String> {
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width as u32, height as u32);
    encoder.set_color(png::ColorType::Rgb);
    encoder.set_depth(png::BitDepth::Eight);
    encoder.set_compression(png::Compression::Fast);
    encoder
        .write_header()
        .and_then(|mut writer| {
            writer.write_image_data(rgb)?;
            writer.finish()
        })
        .map_err(|_| "Could not encode the snapshot.")?;
    Ok(png)
}
