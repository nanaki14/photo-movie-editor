#version 300 es
precision highp float;

in vec2 v_position;
out vec4 outColor;

uniform sampler2D u_photo;
uniform bool u_hasPhoto;
// 写真の配置（x, y, width, height）。v_position と同じ正規化座標
uniform vec4 u_photoRect;
uniform vec3 u_background;

// テキストを描いた画像（乗算済みアルファ）。出力枠と同じ大きさで、下の行から並ぶ
uniform sampler2D u_text;
uniform bool u_hasText;

// エフェクト（値の意味と範囲は src/project/effects.ts）
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_temperature;
uniform float u_vignette;
uniform float u_grain;
uniform float u_grainSize;
// 短辺 1080px を 1 とした描画解像度の倍率。粒の大きさを解像度によらずそろえる
uniform float u_pixelScale;
// フレームごとに変わる乱数の種。同じ時刻なら同じ値になる
uniform uint u_seed;

const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 linearToSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// PCG 系の整数ハッシュ。sin を使うハッシュと違い、GPU による精度の差が出ない
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v;
}

// 明るさ・色温度・彩度はリニア空間で、コントラストは知覚的に均等な sRGB 空間で調整する
vec3 adjustColor(vec3 color) {
  vec3 linear = srgbToLinear(color);
  linear *= exp2(u_brightness);
  linear *= vec3(1.0 + 0.2 * u_temperature, 1.0, 1.0 - 0.2 * u_temperature);
  float luma = dot(linear, LUMA);
  linear = max(mix(vec3(luma), linear, 1.0 + u_saturation), 0.0);

  color = linearToSrgb(min(linear, 1.0));
  color = (color - 0.5) * (1.0 + u_contrast) + 0.5;
  return clamp(color, 0.0, 1.0);
}

// 縦横比は補正しない（出力枠に沿った楕円形に暗くなる）。sRGB 空間の値に掛ける
float vignette(vec2 position) {
  // 中心 0、四隅 1 になる距離
  float distance = length((position - 0.5) * 2.0) / sqrt(2.0);
  return 1.0 - u_vignette * smoothstep(0.35, 1.0, distance);
}

vec3 addGrain(vec3 color) {
  // 描画解像度での粒の大きさ。プレビューのように描画バッファが小さいと 1px 未満になる
  float scaledSize = u_grainSize * u_pixelScale;
  float cellSize = max(1.0, scaledSize);
  uvec2 cell = uvec2(floor(gl_FragCoord.xy / cellSize));
  uvec3 hash = pcg3d(uvec3(cell, u_seed));
  // 2 つの一様乱数の和で、0 付近に集まるノイズにする（-0.5〜0.5）
  float noise = (float(hash.x >> 8u) + float(hash.y >> 8u)) / 33554432.0 - 0.5;
  // 1px 未満の粒は描けないため、その 1px に含まれる複数の粒を平均したときと同じ強さに弱める
  // （平均した粒の強さは粒の大きさに比例する）。これでプレビューと書き出しの見た目をそろえる
  float amplitude = u_grain * 0.35 * min(1.0, scaledSize);
  // 中間調で強く、黒・白に近づくほど弱める。端で片側だけクリップされて明るさがずれるのを防ぐ
  float luma = dot(color, LUMA);
  float weight = 1.0 - pow(abs(luma * 2.0 - 1.0), 2.0);
  return clamp(color + noise * amplitude * weight, 0.0, 1.0);
}

void main() {
  vec3 color = u_background;

  if (u_hasPhoto) {
    vec2 uv = (v_position - u_photoRect.xy) / u_photoRect.zw;
    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
      color = texture(u_photo, uv).rgb;
    }
  }

  color = adjustColor(color);
  color *= vignette(v_position);

  // テキストには色味の調整と周辺減光をかけない。グレインは写真と同じようにかける
  if (u_hasText) {
    vec4 text = texture(u_text, vec2(v_position.x, 1.0 - v_position.y));
    color = text.rgb + color * (1.0 - text.a);
  }

  if (u_grain > 0.0) color = addGrain(color);

  outColor = vec4(color, 1.0);
}
