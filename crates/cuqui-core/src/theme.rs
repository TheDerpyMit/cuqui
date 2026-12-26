//! Theme, glass density, shader atmosphere, and chrome layout tokens aligned with THEME.md.

/// Built-in Cuqui Browser themes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ThemeId {
    MidnightAtlas,
    HearthEspresso,
    MorningCuqui,
    MeadowCollar,
    VioletNight,
    DeepTide,
    PeachBloom,
    BlueMist,
    CeruleanHorizon,
    EmberSatin,
    VerdantPulse,
    PetalPrism,
    GlacialCurrent,
    SolarFault,
    MulberryDusk,
    UltravioletFold,
    AuroraFlutes,
    CobaltReverie,
}

impl ThemeId {
    /// Returns the CSS `[data-theme]` attribute value.
    pub fn data_attr(self) -> &'static str {
        match self {
            Self::MidnightAtlas => "midnight-atlas",
            Self::HearthEspresso => "hearth-espresso",
            Self::MorningCuqui => "morning-cuqui",
            Self::MeadowCollar => "meadow-collar",
            Self::VioletNight => "violet-night",
            Self::DeepTide => "deep-tide",
            Self::PeachBloom => "peach-bloom",
            Self::BlueMist => "blue-mist",
            Self::CeruleanHorizon => "cerulean-horizon",
            Self::EmberSatin => "ember-satin",
            Self::VerdantPulse => "verdant-pulse",
            Self::PetalPrism => "petal-prism",
            Self::GlacialCurrent => "glacial-current",
            Self::SolarFault => "solar-fault",
            Self::MulberryDusk => "mulberry-dusk",
            Self::UltravioletFold => "ultraviolet-fold",
            Self::AuroraFlutes => "aurora-flutes",
            Self::CobaltReverie => "cobalt-reverie",
        }
    }

    /// Parses a CSS `[data-theme]` attribute value into a `ThemeId`.
    pub fn from_data_attr(raw: &str) -> Option<Self> {
        match raw.trim() {
            "midnight-atlas" => Some(Self::MidnightAtlas),
            "hearth-espresso" => Some(Self::HearthEspresso),
            "morning-cuqui" => Some(Self::MorningCuqui),
            "meadow-collar" => Some(Self::MeadowCollar),
            "violet-night" => Some(Self::VioletNight),
            "deep-tide" => Some(Self::DeepTide),
            "peach-bloom" => Some(Self::PeachBloom),
            "blue-mist" => Some(Self::BlueMist),
            "cerulean-horizon" => Some(Self::CeruleanHorizon),
            "ember-satin" => Some(Self::EmberSatin),
            "verdant-pulse" => Some(Self::VerdantPulse),
            "petal-prism" => Some(Self::PetalPrism),
            "glacial-current" => Some(Self::GlacialCurrent),
            "solar-fault" => Some(Self::SolarFault),
            "mulberry-dusk" => Some(Self::MulberryDusk),
            "ultraviolet-fold" => Some(Self::UltravioletFold),
            "aurora-flutes" => Some(Self::AuroraFlutes),
            "cobalt-reverie" => Some(Self::CobaltReverie),
            "subaru-ember" => Some(Self::HearthEspresso),
            "astolfo-blossom" | "alya" => Some(Self::PeachBloom),
            "astolfo-white" => Some(Self::MorningCuqui),
            _ => None,
        }
    }

    /// Returns whether the theme uses light-mode surface polarity.
    pub fn is_light(self) -> bool {
        matches!(
            self,
            Self::MorningCuqui
                | Self::MeadowCollar
                | Self::PeachBloom
                | Self::BlueMist
                | Self::PetalPrism
        )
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

    /// Parses a CSS `[data-glass]` attribute value into a `GlassDensity`.
    pub fn from_data_attr(raw: &str) -> Option<Self> {
        match raw.trim() {
            "soft" => Some(Self::Soft),
            "crystal" => Some(Self::Crystal),
            "mist" => Some(Self::Mist),
            _ => None,
        }
    }
}

/// Start-page ambient backdrop mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShaderMood {
    CalmMesh,
    TactileGrain,
    FluidWarp,
    SignatureCeruleanHorizon,
    SignatureEmberSatin,
    SignatureVerdantPulse,
    SignaturePetalPrism,
    SignatureGlacialCurrent,
    SignatureSolarFault,
    SignatureMulberryDusk,
    SignatureUltravioletFold,
    SignatureAuroraFlutes,
    SignatureCobaltReverie,
    AuroraDrift,
    LiquidSilk,
}

impl ShaderMood {
    /// Returns the serialized shader identifier.
    pub fn data_attr(self) -> &'static str {
        match self {
            Self::CalmMesh => "calm-mesh",
            Self::TactileGrain => "tactile-grain",
            Self::FluidWarp => "fluid-warp",
            Self::SignatureCeruleanHorizon => "signature-cerulean-horizon",
            Self::SignatureEmberSatin => "signature-ember-satin",
            Self::SignatureVerdantPulse => "signature-verdant-pulse",
            Self::SignaturePetalPrism => "signature-petal-prism",
            Self::SignatureGlacialCurrent => "signature-glacial-current",
            Self::SignatureSolarFault => "signature-solar-fault",
            Self::SignatureMulberryDusk => "signature-mulberry-dusk",
            Self::SignatureUltravioletFold => "signature-ultraviolet-fold",
            Self::SignatureAuroraFlutes => "signature-aurora-flutes",
            Self::SignatureCobaltReverie => "signature-cobalt-reverie",
            Self::AuroraDrift => "aurora-drift",
            Self::LiquidSilk => "liquid-silk",
        }
    }

    /// Parses a serialized shader identifier into a `ShaderMood`.
    pub fn from_data_attr(raw: &str) -> Option<Self> {
        match raw.trim() {
            "calm-mesh" => Some(Self::CalmMesh),
            "tactile-grain" => Some(Self::TactileGrain),
            "fluid-warp" => Some(Self::FluidWarp),
            "signature-cerulean-horizon" => Some(Self::SignatureCeruleanHorizon),
            "signature-ember-satin" => Some(Self::SignatureEmberSatin),
            "signature-verdant-pulse" => Some(Self::SignatureVerdantPulse),
            "signature-petal-prism" => Some(Self::SignaturePetalPrism),
            "signature-glacial-current" => Some(Self::SignatureGlacialCurrent),
            "signature-solar-fault" => Some(Self::SignatureSolarFault),
            "signature-mulberry-dusk" => Some(Self::SignatureMulberryDusk),
            "signature-ultraviolet-fold" => Some(Self::SignatureUltravioletFold),
            "signature-aurora-flutes" => Some(Self::SignatureAuroraFlutes),
            "signature-cobalt-reverie" => Some(Self::SignatureCobaltReverie),
            "aurora-drift" => Some(Self::AuroraDrift),
            "liquid-silk" | "ripple-rings" => Some(Self::LiquidSilk),
            _ => None,
        }
    }
}

/// Switchable browser window chrome layout.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChromeLayout {
    CompactTopBar,
    VerticalSidebar,
    CollapsedSidebar,
}

impl ChromeLayout {
    /// Returns the serialized chrome layout identifier.
    pub fn data_attr(self) -> &'static str {
        match self {
            Self::CompactTopBar => "compact-top-bar",
            Self::VerticalSidebar => "vertical-sidebar",
            Self::CollapsedSidebar => "collapsed-sidebar",
        }
    }

    /// Parses a serialized chrome layout identifier into a `ChromeLayout`.
    pub fn from_data_attr(raw: &str) -> Option<Self> {
        match raw.trim() {
            "compact-top-bar" => Some(Self::CompactTopBar),
            "vertical-sidebar" => Some(Self::VerticalSidebar),
            "collapsed-sidebar" => Some(Self::CollapsedSidebar),
            _ => None,
        }
    }
}

/// Persisted user appearance settings for Cuqui Browser.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct AppearanceState {
    pub theme: ThemeId,
    pub glass: GlassDensity,
    pub shader: ShaderMood,
    pub layout: ChromeLayout,
    pub shader_paused: bool,
    pub onboarding_completed: bool,
}

impl Default for AppearanceState {
    fn default() -> Self {
        Self {
            theme: ThemeId::MidnightAtlas,
            glass: GlassDensity::Crystal,
            shader: ShaderMood::CalmMesh,
            layout: ChromeLayout::CompactTopBar,
            shader_paused: false,
            onboarding_completed: false,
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
        assert!(!state.onboarding_completed);
    }

    #[test]
    fn light_theme_polarity_is_accurate() {
        assert!(!ThemeId::MidnightAtlas.is_light());
        assert!(!ThemeId::HearthEspresso.is_light());
        assert!(ThemeId::MorningCuqui.is_light());
        assert!(ThemeId::MeadowCollar.is_light());
        assert!(ThemeId::PetalPrism.is_light());
    }

    #[test]
    fn data_attr_round_trips() {
        for theme in [
            ThemeId::MidnightAtlas,
            ThemeId::HearthEspresso,
            ThemeId::MorningCuqui,
            ThemeId::MeadowCollar,
            ThemeId::CeruleanHorizon,
            ThemeId::EmberSatin,
            ThemeId::VerdantPulse,
            ThemeId::PetalPrism,
            ThemeId::GlacialCurrent,
            ThemeId::SolarFault,
            ThemeId::MulberryDusk,
            ThemeId::UltravioletFold,
            ThemeId::AuroraFlutes,
            ThemeId::CobaltReverie,
        ] {
            assert_eq!(ThemeId::from_data_attr(theme.data_attr()), Some(theme));
        }
        for glass in [
            GlassDensity::Soft,
            GlassDensity::Crystal,
            GlassDensity::Mist,
        ] {
            assert_eq!(GlassDensity::from_data_attr(glass.data_attr()), Some(glass));
        }
        for shader in [
            ShaderMood::CalmMesh,
            ShaderMood::TactileGrain,
            ShaderMood::FluidWarp,
            ShaderMood::SignatureCeruleanHorizon,
            ShaderMood::SignatureEmberSatin,
            ShaderMood::SignatureVerdantPulse,
            ShaderMood::SignaturePetalPrism,
            ShaderMood::SignatureGlacialCurrent,
            ShaderMood::SignatureSolarFault,
            ShaderMood::SignatureMulberryDusk,
            ShaderMood::SignatureUltravioletFold,
            ShaderMood::SignatureAuroraFlutes,
            ShaderMood::SignatureCobaltReverie,
        ] {
            assert_eq!(ShaderMood::from_data_attr(shader.data_attr()), Some(shader));
        }
        for layout in [
            ChromeLayout::CompactTopBar,
            ChromeLayout::VerticalSidebar,
            ChromeLayout::CollapsedSidebar,
        ] {
            assert_eq!(
                ChromeLayout::from_data_attr(layout.data_attr()),
                Some(layout)
            );
        }
    }
}
