#version 300 es
precision highp float;

// テキストの画像を、合成用のテクスチャに重ねる。影はこのシェーダーで 1 方向ずつぼかして作る。
// 座標は描画先と同じく、左下を原点とするピクセル（gl_FragCoord）で扱う。
out vec4 outColor;

// 乗算済みアルファの画像。描画先と同じ大きさ
uniform sampler2D u_source;
// ぼかす向き（(1, 0) か (0, 1)）
uniform vec2 u_direction;
// ガウスぼかしの標準偏差（ピクセル）。0 ならぼかさずにそのまま読む
uniform float u_sigma;
// 読み取る位置のずれ（ピクセル）。影を文字から下にずらすのに使う
uniform vec2 u_offset;
// true のとき、読んだ画像の不透明度だけを使い、u_tintColor（乗算済み）で塗る
uniform bool u_tint;
uniform vec4 u_tintColor;

// 片側で読む回数の上限。±3σ がこれを超えるときは間隔を広げ、テクスチャの線形補間で間を埋める
const int MAX_TAPS = 64;

void main() {
  vec2 size = vec2(textureSize(u_source, 0));
  vec2 pixel = gl_FragCoord.xy + u_offset;
  vec4 sum = texture(u_source, pixel / size);

  if (u_sigma > 0.0) {
    float radius = 3.0 * u_sigma;
    float stride = max(1.0, radius / float(MAX_TAPS));
    float weightSum = 1.0;
    for (int i = 1; i <= MAX_TAPS; i++) {
      float distance = float(i) * stride;
      if (distance > radius) break;
      float weight = exp(-0.5 * distance * distance / (u_sigma * u_sigma));
      vec2 delta = u_direction * distance;
      sum += weight * (texture(u_source, (pixel + delta) / size) + texture(u_source, (pixel - delta) / size));
      weightSum += 2.0 * weight;
    }
    sum /= weightSum;
  }

  outColor = u_tint ? u_tintColor * sum.a : sum;
}
