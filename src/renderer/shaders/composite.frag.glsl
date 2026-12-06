#version 300 es
precision highp float;

in vec2 v_position;
out vec4 outColor;

uniform sampler2D u_photo;
uniform bool u_hasPhoto;
// 写真の配置（x, y, width, height）。v_position と同じ正規化座標
uniform vec4 u_photoRect;
uniform vec3 u_background;

void main() {
  vec3 color = u_background;

  if (u_hasPhoto) {
    vec2 uv = (v_position - u_photoRect.xy) / u_photoRect.zw;
    if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0)))) {
      color = texture(u_photo, uv).rgb;
    }
  }

  outColor = vec4(color, 1.0);
}
