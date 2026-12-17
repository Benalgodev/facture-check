// Moteur Schematron minimal : exécute les assertions officielles avec un XPath 3.1 en JavaScript.
import { evaluateXPath, evaluateXPathToBoolean, evaluateXPathToNodes } from "fontoxpath";

type Let = [name: string, xpath: string];
type Assert = [id: string, warning: number, test: string, message: string];
interface Rule {
  c: string;
  lets: Let[];
  a: Assert[];
}
export interface RuleSet {
  version: string;
  ns: Record<string, string>;
  lets: Let[];
  patterns: { lets: Let[]; rules: Rule[] }[];
}
export interface Failure {
  id: string;
  warning: boolean;
  message: string;
  node: Node;
}
export interface Result {
  failures: Failure[];
  /** Identifiant de règle → nombre de contrôles effectués. */
  fired: Map<string, number>;
}

export function validate(doc: Document, rules: RuleSet): Result {
  const opts = { namespaceResolver: (p: string) => rules.ns[p] ?? null };
  const bind = (lets: Let[], node: Node, vars: Record<string, unknown>) =>
    lets.reduce<Record<string, unknown>>(
      (v, [name, xpath]) => ({
        ...v,
        [name]: evaluateXPath(xpath, node, null, v, evaluateXPath.ANY_TYPE, opts),
      }),
      vars,
    );

  const failures: Failure[] = [];
  const fired = new Map<string, number>();
  const base = bind(rules.lets, doc, {});
  for (const pattern of rules.patterns) {
    // Schematron : dans un « pattern », un nœud ne relève que de la première règle qui le vise.
    const seen = new Set<Node>();
    const patternVars = bind(pattern.lets, doc, base);
    for (const rule of pattern.rules) {
      for (const node of evaluateXPathToNodes<Node>(rule.c, doc, null, patternVars, opts)) {
        if (seen.has(node)) continue;
        seen.add(node);
        const vars = bind(rule.lets, node, patternVars);
        for (const [id, warning, test, message] of rule.a) {
          fired.set(id, (fired.get(id) ?? 0) + 1);
          if (!evaluateXPathToBoolean(test, node, null, vars, opts))
            failures.push({ id, warning: !!warning, message, node });
        }
      }
    }
  }
  return { failures, fired };
}
