//! Theme, glass density, shader atmosphere, and chrome layout tokens aligned with THEME.md.

/// Four icon-derived Cuqui Browser themes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThemeId {
    MidnightAtlas,
    HearthEspresso,
    MorningCuqui,
    MeadowCollar,
}

impl ThemeId {
    /// Returns the CSS `[data-theme]` attribute value.
    pub fn data_attr(self) -> &'static str {
        match self {
            Self::MidnightAtlas => "midnight-atlas",
            Self::HearthEspresso => "hearth-espresso",
            Self::MorningCuqui => "morning-cuqui",
            Self::MeadowCollar => "meadow-collar",
        }
    }

    /// Returns whether the theme uses light-mode surface polarity.
    pub fn is_light(self) -> bool {
        matches!(self, Self::MorningCuqui | Self::MeadowCollar)
    }
}

/// Backdrop-filter blur and opacity density presets.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GlassDensity {
    Soft,
    Crystal,
    Mist,
}

impl GlassDensity {
    /// Returns the CSS `[data-glass]` attribute value.
    pub fn data_attr(self) -> &'static str {
        match self {
            Self::Soft => "soft",
            Self::Crystal => "crystal",
            Self::Mist => "mist",
        }
    }
}

/// Paper Shaders ambient backdrop mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShaderMood {
    CalmMesh,
    TactileGrain,
    FluidWarp,
}

/// Switchable browser window chrome layout.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChromeLayout {
    CompactTopBar,
    VerticalSidebar,
    CollapsedSidebar,
}

/// Persisted user appearance settings for Cuqui Browser.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AppearanceState {
    pub theme: ThemeId,
    pub glass: GlassDensity,
    pub shader: ShaderMood,
    pub layout: ChromeLayout,
    pub shader_paused: bool,
}

impl Default for AppearanceState {
    fn default() -> Self {
        Self {
            theme: ThemeId::MidnightAtlas,
            glass: GlassDensity::Crystal,
            shader: ShaderMood::CalmMesh,
            layout: ChromeLayout::CompactTopBar,
            shader_paused: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_appearance_matches_theme_md() {
        let state = AppearanceState::default();
        assert_eq!(state.theme.data_attr(), "midnight-atlas");
        assert_eq!(state.glass.data_attr(), "crystal");
        assert_eq!(state.shader, ShaderMood::CalmMesh);
        assert_eq!(state.layout, ChromeLayout::CompactTopBar);
        assert!(!state.shader_paused);
    }

    #[test]
    fn light_theme_polarity_is_accurate() {
        assert!(!ThemeId::MidnightAtlas.is_light());
        assert!(!ThemeId::HearthEspresso.is_light());
        assert!(ThemeId::MorningCuqui.is_light());
        assert!(ThemeId::MeadowCollar.is_light());
    }
}
