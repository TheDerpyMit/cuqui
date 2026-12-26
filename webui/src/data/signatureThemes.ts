// Original procedural Signature Themes. Palette references are user-supplied;
// no reference imagery or characters are embedded in these shaders.
type Signature = {
  id: string; name: string; subtitle: string; mood: 'Dark' | 'Light';
  frame: string; toolbar: string; ink: string; accent: string;
  colors: readonly [string, string, string, string, string];
  preview: string; geometry: string;
};

export const SIGNATURES = [
  {
    id: 'cerulean-horizon', name: 'Cerulean Horizon', subtitle: 'Sapphire dusk across a luminous horizon', mood: 'Dark',
    frame: '#0A142C', toolbar: '#172B54', ink: '#EAF4FF', accent: '#A1CAF9',
    colors: ['#0A0B0F', '#133495', '#D7ECF4', '#4577D2', '#1A42AC'],
    preview: 'radial-gradient(ellipse at 10% 82%, #4577D2 0%, #1A42AC 22%, transparent 53%), linear-gradient(160deg, #0A0B0F 14%, #133495 48%, #D7ECF4 63%, #0A0B0F 70%)',
    geometry: `
  float t = time * .16;
  float h = p.y - .30 - .17*sin(p.x*2.1+t) - .10*p.x;
  vec3 c = mix(base, mid, smoothstep(-.06,.72,h));
  c = mix(c, accent, .8*exp(-13.0*abs(h+.09)));
  c = mix(c, light, .85*exp(-70.0*abs(h)));
  c = mix(c, vec3(.19,.79,.58), .5*exp(-54.0*abs(h-.035)));
  float shore = p.y + .72 - .45*p.x*p.x;
  c = mix(c, extra, .78*smoothstep(.04,.29,-shore));
  return c;`,
  },
  {
    id: 'ember-satin', name: 'Ember Satin', subtitle: 'Slow amber folds over wine-red silk', mood: 'Dark',
    frame: '#210E26', toolbar: '#3E1839', ink: '#FFF1F4', accent: '#F6AF86',
    colors: ['#120023', '#7C0639', '#F6AF56', '#D8473F', '#A61446'],
    preview: 'linear-gradient(154deg, #120023 12%, #7C0639 33%, #D8473F 39%, #F6AF56 44%, #A61446 49%, #120023 62%, #7C0639 83%, #D8473F)',
    geometry: `
  float q = p.y + .23*sin(2.4*p.x+time*.17) + .16*p.x;
  float s = .5 + .5*cos(q*8.0+sin(p.x*2.2-time*.12));
  vec3 c = mix(base, mid, smoothstep(.12,.72,s));
  c = mix(c, extra, smoothstep(.35,.92,s));
  c = mix(c, accent, pow(s,7.0)*.88);
  return mix(c, light, pow(s,27.0)*.86);`,
  },
  {
    id: 'verdant-pulse', name: 'Verdant Pulse', subtitle: 'Emerald rings and electric lime diffusion', mood: 'Dark',
    frame: '#071C16', toolbar: '#10392C', ink: '#E7F8DD', accent: '#85EF9B',
    colors: ['#010806', '#0D6236', '#E7F8DD', '#5BEE79', '#1BAB56'],
    preview: 'radial-gradient(ellipse at 20% 25%, #010806 6%, #0D6236 24%, #1BAB56 37%, #5BEE79 46%, #E7F8DD 54%, #0D6236 65%, #010806 84%)',
    geometry: `
  vec2 d = p - vec2(-.49+.08*sin(time*.16), .36);
  float angle = atan(d.y,d.x+.0001);
  float r = length(d*vec2(.78,1.15)) + .13*sin(angle*3.0+time*.19);
  vec3 c = mix(base, mid, smoothstep(.36,.67,r));
  c = mix(c, extra, .9*exp(-8.0*abs(r-.89)));
  c = mix(c, accent, .93*exp(-19.0*abs(r-1.0)));
  c = mix(c, light, .8*exp(-55.0*abs(r-1.071)));
  c = mix(c, base, smoothstep(1.19,1.65,r)*.93);
  return mix(c, accent, .48*exp(-29.0*abs(r-1.72)));`,
  },
  {
    id: 'petal-prism', name: 'Petal Prism', subtitle: 'Pearl paper with a pink and violet light fan', mood: 'Light',
    frame: '#F7F2F2', toolbar: '#F0DFEA', ink: '#2A204B', accent: '#6338B3',
    colors: ['#F7F2F2', '#F6A2C2', '#CD6FC7', '#7846D2', '#382DA8'],
    preview: 'radial-gradient(ellipse at 57% 45%, #F7F2F2 18%, #F6A2C2 30%, #CD6FC7 38%, #7846D2 45%, #382DA8 48%, #F6A2C2 52%, #F7F2F2 66%)',
    geometry: `
  vec2 d = p - vec2(.18,-.73+.04*cos(time*.15));
  float r = length(d*vec2(.7,1.2));
  float fan = atan(d.y,d.x+.0001);
  float ray = .55+.45*sin(fan*63.0 + 1.8*sin(fan*17.0+time*.23));
  float plume = exp(-6.0*abs(r-.72)) * smoothstep(-.3,.25,d.y);
  vec3 c = mix(base, mid, .84*plume);
  c = mix(c, light, plume*ray*.68);
  c = mix(c, accent, .86*exp(-27.0*abs(r-.53)));
  return mix(c, extra, .80*exp(-75.0*abs(r-.49)));`,
  },
  {
    id: 'glacial-current', name: 'Glacial Current', subtitle: 'Glowing turquoise streams in a midnight ocean', mood: 'Dark',
    frame: '#0B1B2C', toolbar: '#173955', ink: '#E6FBFF', accent: '#8ED9FF',
    colors: ['#080D14', '#1A5CAC', '#D8F5F3', '#3EA3E1', '#2475C4'],
    preview: 'linear-gradient(138deg, #080D14 12%, #1A5CAC 26%, #2475C4 35%, #3EA3E1 42%, #D8F5F3 48%, #3EA3E1 56%, #1A5CAC 65%, #080D14 82%)',
    geometry: `
  float t = time*.17;
  float q = p.y - .63*p.x + .23*sin(2.9*p.x+t) + .08*sin(6.0*p.y-t);
  float rip = q + .045*sin(p.x*19.0+q*20.0+t);
  vec3 c = mix(base, mid, .92*exp(-2.5*q*q));
  c = mix(c, extra, .9*exp(-6.0*q*q));
  c = mix(c, accent, .80*exp(-24.0*rip*rip));
  c = mix(c, light, .90*exp(-120.0*(rip+.17)*(rip+.17)));
  return mix(c, accent, .48*exp(-180.0*(rip-.43)*(rip-.43)));`,
  },
  {
    id: 'solar-fault', name: 'Solar Fault', subtitle: 'Golden fissures between indigo and garnet', mood: 'Dark',
    frame: '#130D29', toolbar: '#2B2050', ink: '#FFF0D8', accent: '#EBAE39',
    colors: ['#05020D', '#2E1E91', '#EBAE39', '#C32C53', '#9D2A69'],
    preview: 'radial-gradient(ellipse at -8% 6%, #9D2A69 15%, #C32C53 37%, #EBAE39 42%, #2E1E91 48%, transparent 67%), radial-gradient(ellipse at 110% 73%, #C32C53 10%, #EBAE39 23%, #2E1E91 28%, #05020D 60%)',
    geometry: `
  float a = p.x + .64 + .22*sin(p.y*3.0+time*.15) - .2*p.y*p.y;
  float b = p.x - .83 - .30*cos(p.y*2.9-time*.13);
  float edge = min(abs(a),abs(b));
  vec3 c = mix(base, mid, .88*exp(-6.0*edge));
  c = mix(c, extra, .8*exp(-12.0*edge));
  c = mix(c, accent, .92*exp(-19.0*edge));
  return mix(c, light, .98*exp(-56.0*edge));`,
  },
  {
    id: 'mulberry-dusk', name: 'Mulberry Dusk', subtitle: 'Warm rose satin with copper undertones', mood: 'Dark',
    frame: '#361C29', toolbar: '#582C3B', ink: '#FFF0EB', accent: '#F9B4C2',
    colors: ['#6A2E27', '#AC2161', '#F9B4C2', '#E2618B', '#BB6461'],
    preview: 'radial-gradient(ellipse at 84% 7%, #F9B4C2 1%, transparent 45%), radial-gradient(ellipse at 7% 88%, #BB6461 9%, transparent 53%), linear-gradient(140deg, #6A2E27 9%, #AC2161 45%, #E2618B 78%, #6A2E27)',
    geometry: `
  float t = time*.12;
  float q = p.x + .27*p.y + .32*sin(p.y*2.4+t);
  float shine = exp(-11.0*(q-.58)*(q-.58));
  float shade = .5+.5*sin(q*3.8+p.y*.6);
  vec3 c = mix(base, mid, smoothstep(.13,.8,shade));
  c = mix(c, extra, .80*smoothstep(.0,1.0,-p.y)*smoothstep(-.6,.8,p.x));
  c = mix(c, accent, .76*shine);
  return mix(c, light, .66*pow(shine,3.0));`,
  },
  {
    id: 'ultraviolet-fold', name: 'Ultraviolet Fold', subtitle: 'Dimensional bands of vivid violet and copper', mood: 'Dark',
    frame: '#190E39', toolbar: '#332069', ink: '#F5EFFF', accent: '#D7AAFF',
    colors: ['#140357', '#4B1AD3', '#EB863D', '#B42986', '#7E29B6'],
    preview: 'linear-gradient(136deg, #EB863D 0%, #B42986 21%, #7E29B6 22%, #4B1AD3 42%, #140357 43%, #4B1AD3 68%, #140357 69%, #7E29B6 100%)',
    geometry: `
  float d = p.y-.74*p.x + .21*p.x*p.x + .06*sin(time*.20);
  float fold = fract(d*1.65+.3);
  float band = floor(d*1.65+.3);
  vec3 tint = mix(mid, extra, .5+.5*sin(band*2.1));
  tint = mix(tint, accent, smoothstep(.4,1.0,p.y));
  tint = mix(tint, light, smoothstep(.72,1.1,p.y-p.x*.15));
  vec3 c = mix(base, tint, smoothstep(.035,.82,fold));
  return mix(c, tint, .15*exp(-180.0*abs(fold-.96)));`,
  },
  {
    id: 'aurora-flutes', name: 'Aurora Flutes', subtitle: 'Emerald and magenta through rippled glass', mood: 'Dark',
    frame: '#172F4C', toolbar: '#25475A', ink: '#F0F9EB', accent: '#A8F69B',
    colors: ['#172F4C', '#0B6047', '#A8F69B', '#A33EA2', '#82B367'],
    preview: 'repeating-linear-gradient(90deg, #0004 0%, #fff2 4%, transparent 6%, #0006 12%), linear-gradient(165deg, #A33EA2, #172F4C 35%, #82B367 49%, #A8F69B 61%, #0B6047 78%, #172F4C)',
    geometry: `
  float lens = 6.0*(p.x+.05*sin(p.y*2.4+time*.14));
  float ridge = fract(lens);
  float bend = sin(ridge*6.283185);
  float y = p.y + .15*bend + .08*sin(p.x*3.0-time*.14);
  vec3 c = mix(mid, base, smoothstep(-1.0,-.3,y));
  c = mix(c, extra, exp(-10.0*(y+.12)*(y+.12)));
  c = mix(c, light, .83*exp(-32.0*(y+.06)*(y+.06)));
  c = mix(c, accent, smoothstep(.12,1.0,y)*.92);
  return c*(.67+.33*smoothstep(.0,.4,ridge)) + vec3(.12)*exp(-95.0*abs(ridge-.15));`,
  },
  {
    id: 'cobalt-reverie', name: 'Cobalt Reverie', subtitle: 'Blue haze and lilac light across layered slopes', mood: 'Dark',
    frame: '#101D40', toolbar: '#253C73', ink: '#EAF1FF', accent: '#B8DDFB',
    colors: ['#0F1F4B', '#1A57DF', '#B8DDFB', '#678FF2', '#8C5B8F'],
    preview: 'radial-gradient(ellipse at 95% 96%, #8C5B8F 6%, #E6B9EB 23%, transparent 45%), linear-gradient(145deg, #B8DDFB 2%, #678FF2 25%, #1A57DF 38%, #0F1F4B 55%, #8C5B8F 88%)',
    geometry: `
  float t = time*.13;
  float slope = p.y-.46*p.x-.16*sin(p.x*3.1+t);
  vec3 c = mix(base, mid, smoothstep(.10,.58,slope));
  c = mix(c, accent, smoothstep(.40,.84,slope));
  c = mix(c, light, smoothstep(.70,1.15,slope));
  float second = slope + .70+.10*sin(p.x*2.8-t);
  c = mix(c, extra, .85*smoothstep(.05,.55,-second));
  return mix(c, mix(light,extra,.32), .72*exp(-40.0*second*second));`,
  },
] as const satisfies readonly Signature[];

export type SignatureId = (typeof SIGNATURES)[number]['id'];
export type SignatureShader = `signature-${SignatureId}`;

export const SIGNATURE_SHADERS = SIGNATURES.map(s => ({
  id: `signature-${s.id}` as SignatureShader, label: s.name,
}));

export function signatureForShader(id: string) {
  return SIGNATURES.find(s => `signature-${s.id}` === id);
}

export function signatureForTheme(id: string) {
  return SIGNATURES.find(s => s.id === id);
}

export function signatureSource(s: Signature) {
  const extra = s.colors[4].slice(1).match(/../g)!.map(hex => (parseInt(hex, 16) / 255).toFixed(6)).join(', ');
  // A gently anchored central field preserves legibility. Subtle screen-space
  // dither is static, so animation moves the geometry without flashing noise.
  return `vec3 design(vec2 p, float time) {
  vec3 extra = vec3(${extra});
${s.geometry}
}
vec3 effect(vec2 uv, float time) {
  vec2 p = uv * 2.0 - 1.0;
  vec3 c = design(p, time);
  float center = exp(-2.5*dot(p*vec2(1.4,1.8), p*vec2(1.4,1.8)));
  c = mix(c, ${s.mood === 'Light' ? 'base' : 'mix(base, vec3(0.025, 0.03, 0.065), .45)'}, center * 0.78);
  float grain = fract(sin(dot(floor(uv*resolution), vec2(12.9898,78.233))) * 43758.5453) - .5;
  return clamp(c + grain*.042, 0.0, 1.0);
}`;
}
