#version 300 es

// 頂点バッファを使わず、gl_VertexID から画面全体を覆う三角形を 1 枚描く。
// v_position は出力枠の左上を (0, 0)、右下を (1, 1) とする座標。
out vec2 v_position;

void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_position = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
