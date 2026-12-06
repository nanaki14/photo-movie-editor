import * as stylex from "@stylexjs/stylex";
import { colors } from "../../ui/tokens.stylex.ts";
import {
  usePersistenceNotice,
  usePersistenceStatus,
  type PersistenceStatus,
} from "./persistence.ts";

const MESSAGES: Readonly<Record<PersistenceStatus, string>> = {
  starting: "",
  restoring: "前回の作業を復元しています…",
  idle: "",
  saving: "保存中…",
  saved: "ブラウザに保存しました",
  unavailable: "このブラウザでは自動保存できません",
  error: "保存できませんでした",
};

/** 自動保存の状態 */
export function SaveStatus() {
  const status = usePersistenceStatus();
  const notice = usePersistenceNotice();
  const isProblem = status === "unavailable" || status === "error";

  return (
    <>
      {notice && (
        <span role="alert" {...stylex.props(styles.root, styles.problem)}>
          {notice}
        </span>
      )}
      <span role="status" {...stylex.props(styles.root, isProblem && styles.problem)}>
        {MESSAGES[status]}
      </span>
    </>
  );
}

const styles = stylex.create({
  root: {
    color: colors.textMuted,
    fontSize: 12,
  },
  problem: {
    color: colors.danger,
  },
});
