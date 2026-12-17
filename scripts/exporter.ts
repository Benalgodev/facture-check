// Écrit sur disque les factures utilisées par tests/engine.test.ts, pour scripts/reference.py.
import { mkdirSync, writeFileSync } from "node:fs";
import { SAMPLES } from "../src/samples";
import { variantes } from "../tests/outils";

const dossier = process.argv[2];
mkdirSync(dossier, { recursive: true });
[...Object.values(SAMPLES), ...variantes()].forEach((xml, i) =>
  writeFileSync(`${dossier}/${String(i).padStart(3, "0")}.xml`, xml),
);
