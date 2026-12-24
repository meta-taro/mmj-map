/**
 * axe（axe-core）でアクセシビリティの違反を測り、**critical と serious を止める指摘にする。**
 *
 * smoke の自前の検査（文字の濃さ・焦点の枠・的の大きさ）は、決めた形だけを見る。
 * axe は名前の無いボタン・ラベルの無い入力欄・見出しの段飛びなど、規則の数が桁違いに多い。
 * moderate と minor は数えて出すだけで、止めない（直す順番を決める材料にする）。
 */
import type { Finding } from "./checks.js";

/** 測る規則の束。WCAG 2.2 の AA まで */
export const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

const IMPACTS = ["critical", "serious", "moderate", "minor"] as const;
type Impact = (typeof IMPACTS)[number];
const BLOCKING = new Set<string>(["critical", "serious"]);

export interface AxeViolation {
  readonly id: string;
  readonly impact: string | null;
  readonly nodes: readonly { readonly target: readonly unknown[] }[];
}

/** 頁の中で走らせる式。axe の本体を先に読み込んでから評価する */
export function axeExpression(source: string): string {
  return `${source}
;(async () => {
  try {
    const result = await axe.run(document, {
      runOnly: { type: "tag", values: ${JSON.stringify(AXE_TAGS)} },
      resultTypes: ["violations"],
    });
    return { violations: result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({ target: n.target })),
    })) };
  } catch (error) {
    return { error: String(error) };
  }
})()`;
}

/**
 * 頁から返った値を読む。**形が合わなければ null**（測れなかったことを、違反 0 件と取り違えない）。
 */
export function readAxe(value: unknown): AxeViolation[] | null {
  if (typeof value !== "object" || value === null) return null;
  const violations = (value as { violations?: unknown }).violations;
  if (!Array.isArray(violations)) return null;
  return violations as AxeViolation[];
}

/** 重さごとの違反の数（規則の数。1 つの規則に当たった所が多くても 1） */
export function countByImpact(violations: readonly AxeViolation[]): Record<Impact, number> {
  const counts: Record<Impact, number> = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const violation of violations) {
    const impact = violation.impact as Impact;
    if (impact in counts) counts[impact] += 1;
  }
  return counts;
}

/** critical と serious を、止める指摘にする */
export function axeFindings(page: string, width: number, violations: readonly AxeViolation[]): Finding[] {
  return violations
    .filter((violation) => violation.impact !== null && BLOCKING.has(violation.impact))
    .map((violation) => ({
      rule: "axe",
      detail: `${page} @${width}: ${violation.impact} ${violation.id}（${violation.nodes.length} か所。例: ${String(violation.nodes[0]?.target.join(" ") ?? "")}）`,
    }));
}
