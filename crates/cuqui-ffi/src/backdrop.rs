//! Native Windows DirectComposition / Windows.UI.Composition desktop backdrop engine.
//!
//! Renders a synchronized, click-through companion HWND directly behind Firefox's window
//! using `Compositor::CreateHostBackdropBrush()` with:
//! - True adjustable GPU `CLSID_D2D1GaussianBlur` radius (0px–45px)
//! - Vibrant `CLSID_D2D1Saturation` amplification (eliminating Windows 11 Acrylic's milky wash)
//! - Optional cursor-reactive desktop refraction lens (`HostBackdropBrush` magnification +
//!   radial gradient mask + luminous Fresnel sheen)

#![cfg(windows)]

use std::collections::HashMap;
use std::ffi::c_void;
use std::sync::{Mutex, OnceLock};
use std::thread;

use windows::core::{implement, Error, GUID, HSTRING, Interface, PCWSTR, Result};
use windows::Foundation::Collections::{IIterable, IIterable_Impl, IIterator, IIterator_Impl};
use windows::Foundation::Numerics::Vector2;
use windows::Foundation::{IPropertyValue, PropertyValue};
use windows::Graphics::Effects::{
    IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectSource_Impl, IGraphicsEffect_Impl,
};
use windows::System::DispatcherQueueController;
use windows::UI::Color;
use windows::UI::Composition::Desktop::DesktopWindowTarget;
use windows::UI::Composition::{
    CompositionBackdropBrush, CompositionEffectBrush, CompositionEffectSourceParameter,
    CompositionMappingMode, CompositionMaskBrush, CompositionRadialGradientBrush, Compositor,
    ContainerVisual, SpriteVisual,
};
use windows::Win32::Foundation::{
    E_BOUNDS, E_INVALIDARG, FALSE, HWND, LPARAM, LRESULT, RECT, TRUE, WPARAM,
};
use windows::Win32::Graphics::Direct2D::{
    CLSID_D2D1GaussianBlur, CLSID_D2D1Saturation, D2D1_GAUSSIANBLUR_OPTIMIZATION_BALANCED,
    D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION, D2D1_SATURATION_PROP_SATURATION,
};
use windows::Win32::Graphics::Dwm::{
    DwmEnableBlurBehindWindow, DwmGetWindowAttribute, DwmSetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS,
    DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_HOSTBACKDROPBRUSH, DWMWA_WINDOW_CORNER_PREFERENCE,
    DWMWCP_DONOTROUND, DWMWCP_ROUND, DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND,
};
use windows::Win32::Graphics::Gdi::{CreateRectRgn, DeleteObject};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::WinRT::Composition::ICompositorDesktopInterop;
use windows::Win32::System::WinRT::Graphics::Direct2D::{
    IGraphicsEffectD2D1Interop, IGraphicsEffectD2D1Interop_Impl,
    GRAPHICS_EFFECT_PROPERTY_MAPPING, GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT,
};
use windows::Win32::System::WinRT::{
    CreateDispatcherQueueController, DispatcherQueueOptions, RoInitialize,
    DQTAT_COM_NONE, DQTYPE_THREAD_CURRENT, RO_INIT_SINGLETHREADED,
};
use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, GetWindowRect,
    IsIconic, IsWindow, IsWindowVisible, IsZoomed, PostMessageW, RegisterClassW, SendMessageW,
    SetWindowPos, ShowWindow, TranslateMessage, HWND_MESSAGE, MSG, SWP_ASYNCWINDOWPOS,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOWNOACTIVATE,
    WM_ACTIVATE, WM_APP, WM_EXITSIZEMOVE, WM_MOVE, WM_NCDESTROY, WM_SHOWWINDOW, WM_SIZE,
    WM_WINDOWPOSCHANGED, WNDCLASSW, WS_EX_NOACTIVATE, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW,
    WS_EX_TRANSPARENT, WS_POPUP,
};

const SUBCLASS_ID: usize = 0x4351_4C47; // "CQLG"
const WM_CUQUI_CREATE: u32 = WM_APP + 1;
const WM_CUQUI_UPDATE: u32 = WM_APP + 2;
const WM_CUQUI_RESIZE: u32 = WM_APP + 3;
const WM_CUQUI_POINTER: u32 = WM_APP + 4;
const WM_CUQUI_DESTROY: u32 = WM_APP + 5;

// ---------------------------------------------------------------------------
// Minimal WinRT IIterable<HSTRING> / IIterator<HSTRING> for animated effect props
// ---------------------------------------------------------------------------

#[implement(IIterator<HSTRING>)]
struct StringIterator {
    items: Vec<HSTRING>,
    index: Mutex<usize>,
}

impl IIterator_Impl<HSTRING> for StringIterator_Impl {
    fn Current(&self) -> Result<HSTRING> {
        let idx = *self.index.lock().unwrap();
        self.items.get(idx).cloned().ok_or_else(|| Error::from(E_BOUNDS))
    }

    fn HasCurrent(&self) -> Result<bool> {
        let idx = *self.index.lock().unwrap();
        Ok(idx < self.items.len())
    }

    fn MoveNext(&self) -> Result<bool> {
        let mut idx = self.index.lock().unwrap();
        if *idx < self.items.len() {
            *idx += 1;
        }
        Ok(*idx < self.items.len())
    }

    fn GetMany(&self, items: &mut [HSTRING]) -> Result<u32> {
        let mut idx = self.index.lock().unwrap();
        let mut count = 0;
        for slot in items.iter_mut() {
            if let Some(val) = self.items.get(*idx) {
                *slot = val.clone();
                *idx += 1;
                count += 1;
            } else {
                break;
            }
        }
        Ok(count)
    }
}

#[implement(IIterable<HSTRING>)]
struct StringList {
    items: Vec<HSTRING>,
}

impl IIterable_Impl<HSTRING> for StringList_Impl {
    fn First(&self) -> Result<IIterator<HSTRING>> {
        Ok(StringIterator {
            items: self.items.clone(),
            index: Mutex::new(0),
        }
        .into())
    }
}

// ---------------------------------------------------------------------------
// D2D1 Effect Interop: GaussianBlur & Saturation for Windows.UI.Composition
// ---------------------------------------------------------------------------

#[implement(IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectD2D1Interop)]
struct GaussianBlurEffect {
    name: Mutex<HSTRING>,
    blur_amount: f32,
    source: IGraphicsEffectSource,
}

impl IGraphicsEffectSource_Impl for GaussianBlurEffect_Impl {}

impl IGraphicsEffect_Impl for GaussianBlurEffect_Impl {
    fn Name(&self) -> Result<HSTRING> {
        Ok(self.name.lock().unwrap().clone())
    }
    fn SetName(&self, name: &HSTRING) -> Result<()> {
        *self.name.lock().unwrap() = name.clone();
        Ok(())
    }
}

impl IGraphicsEffectD2D1Interop_Impl for GaussianBlurEffect_Impl {
    fn GetEffectId(&self) -> Result<GUID> {
        Ok(CLSID_D2D1GaussianBlur)
    }

    fn GetNamedPropertyMapping(
        &self,
        name: &PCWSTR,
        index: *mut u32,
        mapping: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING,
    ) -> Result<()> {
        let prop = unsafe { name.to_string().unwrap_or_default() };
        if prop == "BlurAmount" {
            unsafe {
                *index = D2D1_GAUSSIANBLUR_PROP_STANDARD_DEVIATION.0 as u32;
                *mapping = GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT;
            }
            Ok(())
        } else {
            Err(Error::from(E_INVALIDARG))
        }
    }

    fn GetPropertyCount(&self) -> Result<u32> {
        Ok(3)
    }

    fn GetProperty(&self, index: u32) -> Result<IPropertyValue> {
        let obj = match index {
            0 => PropertyValue::CreateSingle(self.blur_amount)?,
            1 => PropertyValue::CreateUInt32(D2D1_GAUSSIANBLUR_OPTIMIZATION_BALANCED.0 as u32)?,
            2 => PropertyValue::CreateUInt32(1)?, // D2D1_BORDER_MODE_HARD
            _ => return Err(Error::from(E_INVALIDARG)),
        };
        obj.cast()
    }

    fn GetSource(&self, index: u32) -> Result<IGraphicsEffectSource> {
        if index == 0 {
            Ok(self.source.clone())
        } else {
            Err(Error::from(E_INVALIDARG))
        }
    }

    fn GetSourceCount(&self) -> Result<u32> {
        Ok(1)
    }
}

#[implement(IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectD2D1Interop)]
struct SaturationEffect {
    name: Mutex<HSTRING>,
    saturation: f32,
    source: IGraphicsEffectSource,
}

impl IGraphicsEffectSource_Impl for SaturationEffect_Impl {}

impl IGraphicsEffect_Impl for SaturationEffect_Impl {
    fn Name(&self) -> Result<HSTRING> {
        Ok(self.name.lock().unwrap().clone())
    }
    fn SetName(&self, name: &HSTRING) -> Result<()> {
        *self.name.lock().unwrap() = name.clone();
        Ok(())
    }
}

impl IGraphicsEffectD2D1Interop_Impl for SaturationEffect_Impl {
    fn GetEffectId(&self) -> Result<GUID> {
        Ok(CLSID_D2D1Saturation)
    }

    fn GetNamedPropertyMapping(
        &self,
        name: &PCWSTR,
        index: *mut u32,
        mapping: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING,
    ) -> Result<()> {
        let prop = unsafe { name.to_string().unwrap_or_default() };
        if prop == "Saturation" {
            unsafe {
                *index = D2D1_SATURATION_PROP_SATURATION.0 as u32;
                *mapping = GRAPHICS_EFFECT_PROPERTY_MAPPING_DIRECT;
            }
            Ok(())
        } else {
            Err(Error::from(E_INVALIDARG))
        }
    }

    fn GetPropertyCount(&self) -> Result<u32> {
        Ok(1)
    }

    fn GetProperty(&self, index: u32) -> Result<IPropertyValue> {
        if index == 0 {
            PropertyValue::CreateSingle(self.saturation)?.cast()
        } else {
            Err(Error::from(E_INVALIDARG))
        }
    }

    fn GetSource(&self, index: u32) -> Result<IGraphicsEffectSource> {
        if index == 0 {
            Ok(self.source.clone())
        } else {
            Err(Error::from(E_INVALIDARG))
        }
    }

    fn GetSourceCount(&self) -> Result<u32> {
        Ok(1)
    }
}

// ---------------------------------------------------------------------------
// Per-window Composition state (lives exclusively on the backdrop thread)
// ---------------------------------------------------------------------------

struct LensLayer {
    visual: SpriteVisual,
    effect_brush: CompositionEffectBrush,
    mask: CompositionRadialGradientBrush,
    sheen_visual: SpriteVisual,
    sheen_brush: CompositionRadialGradientBrush,
}

struct BackdropEntry {
    backdrop_hwnd: HWND,
    _target: DesktopWindowTarget,
    root: ContainerVisual,
    base_visual: SpriteVisual,
    base_brush: CompositionEffectBrush,
    lens: Option<LensLayer>,
    blur_radius: f32,
    reactive: bool,
    width: f32,
    height: f32,
}

struct CompositorState {
    _dq: DispatcherQueueController,
    compositor: Compositor,
    entries: HashMap<usize, BackdropEntry>,
}

struct CreateRequest {
    browser_hwnd: usize,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    blur_radius: f32,
    reactive: bool,
    maximized: bool,
    visible: bool,
    out_backdrop_hwnd: usize,
}

struct UpdateRequest {
    browser_hwnd: usize,
    blur_radius: f32,
    reactive: bool,
}

struct ResizeRequest {
    browser_hwnd: usize,
    w: i32,
    h: i32,
    maximized: bool,
}

struct PointerRequest {
    browser_hwnd: usize,
    x: f32,
    y: f32,
    active: bool,
}

struct SharedMap {
    controller_hwnd: usize,
    /// Maps browser_hwnd -> backdrop_hwnd for instant UI-thread Z-order/rect sync.
    windows: Mutex<HashMap<usize, usize>>,
}

static SHARED: OnceLock<Option<SharedMap>> = OnceLock::new();

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn create_blur_sat_brush(
    compositor: &Compositor,
    backdrop: &CompositionBackdropBrush,
    blur_radius: f32,
    saturation: f32,
) -> Result<CompositionEffectBrush> {
    let source_param = CompositionEffectSourceParameter::Create(&HSTRING::from("backdrop"))?;
    let source_iface: IGraphicsEffectSource = source_param.cast()?;

    let blur: IGraphicsEffectSource = GaussianBlurEffect {
        name: Mutex::new(HSTRING::from("Blur")),
        blur_amount: blur_radius,
        source: source_iface,
    }
    .into();

    let sat: IGraphicsEffect = SaturationEffect {
        name: Mutex::new(HSTRING::from("Sat")),
        saturation,
        source: blur,
    }
    .into();

    let animatable: IIterable<HSTRING> = StringList {
        items: vec![HSTRING::from("Blur.BlurAmount")],
    }
    .into();

    let factory = compositor.CreateEffectFactoryWithProperties(&sat, &animatable)?;
    let brush = factory.CreateBrush()?;
    brush.SetSourceParameter(&HSTRING::from("backdrop"), backdrop)?;
    Ok(brush)
}

fn build_lens_layer(
    compositor: &Compositor,
    width: f32,
    height: f32,
    blur_radius: f32,
) -> Result<LensLayer> {
    let backdrop = compositor.CreateHostBackdropBrush()?;
    let cx = width * 0.5;
    let cy = height * 0.5;

    // Sharper, higher-saturation live desktop sample inside the reactive Liquid Glass lens.
    let lens_blur = (blur_radius * 0.25).clamp(0.0, 10.0);
    let effect_brush = create_blur_sat_brush(compositor, &backdrop, lens_blur, 1.95)?;

    let mask = compositor.CreateRadialGradientBrush()?;
    mask.SetMappingMode(CompositionMappingMode::Absolute)?;
    mask.SetEllipseCenter(Vector2 { X: cx, Y: cy })?;
    mask.SetEllipseRadius(Vector2 { X: 200.0, Y: 200.0 })?;
    let stops = mask.ColorStops()?;
    stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        0.0,
        Color { A: 240, R: 255, G: 255, B: 255 },
    )?)?;
    stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        0.5,
        Color { A: 130, R: 255, G: 255, B: 255 },
    )?)?;
    stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        1.0,
        Color { A: 0, R: 255, G: 255, B: 255 },
    )?)?;

    let mask_brush: CompositionMaskBrush = compositor.CreateMaskBrush()?;
    mask_brush.SetSource(&effect_brush)?;
    mask_brush.SetMask(&mask)?;

    let visual = compositor.CreateSpriteVisual()?;
    visual.SetSize(Vector2 { X: width, Y: height })?;
    visual.SetBrush(&mask_brush)?;
    visual.SetOpacity(0.0)?;

    // Soft caustic specular sheen following the pointer across the glass.
    let sheen_brush = compositor.CreateRadialGradientBrush()?;
    sheen_brush.SetMappingMode(CompositionMappingMode::Absolute)?;
    sheen_brush.SetEllipseCenter(Vector2 { X: cx, Y: cy })?;
    sheen_brush.SetEllipseRadius(Vector2 { X: 260.0, Y: 260.0 })?;
    let sheen_stops = sheen_brush.ColorStops()?;
    sheen_stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        0.0,
        Color { A: 22, R: 255, G: 255, B: 255 },
    )?)?;
    sheen_stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        0.48,
        Color { A: 8, R: 205, G: 235, B: 255 },
    )?)?;
    sheen_stops.Append(&compositor.CreateColorGradientStopWithOffsetAndColor(
        1.0,
        Color { A: 0, R: 255, G: 255, B: 255 },
    )?)?;

    let sheen_visual = compositor.CreateSpriteVisual()?;
    sheen_visual.SetSize(Vector2 { X: width, Y: height })?;
    sheen_visual.SetBrush(&sheen_brush)?;
    sheen_visual.SetOpacity(0.0)?;

    Ok(LensLayer {
        visual,
        effect_brush,
        mask,
        sheen_visual,
        sheen_brush,
    })
}

fn set_corner_preference(hwnd: HWND, maximized: bool) {
    let pref = if maximized { DWMWCP_DONOTROUND.0 } else { DWMWCP_ROUND.0 };
    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &pref as *const _ as *const c_void,
            std::mem::size_of::<i32>() as u32,
        );
    }
}

fn create_backdrop_entry(state: &mut CompositorState, req: &mut CreateRequest) -> Result<()> {
    let hinstance = unsafe { GetModuleHandleW(None)? };
    let class_name = wide("CuquiLiquidBackdrop");
    let backdrop_hwnd = unsafe {
        CreateWindowExW(
            WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            PCWSTR(class_name.as_ptr()),
            PCWSTR::null(),
            WS_POPUP,
            req.x,
            req.y,
            req.w.max(1),
            req.h.max(1),
            None,
            None,
            hinstance,
            None,
        )?
    };

    unsafe {
        let use_host: i32 = 1;
        let _ = DwmSetWindowAttribute(
            backdrop_hwnd,
            DWMWA_USE_HOSTBACKDROPBRUSH,
            &use_host as *const _ as *const c_void,
            std::mem::size_of::<i32>() as u32,
        );
    }
    set_corner_preference(backdrop_hwnd, req.maximized);

    let interop: ICompositorDesktopInterop = state.compositor.cast()?;
    let target = unsafe { interop.CreateDesktopWindowTarget(backdrop_hwnd, false)? };

    let w = req.w.max(1) as f32;
    let h = req.h.max(1) as f32;
    let root = state.compositor.CreateContainerVisual()?;
    root.SetSize(Vector2 { X: w, Y: h })?;

    let base_backdrop = state.compositor.CreateHostBackdropBrush()?;
    let base_brush = create_blur_sat_brush(&state.compositor, &base_backdrop, req.blur_radius, 1.65)?;
    let base_visual = state.compositor.CreateSpriteVisual()?;
    base_visual.SetSize(Vector2 { X: w, Y: h })?;
    base_visual.SetBrush(&base_brush)?;
    base_visual.SetOpacity(if req.blur_radius <= 0.01 {
        0.0
    } else {
        (req.blur_radius / 12.0).clamp(0.0, 1.0).powf(0.85)
    })?;

    let children = root.Children()?;
    children.InsertAtTop(&base_visual)?;

    let lens = build_lens_layer(&state.compositor, w, h, req.blur_radius).ok();
    if let Some(ref l) = lens {
        children.InsertAtTop(&l.visual)?;
        children.InsertAtTop(&l.sheen_visual)?;
    }

    target.SetRoot(&root)?;

    unsafe {
        if req.visible {
            let _ = ShowWindow(backdrop_hwnd, SW_SHOWNOACTIVATE);
            let _ = SetWindowPos(
                backdrop_hwnd,
                HWND(req.browser_hwnd as *mut c_void),
                req.x,
                req.y,
                req.w.max(1),
                req.h.max(1),
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }

    req.out_backdrop_hwnd = backdrop_hwnd.0 as usize;
    state.entries.insert(
        req.browser_hwnd,
        BackdropEntry {
            backdrop_hwnd,
            _target: target,
            root,
            base_visual,
            base_brush,
            lens,
            blur_radius: req.blur_radius,
            reactive: req.reactive,
            width: w,
            height: h,
        },
    );
    Ok(())
}

thread_local! {
    static COMP_STATE: std::cell::RefCell<Option<CompositorState>> = const { std::cell::RefCell::new(None) };
}

unsafe extern "system" fn controller_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CUQUI_CREATE => {
            let req = &mut *(lparam.0 as *mut CreateRequest);
            let ok = COMP_STATE.with(|cell| {
                if let Some(ref mut state) = *cell.borrow_mut() {
                    if let Some(old) = state.entries.remove(&req.browser_hwnd) {
                        let _ = DestroyWindow(old.backdrop_hwnd);
                    }
                    create_backdrop_entry(state, req).is_ok()
                } else {
                    false
                }
            });
            LRESULT(if ok { 1 } else { 0 })
        }
        WM_CUQUI_UPDATE => {
            let req = Box::from_raw(lparam.0 as *mut UpdateRequest);
            COMP_STATE.with(|cell| {
                if let Some(ref mut state) = *cell.borrow_mut() {
                    if let Some(entry) = state.entries.get_mut(&req.browser_hwnd) {
                        let blur = req.blur_radius.clamp(0.0, 45.0);
                        entry.blur_radius = blur;
                        entry.reactive = req.reactive;
                        let opacity = if blur <= 0.01 {
                            0.0
                        } else {
                            (blur / 12.0).clamp(0.0, 1.0).powf(0.85)
                        };
                        let _ = entry.base_visual.SetOpacity(opacity);
                        if let Ok(props) = entry.base_brush.Properties() {
                            let _ = props.InsertScalar(&HSTRING::from("Blur.BlurAmount"), blur);
                        }
                        if let Some(ref lens) = entry.lens {
                            if let Ok(props) = lens.effect_brush.Properties() {
                                let _ = props.InsertScalar(
                                    &HSTRING::from("Blur.BlurAmount"),
                                    (blur * 0.28).clamp(0.0, 12.0),
                                );
                            }
                            if !req.reactive {
                                let _ = lens.visual.SetOpacity(0.0);
                                let _ = lens.sheen_visual.SetOpacity(0.0);
                            }
                        }
                    }
                }
            });
            LRESULT(0)
        }
        WM_CUQUI_RESIZE => {
            let req = Box::from_raw(lparam.0 as *mut ResizeRequest);
            COMP_STATE.with(|cell| {
                if let Some(ref mut state) = *cell.borrow_mut() {
                    if let Some(entry) = state.entries.get_mut(&req.browser_hwnd) {
                        let w = req.w.max(1) as f32;
                        let h = req.h.max(1) as f32;
                        entry.width = w;
                        entry.height = h;
                        let sz = Vector2 { X: w, Y: h };
                        let _ = entry.root.SetSize(sz);
                        let _ = entry.base_visual.SetSize(sz);
                        if let Some(ref lens) = entry.lens {
                            let _ = lens.visual.SetSize(sz);
                            let _ = lens.sheen_visual.SetSize(sz);
                        }
                        set_corner_preference(entry.backdrop_hwnd, req.maximized);
                    }
                }
            });
            LRESULT(0)
        }
        WM_CUQUI_POINTER => {
            let req = Box::from_raw(lparam.0 as *mut PointerRequest);
            COMP_STATE.with(|cell| {
                if let Some(ref mut state) = *cell.borrow_mut() {
                    if let Some(entry) = state.entries.get_mut(&req.browser_hwnd) {
                        if let Some(ref lens) = entry.lens {
                            let show = entry.reactive && req.active;
                            if show {
                                let pt = Vector2 {
                                    X: req.x.clamp(0.0, entry.width.max(1.0)),
                                    Y: req.y.clamp(0.0, entry.height.max(1.0)),
                                };
                                let _ = lens.mask.SetEllipseCenter(pt);
                                let _ = lens.sheen_brush.SetEllipseCenter(pt);
                                let _ = lens.visual.SetOpacity(0.92);
                                let _ = lens.sheen_visual.SetOpacity(0.85);
                            } else {
                                let _ = lens.visual.SetOpacity(0.0);
                                let _ = lens.sheen_visual.SetOpacity(0.0);
                            }
                        }
                    }
                }
            });
            LRESULT(0)
        }
        WM_CUQUI_DESTROY => {
            let browser_hwnd = wparam.0;
            COMP_STATE.with(|cell| {
                if let Some(ref mut state) = *cell.borrow_mut() {
                    if let Some(entry) = state.entries.remove(&browser_hwnd) {
                        let _ = DestroyWindow(entry.backdrop_hwnd);
                    }
                }
            });
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

unsafe extern "system" fn backdrop_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    DefWindowProcW(hwnd, msg, wparam, lparam)
}

fn ensure_runtime() -> Option<&'static SharedMap> {
    SHARED
        .get_or_init(|| {
            let (tx, rx) = std::sync::mpsc::channel::<Option<usize>>();
            let spawned = thread::Builder::new()
                .name("cuqui-backdrop".into())
                .spawn(move || unsafe {
                    if RoInitialize(RO_INIT_SINGLETHREADED).is_err() {
                        let _ = tx.send(None);
                        return;
                    }
                    let opts = DispatcherQueueOptions {
                        dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
                        threadType: DQTYPE_THREAD_CURRENT,
                        apartmentType: DQTAT_COM_NONE,
                    };
                    let Ok(dq) = CreateDispatcherQueueController(opts) else {
                        let _ = tx.send(None);
                        return;
                    };
                    let Ok(compositor) = Compositor::new() else {
                        let _ = tx.send(None);
                        return;
                    };
                    let Ok(hinstance) = GetModuleHandleW(None) else {
                        let _ = tx.send(None);
                        return;
                    };

                    let ctrl_class = wide("CuquiBackdropController");
                    let wc_ctrl = WNDCLASSW {
                        lpfnWndProc: Some(controller_wnd_proc),
                        hInstance: hinstance.into(),
                        lpszClassName: PCWSTR(ctrl_class.as_ptr()),
                        ..Default::default()
                    };
                    RegisterClassW(&wc_ctrl);

                    let bg_class = wide("CuquiLiquidBackdrop");
                    let wc_bg = WNDCLASSW {
                        lpfnWndProc: Some(backdrop_wnd_proc),
                        hInstance: hinstance.into(),
                        lpszClassName: PCWSTR(bg_class.as_ptr()),
                        ..Default::default()
                    };
                    RegisterClassW(&wc_bg);

                    let Ok(ctrl_hwnd) = CreateWindowExW(
                        Default::default(),
                        PCWSTR(ctrl_class.as_ptr()),
                        PCWSTR::null(),
                        Default::default(),
                        0,
                        0,
                        0,
                        0,
                        HWND_MESSAGE,
                        None,
                        hinstance,
                        None,
                    ) else {
                        let _ = tx.send(None);
                        return;
                    };

                    COMP_STATE.with(|cell| {
                        *cell.borrow_mut() = Some(CompositorState {
                            _dq: dq,
                            compositor,
                            entries: HashMap::new(),
                        });
                    });

                    let _ = tx.send(Some(ctrl_hwnd.0 as usize));

                    let mut msg = MSG::default();
                    while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                        let _ = TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                });

            if spawned.is_err() {
                return None;
            }
            let controller_hwnd = rx.recv().ok().flatten()?;
            Some(SharedMap {
                controller_hwnd,
                windows: Mutex::new(HashMap::new()),
            })
        })
        .as_ref()
}

fn window_bounds(hwnd: HWND) -> RECT {
    let mut rect = RECT::default();
    unsafe {
        if DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut rect as *mut _ as *mut c_void,
            std::mem::size_of::<RECT>() as u32,
        )
        .is_err()
        {
            let _ = GetWindowRect(hwnd, &mut rect);
        }
    }
    rect
}

fn sync_backdrop_position(browser_hwnd: HWND) {
    let Some(shared) = ensure_runtime() else {
        return;
    };
    let key = browser_hwnd.0 as usize;
    let Some(bg_raw) = shared.windows.lock().unwrap().get(&key).copied() else {
        return;
    };
    let bg_hwnd = HWND(bg_raw as *mut c_void);
    unsafe {
        if !IsWindow(bg_hwnd).as_bool() {
            return;
        }
        let visible = IsWindowVisible(browser_hwnd).as_bool() && !IsIconic(browser_hwnd).as_bool();
        if !visible {
            let _ = ShowWindow(bg_hwnd, SW_HIDE);
            return;
        }
        let rect = window_bounds(browser_hwnd);
        let w = (rect.right - rect.left).max(1);
        let h = (rect.bottom - rect.top).max(1);
        let _ = SetWindowPos(
            bg_hwnd,
            browser_hwnd,
            rect.left,
            rect.top,
            w,
            h,
            SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_ASYNCWINDOWPOS,
        );
        let req = Box::new(ResizeRequest {
            browser_hwnd: key,
            w,
            h,
            maximized: IsZoomed(browser_hwnd).as_bool(),
        });
        let _ = PostMessageW(
            HWND(shared.controller_hwnd as *mut c_void),
            WM_CUQUI_RESIZE,
            WPARAM(0),
            LPARAM(Box::into_raw(req) as isize),
        );
    }
}

unsafe extern "system" fn browser_subclass_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _uid: usize,
    _ref_data: usize,
) -> LRESULT {
    let res = DefSubclassProc(hwnd, msg, wparam, lparam);
    match msg {
        WM_WINDOWPOSCHANGED | WM_MOVE | WM_SIZE | WM_SHOWWINDOW | WM_ACTIVATE | WM_EXITSIZEMOVE => {
            sync_backdrop_position(hwnd);
        }
        WM_NCDESTROY => {
            let _ = RemoveWindowSubclass(hwnd, Some(browser_subclass_proc), SUBCLASS_ID);
            destroy_backdrop(hwnd.0 as usize);
        }
        _ => {}
    }
    res
}

fn enable_browser_alpha_pass_through(browser_hwnd: HWND, enable: bool) {
    unsafe {
        // Turn off Windows 11's hardcoded Acrylic/Mica wash so our custom
        // DirectComposition HostBackdropBrush shines through cleanly.
        let none_material: i32 = 1; // DWMSBT_NONE
        let _ = DwmSetWindowAttribute(
            browser_hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &none_material as *const _ as *const c_void,
            std::mem::size_of::<i32>() as u32,
        );
        if enable {
            // An off-screen 1x1 blur region tells DWM to honor the window's
            // per-pixel alpha channel with zero OS blur.
            let rgn = CreateRectRgn(-1, -1, 0, 0);
            let bb = DWM_BLURBEHIND {
                dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
                fEnable: TRUE,
                hRgnBlur: rgn,
                fTransitionOnMaximized: FALSE,
            };
            let _ = DwmEnableBlurBehindWindow(browser_hwnd, &bb);
            let _ = DeleteObject(rgn);
        } else {
            let bb = DWM_BLURBEHIND {
                dwFlags: DWM_BB_ENABLE,
                fEnable: FALSE,
                hRgnBlur: Default::default(),
                fTransitionOnMaximized: FALSE,
            };
            let _ = DwmEnableBlurBehindWindow(browser_hwnd, &bb);
        }
    }
}

pub fn set_backdrop(hwnd_raw: usize, enabled: bool, blur_radius: f32, reactive: bool) -> bool {
    if hwnd_raw == 0 {
        return false;
    }
    let browser_hwnd = HWND(hwnd_raw as *mut c_void);
    if !unsafe { IsWindow(browser_hwnd).as_bool() } {
        return false;
    }
    if !enabled {
        destroy_backdrop(hwnd_raw);
        return true;
    }
    let Some(shared) = ensure_runtime() else {
        return false;
    };
    let blur = blur_radius.clamp(0.0, 45.0);
    let already_exists = shared.windows.lock().unwrap().contains_key(&hwnd_raw);
    if already_exists {
        let req = Box::new(UpdateRequest {
            browser_hwnd: hwnd_raw,
            blur_radius: blur,
            reactive,
        });
        unsafe {
            let _ = PostMessageW(
                HWND(shared.controller_hwnd as *mut c_void),
                WM_CUQUI_UPDATE,
                WPARAM(0),
                LPARAM(Box::into_raw(req) as isize),
            );
        }
        sync_backdrop_position(browser_hwnd);
        return true;
    }

    let rect = window_bounds(browser_hwnd);
    let mut req = CreateRequest {
        browser_hwnd: hwnd_raw,
        x: rect.left,
        y: rect.top,
        w: (rect.right - rect.left).max(1),
        h: (rect.bottom - rect.top).max(1),
        blur_radius: blur,
        reactive,
        maximized: unsafe { IsZoomed(browser_hwnd).as_bool() },
        visible: unsafe { IsWindowVisible(browser_hwnd).as_bool() && !IsIconic(browser_hwnd).as_bool() },
        out_backdrop_hwnd: 0,
    };

    let created = unsafe {
        SendMessageW(
            HWND(shared.controller_hwnd as *mut c_void),
            WM_CUQUI_CREATE,
            WPARAM(0),
            LPARAM(&mut req as *mut CreateRequest as isize),
        )
        .0 != 0
    };
    if !created || req.out_backdrop_hwnd == 0 {
        return false;
    }

    shared.windows.lock().unwrap().insert(hwnd_raw, req.out_backdrop_hwnd);
    enable_browser_alpha_pass_through(browser_hwnd, true);
    unsafe {
        let _ = SetWindowSubclass(browser_hwnd, Some(browser_subclass_proc), SUBCLASS_ID, 0);
        // Ensure Z-order places backdrop directly behind browser_hwnd immediately.
        let _ = SetWindowPos(
            HWND(req.out_backdrop_hwnd as *mut c_void),
            browser_hwnd,
            0,
            0,
            0,
            0,
            SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
        );
    }
    true
}

pub fn set_pointer(hwnd_raw: usize, x: f32, y: f32, active: bool) {
    if hwnd_raw == 0 {
        return;
    }
    let Some(Some(shared)) = SHARED.get() else {
        return;
    };
    if !shared.windows.lock().unwrap().contains_key(&hwnd_raw) {
        return;
    }
    let req = Box::new(PointerRequest {
        browser_hwnd: hwnd_raw,
        x,
        y,
        active,
    });
    unsafe {
        let _ = PostMessageW(
            HWND(shared.controller_hwnd as *mut c_void),
            WM_CUQUI_POINTER,
            WPARAM(0),
            LPARAM(Box::into_raw(req) as isize),
        );
    }
}

pub fn destroy_backdrop(hwnd_raw: usize) {
    if hwnd_raw == 0 {
        return;
    }
    let browser_hwnd = HWND(hwnd_raw as *mut c_void);
    if let Some(Some(shared)) = SHARED.get() {
        let removed = shared.windows.lock().unwrap().remove(&hwnd_raw);
        if removed.is_some() {
            unsafe {
                if IsWindow(browser_hwnd).as_bool() {
                    let _ = RemoveWindowSubclass(browser_hwnd, Some(browser_subclass_proc), SUBCLASS_ID);
                    enable_browser_alpha_pass_through(browser_hwnd, false);
                }
                let _ = PostMessageW(
                    HWND(shared.controller_hwnd as *mut c_void),
                    WM_CUQUI_DESTROY,
                    WPARAM(hwnd_raw),
                    LPARAM(0),
                );
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn composition_effect_graphs_compile_on_windows() {
        unsafe {
            let _ = RoInitialize(RO_INIT_SINGLETHREADED);
            let opts = DispatcherQueueOptions {
                dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
                threadType: DQTYPE_THREAD_CURRENT,
                apartmentType: DQTAT_COM_NONE,
            };
            let _dq = CreateDispatcherQueueController(opts).expect("dispatcher queue");
            let compositor = Compositor::new().expect("compositor");
            let host = compositor.CreateHostBackdropBrush().expect("host backdrop");
            let base = create_blur_sat_brush(&compositor, &host, 16.0, 1.65)
                .expect("base blur+saturation brush");
            base.Properties()
                .unwrap()
                .InsertScalar(&HSTRING::from("Blur.BlurAmount"), 24.0)
                .expect("live blur update");

            let _layer = build_lens_layer(&compositor, 800.0, 600.0, 16.0)
                .expect("full reactive lens layer");
        }
    }
}
