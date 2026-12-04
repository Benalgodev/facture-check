import { ParseError, parseUbl } from "./ubl";
import { renderReport } from "./render";
import { validate } from "./validate";

const drop = document.getElementById("drop") as HTMLElement;
const input = document.getElementById("file") as HTMLInputElement;
const result = document.getElementById("result") as HTMLElement;

async function handle(file: File): Promise<void> {
  try {
    const inv = parseUbl(await file.text()); // lecture locale, rien n'est envoyé
    result.innerHTML = renderReport(inv, validate(inv));
  } catch (e) {
    const msg = e instanceof ParseError ? e.message : "Erreur inattendue lors de la lecture du fichier.";
    result.textContent = msg;
    result.className = "err";
    return;
  }
  result.className = "";
}

drop.addEventListener("click", () => input.click());
input.addEventListener("change", () => input.files?.[0] && void handle(input.files[0]));
drop.addEventListener("dragover", (e) => {
  e.preventDefault();
  drop.classList.add("over");
});
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("over");
  const f = e.dataTransfer?.files[0];
  if (f) void handle(f);
});
