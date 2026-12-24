/** GLSL for liquid metal. BAKE lights a ball of the metal once; METAL looks that picture up for every pixel. */

export const BAKE_VERT = `#version 300 es
out vec2 vN;
void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vN = c * 2.0 - 1.0; gl_Position = vec4(vN, 0.0, 1.0); }`;

/**
 * Every pixel is one direction the surface can face. The colour is what a mirror facing that way shows someone
 * looking straight at the page: a photo studio in front, and the page itself behind. Alpha is the page's share.
 */
export const BAKE = `#version 300 es
precision highp float;
in vec2 vN; out vec4 o;
uniform vec3 uF0; uniform float uRough, uExposure; uniform int uStudio;
const float PI = 3.14159265;
// A rectangular lamp seen from the middle of the room: direction, half size, edge softness.
float lamp(vec3 r, vec3 dir, vec2 size, float soft) {
  dir = normalize(dir); float k = dot(r, dir); if (k <= 0.02) return 0.0;
  vec3 a = normalize(cross(vec3(0.0, 1.0, 0.001), dir)), b = cross(dir, a);
  vec2 q = abs(vec2(dot(r, a), dot(r, b)) / k) - size;
  return 1.0 - smoothstep(-soft, soft, max(q.x, q.y));
}
vec3 studio(vec3 r) {
  float up = r.y;
  if (uStudio == 1) { // gold: a warm room, wide lamps, brown shadows rather than black ones
    vec3 c = mix(vec3(0.16, 0.07, 0.025), vec3(0.80, 0.62, 0.44), smoothstep(-0.7, 0.8, up));
    c *= 1.0 - 0.90 * smoothstep(-0.62, -0.36, up) * (1.0 - smoothstep(-0.22, 0.02, up));
    c *= 1.0 - 0.70 * lamp(r, vec3(0.8, 0.6, 0.5), vec2(0.22, 0.5), 0.14);
    c += vec3(4.6, 4.3, 3.9) * lamp(r, vec3(-0.45, 1.0, 0.75), vec2(0.8, 0.26), 0.08);
    c += vec3(1.05, 0.98, 0.86) * lamp(r, vec3(0.0, 0.28, 1.0), vec2(1.3, 0.36), 0.30);
    c += vec3(2.8, 2.0, 1.2) * lamp(r, vec3(1.0, 0.0, 0.42), vec2(0.13, 1.1), 0.07);
    c += vec3(2.2, 1.15, 0.45) * lamp(r, vec3(-0.5, -1.0, 0.5), vec2(0.9, 0.17), 0.10);
    return c;
  }
  if (uStudio == 2) { // black: a dark room, a few thin lamps
    vec3 c = mix(vec3(0.03), vec3(0.28, 0.31, 0.38), smoothstep(-0.2, 1.0, up));
    c += vec3(9.0, 9.4, 10.2) * lamp(r, vec3(-0.4, 1.0, 0.45), vec2(0.8, 0.20), 0.05);
    c += vec3(4.6, 5.0, 6.0) * lamp(r, vec3(1.0, 0.25, 0.2), vec2(0.12, 1.0), 0.05);
    c += vec3(2.6, 2.7, 3.2) * lamp(r, vec3(-0.7, -1.0, 0.3), vec2(0.7, 0.10), 0.06);
    return c;
  }
  // chrome: a black room with one huge white wall and a few strips. No greys to hide in, which is what makes it look wet
  vec3 c = vec3(0.0015);
  float wall = dot(r, normalize(vec3(-0.62, 0.74, 0.28)));
  c += vec3(1.75) * smoothstep(0.10, 0.36, wall) * (1.0 - 0.50 * smoothstep(0.62, 0.84, wall));
  c += vec3(0.75) * smoothstep(0.90, 0.985, wall);
  c += vec3(2.1) * lamp(r, vec3(0.85, -0.30, 0.42), vec2(0.05, 1.0), 0.05);
  c += vec3(0.34) * lamp(r, vec3(0.55, -0.55, 0.62), vec2(0.30, 0.10), 0.12);
  c += vec3(2.2) * lamp(r, vec3(0.30, -1.0, 0.10), vec2(1.2, 0.09), 0.05);
  c += vec3(1.3) * lamp(r, vec3(0.9, 0.75, -0.05), vec2(0.9, 0.09), 0.06);
  return c;
}
void main() {
  float r = length(vN); vec2 xy = vN / max(1.0, r / 0.998);
  vec3 n = vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy)))), sum = vec3(0.0); float page = 0.0, w = 0.0;
  vec3 a = normalize(cross(abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n)), b = cross(n, a);
  for (int i = 0; i < 64; i++) {
    float u = (float(i) + 0.5) / 64.0, f = float(i) * 2.39996323, al = uRough * uRough;
    float t = al * sqrt(u / max(1e-4, 1.0 - u * 0.985));                      // GGX spread for the metal's roughness
    vec3 h = normalize(n + (a * cos(f) + b * sin(f)) * t); float vh = max(h.z, 0.0);
    vec3 d = 2.0 * vh * h - vec3(0, 0, 1);
    vec3 F = uF0 + (1.0 - uF0) * pow(1.0 - vh, 5.0);
    float down = (1.0 - smoothstep(-0.95, -0.30, d.z));                               // rays that turn right back and meet the page
    sum += F * studio(d) * (1.0 - down) * mix(1.0, 0.16, (1.0 - smoothstep(-0.45, 0.25, d.z))); page += down * dot(F, vec3(0.333)); w += 1.0;
  }
  vec3 c = sum / w * uExposure;
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.55);                                // roll the lamps off before they clip
  o = vec4(c, page / w * (uStudio == 0 ? 0.12 : 1.0));                        // chrome keeps a black hairline at its rim instead of the page
}`;

export const VERT = `#version 300 es
uniform vec4 uTile;   // where in the shared canvas, device px: x, y (from the bottom), w, h
uniform vec2 uCanvas, uSize; uniform float uBleed;
out vec2 vP;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vP = vec2(c.x, 1.0 - c.y) * (uSize + 2.0 * uBleed) - uBleed;                // CSS px from the element's corner, y down
  gl_Position = vec4((uTile.xy + c * uTile.zw) / uCanvas * 2.0 - 1.0, 0.0, 1.0);
}`;

export const METAL = `#version 300 es
precision highp float;
#define MAX 12
in vec2 vP; out vec4 o;
uniform vec2 uSize; uniform float uPx, uTime, uSeed;
uniform sampler2D uBall;
uniform int uForm;                 // 0 outline, 1 solid, 2 pool
uniform float uRadius, uWidth, uBezel; uniform bool uOval; uniform float uHug;
uniform int uCount; uniform vec4 uDrop[MAX]; uniform float uDropR[MAX]; uniform float uFuse;
uniform vec3 uF0, uPage, uFace;    // the colours the metal picks up from the interface, linear
uniform float uFlow, uGrain, uFringe, uFilm, uShadow, uGlow, uTurn, uAlpha, uCalm, uSweep;
uniform vec4 uLabel;               // where the text sits: centre, half size
uniform vec4 uArc;                 // start and length along the outline in px, how closed 0..1, bead at the head
uniform vec2 uBusy;                // amount, position 0..1
uniform vec4 uPointer;             // x, y, strength, reach
uniform vec4 uWave;                // x, y, age in s, strength
const float PI = 3.14159265;

vec3 gam(vec3 c) { c = clamp(c, 0.0, 1.0); return max(1.055 * pow(c, vec3(0.4166667)) - 0.055, 0.0); }

vec3 box(vec2 p, vec4 s, float r) { // distance and outward direction
  vec2 q = p - s.xy, a = abs(q) - s.zw + r, g = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0); float l = length(max(a, 0.0));
  if (a.x > 0.0 && a.y > 0.0) return vec3(l - r, g * a / max(l, 1e-4));
  return a.x > a.y ? vec3(a.x - r, g.x, 0.0) : vec3(a.y - r, 0.0, g.y);
}
vec3 oval(vec2 p, vec4 s) {
  vec2 q = p - s.xy, a = q / s.zw, b = a / s.zw; float k = length(a), l = max(length(b), 1e-5);
  return vec3(k * (k - 1.0) / l, b / l);
}
vec3 shape(vec2 p) {
  if (uForm < 2) { vec4 s = vec4(uSize * 0.5, uSize * 0.5); return uOval ? oval(p, s) : box(p, s, uRadius); }
  vec3 m = box(p, uDrop[0], uDropR[0]);
  for (int i = 1; i < uCount; i++) {
    vec3 b = box(p, uDrop[i], uDropR[i]); float h = clamp(0.5 + 0.5 * (m.x - b.x) / uFuse, 0.0, 1.0);
    m = mix(m, b, h) - vec3(uFuse * h * (1.0 - h), 0.0, 0.0);                 // surface tension pulls neighbours into one bead
  }
  return m;
}
// Slow swirl. Each step bends the next one, so it folds like a liquid rather than rolling like a sine.
vec2 swirl(vec2 p, float t) {
  p += uSeed * vec2(3.1, 1.7);
  p += 0.75 * sin(p.yx * 1.25 + vec2(t * 0.9, -t * 0.7) + uSeed);
  p += 0.45 * sin(p.yx * 2.30 + vec2(-t * 0.6, t * 1.1));
  return vec2(sin(p.x + 0.7 * p.y), cos(p.y - 0.6 * p.x));
}
// Broad zones of light that travel across a polished face, creased by long folds lying on a slant.
vec2 sweep(vec2 p, float t, float len) {
  vec2 q = vec2(0.86 * p.x + 0.50 * p.y, -0.50 * p.x + 0.86 * p.y) / max(uGrain, 1.0);
  float fold = sin(q.x * 0.55 + 0.9 * sin(q.y * 0.42 + t * 0.6 + uSeed) + t * 0.35), crease = sin(q.x * 1.45 + 1.6 * fold + 0.5 * q.y - t * 0.5);
  crease *= crease * crease;
  float a = 6.2831853 * dot(p, vec2(0.80, 0.42)) / len + 1.15 * fold + 0.55 * crease - t * 1.5 + uSeed * 2.0;
  return vec2(cos(a), -sin(a)) * (0.44 + 0.10 * crease);
}
// Distance travelled clockwise around the outline from the top middle, and the full length.
vec2 along(vec2 p) {
  vec2 c = uSize * 0.5, q = p - c, b = c - uWidth * 0.5;
  if (uOval) { float P = PI * (3.0 * (b.x + b.y) - sqrt((3.0 * b.x + b.y) * (b.x + 3.0 * b.y))); return vec2(fract(atan(q.x / b.x, -q.y / b.y) / (2.0 * PI) + 1.0) * P, P); }
  float r = max(uRadius - uWidth * 0.5, 0.5); vec2 e = b - r, a = abs(q); float quarter = PI * 0.5 * r, P = 4.0 * (e.x + e.y + quarter), s;
  if (a.x > e.x && a.y > e.y) s = e.x + r * atan(a.x - e.x, a.y - e.y);
  else if (b.y - a.y < b.x - a.x) s = min(a.x, e.x); else s = e.x + quarter + e.y - min(a.y, e.y);
  if (q.x >= 0.0) s = q.y <= 0.0 ? s : P * 0.5 - s; else s = q.y > 0.0 ? P * 0.5 + s : P - s;
  return vec2(s, P);
}
// How thick a pour is, x px from its start: a drawn-out tail and a heavier head when it has them, even otherwise.
float fill(float x) {
  if (uArc.w <= 0.0) return 1.0;
  float a = clamp(x / max(min(uWidth * 6.0, uArc.y * 0.6), 0.01), 0.0, 1.0), k = (uArc.y - x - uWidth * 0.8) / (uWidth * 2.0);
  return a * (2.0 - a) * (1.0 + uArc.w * exp(-k * k));
}

void main() {
  vec3 m = shape(vP); float d = -m.x; vec2 N = m.yz;
  if (uForm == 0 && d > uWidth * 2.4 + 22.0) { o = vec4(0.0); return; }        // the empty middle of an outline costs nothing
  vec2 lat; float e, dome, full = 1.0;                                                // sideways lean of the surface, distance inside the metal
  vec2 to = vP - uPointer.xy; float near = uPointer.z * exp(-dot(to, to) / (uPointer.w * uPointer.w));
  float ring = 0.0; vec2 ringDir = vec2(0.0);
  if (uWave.w > 0.001) { vec2 v = vP - uWave.xy; float l = max(length(v), 1e-3), x = (l - uWave.z * 330.0) / 13.0; ring = uWave.w * exp(-x * x) ; ringDir = v / l * ring * x; }
  if (uForm == 0) {
    vec2 a = along(vP); vec2 q = vP / max(uGrain, 1.0); vec2 w = swirl(q, uTime);
    float body = 0.5 * uWidth * (1.0 + 0.24 * uFlow * w.x) * (1.0 + min(0.95, 5.5 / uWidth) * near + min(0.7, 4.0 / uWidth) * ring), P = a.y;
    // The ends are true round caps: past an end, measure to the end's centre instead of straight across.
    float x = mod(a.x - uArc.x + P, P), r = min(0.5 * uWidth * (1.0 + uArc.w), uArc.y * 0.5), hi = uArc.y - r, lo = uArc.w > 0.0 ? 0.0 : r;
    float past = x > hi ? (x - hi < P - x + lo ? x - hi : x - P - lo) : min(x - lo, 0.0), at = past > 0.0 ? hi : past < 0.0 ? lo : x;
    past *= 1.0 - uArc.z;
    float g = mix(fill(at), 1.0, uArc.z), h = body * g, slope = past == 0.0 ? body * (1.0 - uArc.z) * (fill(at + 0.75) - fill(at)) / 0.75 : 0.0;
    h = max(mix(h, body * 0.22, uBusy.x), 0.02) * step(0.01, uArc.y); slope *= 1.0 - uBusy.x;
    float c = mix(uWidth * 0.5, h - 0.6, uHug) - near * min(uWidth * 0.22, 1.4), up = c - d;
    e = h - length(vec2(past, up)); full = clamp(h / (uWidth * 0.3), 0.0, 1.0);
    if (uBusy.x > 0.0) {                                                      // the bead that runs round while something loads
      float t = fract(uBusy.y - a.x / P), ahead = t > 0.7 ? (1.0 - t) * P : 0.0, u = ahead > 0.0 ? 0.0 : t;
      float hb = max(body * 1.35 * uBusy.x * exp(-u * 3.4) * (1.0 - smoothstep(0.4, 0.7, u)), 0.02), ub = mix(uWidth * 0.5, hb * 0.7, uHug) - d, eb = hb - length(vec2(ahead, ub));
      full = clamp(max(h, hb * exp(-ahead / uWidth)) / (uWidth * 0.3), 0.0, 1.0);
      if (uHug > 0.5 && ahead == 0.0 ? hb > h : eb > e) { e = eb; h = hb; up = ub; past = ahead; slope = ahead > 0.0 ? 0.0 : 3.4 * hb / P; }
    }
    e /= sqrt(1.0 + slope * slope); e -= 0.5 * (1.0 - smoothstep(0.1, 0.5, h));
    slope += 0.10 * uFlow * w.y;
    vec2 T = vec2(-N.y, N.x), t = vec2(past, up) / max(h, 0.02); t /= max(1.0, length(t)); dome = sqrt(max(0.0, 1.0 - dot(t, t)));
    float flatTop = uSweep * smoothstep(6.0, 14.0, uWidth), m2 = dot(t, t);        // wide bands are polished flat, with the bend kept to the rim
    lat = (N * t.y + T * t.x) * mix(1.0, m2 * m2, flatTop) - T * slope + ringDir * 0.35 + uFlow * 0.40 * (1.0 - 0.8 * uSweep) * swirl(q * 0.55 + 4.0, uTime * 0.8) * (0.35 + 0.65 * dome);
    lat += uSweep * 1.15 * sweep(vP, uTime, max(90.0, 0.62 * (uSize.x + uSize.y))) * (0.45 + 0.55 * dome);
    vec3 n = normalize(vec3(lat, dome + 0.02)); lat = n.xy;
  } else {
    float grow = near * 1.2; d += grow; e = d;
    vec2 lb = abs(vP - uLabel.xy) - uLabel.zw; float calm = uCalm * (1.0 - smoothstep(0.0, 62.0, length(max(lb, 0.0) * vec2(1.0, 0.4))));
    float u = clamp(1.0 - d / uBezel, 0.0, 1.0); dome = sqrt(max(0.0, 1.0 - u * u * u * u));
    vec2 w = swirl(vP / max(uGrain, 1.0), uTime);
    lat = N * u * u + uFlow * 0.19 * (1.0 - 0.75 * uSweep) * w * (0.35 + 0.65 * dome) * (1.0 - 0.84 * calm * dome) + ringDir * 0.5 - to / uPointer.w * near * 0.55 * (1.0 - 0.7 * calm);
    lat.y += 0.13 * (vP.y / uSize.y * 2.0 - 1.0) * dome - 0.09 * calm * dome;
    vec2 rest = vec2(-0.30, -0.36) + 0.05 * w;                                  // facing the white wall
    lat += uSweep * dome * mix(sweep(vP, uTime, clamp(uSize.x * 0.62, 60.0, 300.0)), rest, calm);                                              // behind a label, face the big lamp and hold still
    vec3 n = normalize(vec3(lat, max(dome, 0.02))); lat = n.xy;
  }
  float cs = cos(uTurn), sn = sin(uTurn); vec2 k = mat2(cs, sn, -sn, cs) * lat;
  float wide = uForm == 0 ? clamp(uWidth / 14.0, 0.0, 1.0) : 1.0;             // thin outlines have room for fewer colours across them
  vec2 at = k * vec2(0.496, -0.496) + 0.5; vec4 hit = texture(uBall, at); vec3 metal = hit.rgb;
  // Split the reflection into six bands from red to violet, each looking a little further along, so every edge
  // between bright and dark opens into a spectrum: orange on one side, cyan and blue on the other.
  if (uFringe > 0.0) {
    vec2 go = (k * 0.055 + vec2(0.030, -0.046)) * uFringe * (0.35 + 0.65 * wide);
    metal = texture(uBall, at - go).rgb * vec3(0.46, 0.00, 0.00) + texture(uBall, at - go * 0.6).rgb * vec3(0.36, 0.18, 0.00)
          + texture(uBall, at - go * 0.2).rgb * vec3(0.18, 0.40, 0.04) + texture(uBall, at + go * 0.2).rgb * vec3(0.00, 0.34, 0.18)
          + texture(uBall, at + go * 0.6).rgb * vec3(0.00, 0.08, 0.40) + texture(uBall, at + go).rgb * vec3(0.00, 0.00, 0.38);
  }
  // A film like oil on the surface. Its colour follows its thickness, which drifts, and the slant it is seen at.
  if (uFilm > 0.0) {
    vec2 f = vP / max(uGrain, 1.0); float slant = dot(lat, lat);
    float thick = 1.15 + 0.42 * sin(f.x * 0.55 - f.y * 0.35 + uTime * 0.7 + uSeed) + 0.30 * sin(f.y * 0.9 + f.x * 0.2 - uTime * 0.5) + 1.25 * slant * wide + 0.35 * lat.x * wide;
    if (uForm == 0) { vec2 q = vP / uSize - 0.5; thick += (1.0 - wide) * (0.90 * q.x - 0.65 * q.y); }   // so they change along their length instead
    vec3 film = 0.5 + 0.5 * cos(6.2831853 * (thick * vec3(1.0, 1.20, 1.46) + vec3(0.0, 0.02, 0.06)));
    film /= max(dot(film, vec3(0.2126, 0.7152, 0.0722)), 0.22);                // colour without changing how bright it is
    float keep = 1.0 - 0.72 * uCalm * (uForm == 0 ? 0.0 : dome);                                    // paler behind a label
    float l = dot(metal, vec3(0.2126, 0.7152, 0.0722));
    metal = mix(metal, metal * film, uFilm * keep * (1.0 - 0.6 * smoothstep(0.70, 1.0, l)) * max(1.0 - wide, 0.35 + 0.65 * smoothstep(0.02, 0.6, slant))) + uFilm * keep * 0.05 * film * smoothstep(0.1, 0.8, slant) * (1.0 - l) * (1.0 - uSweep);
    metal = max(metal, 0.0);
  }
  // Edges lean away from the reader and show the interface: the page outside, the button's own face inside.
  float inner = uForm == 0 ? (1.0 - smoothstep(-0.25, 0.25, dot(lat, N))) : 0.0;
  metal += hit.a * mix(uPage, uFace, inner) * uF0 * 0.6;
  float cover = clamp(e * uPx + 0.5, 0.0, 1.0) * uAlpha, x = max(-e, 0.0);
  // Shadow falls below, and light thrown off the metal lands above.
  float side = uForm == 0 && d > uWidth * 0.5 ? -1.0 : 1.0, below = 0.5 + 0.5 * N.y * side;
  float strength = uAlpha * full;
  float shade = uShadow * strength * (0.85 * exp(-x / 1.3) + 0.62 * below * exp(-x / 5.0));
  vec3 thrown = uF0 * uGlow * strength * exp(-x / 5.5) * (1.0 - below * 0.6);
  shade *= (1.0 - cover); 
  o = vec4(gam(metal) * cover + thrown * (1.0 - cover), cover + shade);
}`;
