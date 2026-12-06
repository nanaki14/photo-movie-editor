import * as stylex from "@stylexjs/stylex";
import { useId, type ReactNode } from "react";
import { colors, space } from "../../ui/tokens.stylex.ts";

/** インスペクターの見出し付きの区画 */
export function InspectorSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} {...stylex.props(styles.section)}>
      <h2 id={headingId} {...stylex.props(styles.heading)}>
        {title}
      </h2>
      {children}
    </section>
  );
}

const styles = stylex.create({
  section: {
    display: "grid",
    gap: space.lg,
    padding: space.lg,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  heading: {
    margin: 0,
    fontSize: 13,
    fontWeight: 700,
  },
});
