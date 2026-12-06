/**
 * Cloudflare（cf CLI）へのデプロイ設定。
 * バックエンドを持たないため、`pnpm build` で作った dist を静的アセットだけの Worker として公開する。
 * 手順は AGENTS.md の「デプロイ」を参照。
 */
export default {
  worker: {
    name: "parapara",
    compatibilityDate: "2026-12-01",
  },
};
