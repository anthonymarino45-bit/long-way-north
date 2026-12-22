// From Embers of Liberty (the standard look). Internal: use ../realistic.js and ../people.js.
// Sculpted heads. Coordinates are metres from the head centre: x across, y up, z toward the nose.
import { clamp, lerp } from './core.js';
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, gs = (x, c, s) => Math.exp(-((x - c) ** 2) / (2 * s * s));
export const EYE = { x: .0315, y: .005, r: .0145 }, TOP = .1195;
// y, half width, front depth, back depth
const T = [[.1195, 0, 0, 0], [.117, .02, .022, .028], [.112, .0345, .037, .047], [.1, .0525, .057, .067], [.08, .0665, .0745, .086], [.05, .0745, .084, .098], [.02, .0765, .0865, .1], [0, .076, .085, .098], [-.02, .0742, .0838, .092], [-.04, .071, .083, .081], [-.06, .0665, .0822, .066], [-.08, .0588, .0808, .048], [-.095, .0485, .079, .036], [-.108, .0355, .074, .026], [-.116, .02, .062, .016], [-.1195, 0, .04, -.03]].map(r => [Math.asin(clamp(r[0] / TOP, -1, 1)), ...r.slice(1)]);
function look(th, k) { let i = 0; while (i < T.length - 2 && th < T[i + 1][0]) i++; const p = j => T[clamp(j, 0, T.length - 1)], a = p(i), b = p(i + 1), h = b[0] - a[0], t = (th - a[0]) / h, sl = j => { const q = p(j - 1), r = p(j + 1); return (r[k] - q[k]) / (r[0] - q[0]); }, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * sl(i) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * sl(i + 1); }
export function makeFace(o, fem, r) {
  const f = { w: lerp(.95, 1.02, r()) * (fem ? .95 : 1), jaw: fem ? .9 : lerp(.95, 1.06, r()), brow: fem ? .0015 : lerp(.0035, .0055, r()), cheek: lerp(.003, .0055, r()), nose: (fem ? .0165 : lerp(.0185, .0245, r())), nw: fem ? .0068 : lerp(.0072, .0088, r()), hook: lerp(-.001, .0022, r()), lip: fem ? 1.35 : lerp(.8, 1.1, r()), chin: fem ? .0035 : lerp(.004, .007, r()), old: o.old || 0, hollow: lerp(.0015, .004, r()) };
  const beard = o.beard ? 1 : 0, tash = o.beard || o.tash ? 1 : 0;
  const W = th => Math.max(0, look(th, 1)) * f.w * lerp(1, f.jaw, sm(-.4, -.85, th));
  /** depth of the face at (x, y), without eyelids */
  const front = (x, y, th) => {
    const X = Math.abs(x), w = W(th) || 1e-4, q = Math.max(0, 1 - (X / w) ** 2); let z = look(th, 2) * Math.pow(q, .44), d = 0; const m = sm(0, .35, q);
    d += f.brow * gs(X, .026, .016) * gs(y, .0225, .0085) - .0105 * gs(X, .0315, .0135) * gs(y, .0035, .0105) - .0045 * gs(X, .0165, .006) * gs(y, .008, .01);
    d += f.cheek * gs(X, .049, .015) * gs(y, -.021, .013) - f.hollow * gs(X, .05, .013) * gs(y, -.058, .018) - .0025 * gs(X, .064, .01) * gs(y, .03, .02);
    const np = clamp((.016 - y) / .05, 0, 1), end = sm(-.0465, -.0385, y) * sm(.03, .008, y); d += (.0065 + (f.nose - .0065) * np ** 1.15 + f.hook * gs(np, .4, .16)) * Math.exp(-Math.pow(X / (f.nw * (.95 + np * .28)), 2.4) * .62) * end;
    d += .0026 * gs(X, 0, .0075) * gs(y, -.0345, .006) + .0078 * gs(X, f.nw * 1.5, .0042) * gs(y, -.0385, .0052) - .0024 * gs(X, f.nw * 1.5 + .0085, .003) * gs(y, -.038, .007);
    d += .0034 * gs(X, 0, .024) * gs(y, -.067, .017) - .0011 * gs(X, 0, .0028) * gs(y, -.0545, .005) + .0026 * f.lip * gs(X, .004, .011) * gs(y, -.0632 - X * .06, .0026) - .0036 * sm(.0255, .021, X) * gs(y, -.0668 + X * X * 3, .0016) + .0036 * f.lip * gs(X, 0, .0115) * gs(y, -.0715, .0037) - .0036 * gs(X, 0, .016) * gs(y, -.0815, .0052) + f.chin * gs(X, 0, .0175) * gs(y, -.1, .0115) - .0014 * gs(X, .0255, .003) * gs(y, -.067, .004);
    d -= (.0011 + .0016 * f.old) * gs(X - .0215 - (-.04 - y) * .42, 0, .0032) * sm(-.036, -.046, y) * sm(-.075, -.06, y); d -= .0009 * f.old * (gs(y, .05, .0018) + gs(y, .061, .0018) + gs(y, .072, .0018)) * sm(.05, .03, X); d -= .0015 * f.old * gs(y, -.013 - Math.abs(X - .03) * -.1, .0026) * gs(X, .03, .011);
    const nz = .7 + .3 * Math.sin(x * 620 + y * 240) * Math.sin(y * 510 - x * 130); if (beard) d += .0085 * nz * sm(-.048, -.078, y + X * .35 - .006) * (1 - gs(X, 0, .019) * gs(y, -.067, .0075)); if (tash) d += .0042 * nz * gs(y, -.0565 - X * .16, .0038) * sm(.03, .02, X);
    return z + d * m;
  };
  const eyeTh = Math.asin(EYE.y / TOP); f.ez = front(EYE.x, EYE.y, eyeTh) - .0118;
  /** th: latitude, a: angle round the head (PI/2 is the face) */
  f.point = (th, a) => {
    const y = TOP * Math.sin(th), w = W(th), ca = Math.cos(a), sa = Math.sin(a), x = w * ca; let z = sa >= 0 ? front(x, y, th) : -look(th, 3) * Math.pow(Math.max(0, 1 - ca * ca), .46);
    if (sa >= 0) { const u = (Math.abs(x) - EYE.x) / .0138, v = y - EYE.y, dx = Math.abs(x) - EYE.x, rr = Math.hypot(u, v / .0115); if (rr < 1.75) { const c = Math.max(0, 1 - u * u), sd = Math.min(.0043 * c ** .75 + .0008 * u - v, v + .0039 * c ** .9), s2 = EYE.r ** 2 - dx * dx - v * v, sz = f.ez + (s2 > 0 ? Math.sqrt(s2) : -Math.sqrt(-s2) * .3); const lid = sz - clamp((c > 0 ? sd : -.0024) * .95, -.0019, .0045), mk = sm(1.75, 1.0, rr); z = lerp(z, lid, mk); } }
    return [x, y, z + (sa < 0 || th > 1.2 ? 0 : 0)];
  };
  /** 0..1 how much hair grows here */
  f.hair = (x, y, z) => { const X = Math.abs(x); const line = z > .0 ? lerp(.079 - (f.old ? -.006 : 0) + .0012 * Math.sin(X * 170) - .012 * gs(X, .0, .02) * 0, fem ? .02 : -.018, sm(.052, .074, X)) : lerp(fem ? -.02 : -.012, fem ? -.085 : -.066, sm(0, -.045, z)); return sm(line - .005, line + .006, y); };
  return f;
}
/** Painted per pixel from the bind pose: brows, lashes, lips, stubble. fc = hair colour, beard (0 none, .35 shaven, .6 moustache, 1 full). */
export const FACE_GLSL = (cy, cz) => `if(vBind.y>1.5&&abs(vBind.x)<.1){vec3 f=vBind-vec3(0.,${cy.toFixed(4)},${cz.toFixed(4)});float X=abs(f.x),y=f.y,fr=smoothstep(.0,.03,f.z);vec3 base=diffuseColor.rgb,hr=vFc.rgb;float male=step(.1,vFc.w),old=0.;
float st=rn(vec3(f.x*2600.,f.y*700.,f.z*900.)),sb=rn(f*vec3(2100.,2100.,900.));
base=mix(base,base*vec3(1.1,.8,.76),fr*(.5*exp(-pow((X-.046)/.016,2.)-pow((y+.026)/.016,2.))+.55*exp(-pow(X/.012,2.)-pow((y+.036)/.01,2.))));
float u=(X-.0315)/.0138,c=max(0.,1.-u*u),yu=.005+.0043*pow(c,.75)+.0008*u,yl=.005-.0039*pow(c,.9),inx=smoothstep(1.12,.9,abs(u));
base*=1.-fr*.34*exp(-pow((X-.026)/.015,2.)-pow((y-.011)/.009,2.));base*=1.-fr*.16*exp(-pow((X-.029)/.011,2.)-pow((y+.0075)/.005,2.));
base*=1.-fr*.5*inx*exp(-pow((y-yu-.0036)/.0011,2.));
base=mix(base,vec3(.018,.012,.01),fr*inx*.95*exp(-pow((y-yu)/(.0011+.0005*u),2.)));base=mix(base,vec3(.06,.03,.025),fr*inx*.55*exp(-pow((y-yl)/.0009,2.)));base=mix(base,base*vec3(1.15,.62,.6),fr*exp(-pow((X-.0183)/.0025,2.)-pow((y-.0038)/.0025,2.)));
float bu=clamp((X-.0115)/.039,0.,1.),yb=.0225+.0068*sin(bu*2.1)-.0048*bu*bu,bw=mix(.0035,.0012,bu)*(male>.5?1.2:.8);float br=smoothstep(bw*1.25,bw*.35,abs(y-yb)+(st-.5)*.0018)*smoothstep(.0095,.0135,X)*smoothstep(.0515,.046,X);base=mix(base,hr*.8,fr*br*(.62+.35*st));
float cu=.0011*exp(-pow((X-.0045)/.003,2.))-.0009*exp(-pow(X/.002,2.)),lw=sqrt(max(0.,1.-pow(X/.0245,2.))),ml=-.0668+X*X*3.,lt=ml+(.0062+cu)*lw,lb=ml-(male>.5?.0078:.0095)*lw;float lp=smoothstep(-.0007,.0007,lt-y)*smoothstep(-.0009,.0009,y-lb)*smoothstep(.0255,.0225,X);
vec3 lc=base*(male>.5?vec3(.86,.6,.57):vec3(.88,.5,.48));base=mix(base,lc*(y<ml?1.12:.9)*(.92+.16*rn(vec3(f.x*1500.,f.y*200.,1.))),fr*lp*.85);base=mix(base,vec3(.05,.018,.015),fr*.85*exp(-pow((y-ml)/.00085,2.))*smoothstep(.0262,.0225,X));
base=mix(base,vec3(.035,.014,.01),fr*.9*smoothstep(1.2,.6,length(vec2((X-.0075)/.0038,(y+.0437)/.0021))));base*=1.-fr*.2*exp(-pow((y+.048)/.0035,2.)-pow(X/.011,2.));base*=1.-fr*.22*exp(-pow((X-.0185)/.0022,2.)-pow((y+.039)/.005,2.));
float jaw=smoothstep(-.046,-.07,y+X*.32-.008)*smoothstep(-.02,.015,f.z)*(1.-.0)+smoothstep(.014,.004,abs(X-.069))*smoothstep(.0,-.03,y)*.6*smoothstep(-.005,.02,f.z);float mo2=smoothstep(.0062,.003,abs(y+.0555+X*.14))*smoothstep(.028,.021,X);float lipx=1.-lp;
float stub=clamp(jaw+mo2,0.,1.)*lipx*male;base=mix(base,base*vec3(.74,.76,.8),stub*.4);base=mix(base,hr*.55,stub*.42*smoothstep(.55,.8,sb));
float full=clamp(jaw,0.,1.)*lipx*step(.8,vFc.w)+mo2*lipx*step(.5,vFc.w);base=mix(base,hr*(.55+.8*st),clamp(full,0.,1.)*.96);
diffuseColor.rgb=base;}`;
