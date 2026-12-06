import { Component, type ReactNode } from "react";

interface Props {
  fallback: (message: string) => ReactNode;
  children: ReactNode;
}

interface State {
  message: string | null;
}

/**
 * プレビューの初期化（WebGL2 のコンテキスト作成やシェーダーのコンパイル）に失敗しても、
 * エディタ全体が消えないようにする。
 */
export class PreviewErrorBoundary extends Component<Props, State> {
  override state: State = { message: null };

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  override render() {
    return this.state.message === null
      ? this.props.children
      : this.props.fallback(this.state.message);
  }
}
