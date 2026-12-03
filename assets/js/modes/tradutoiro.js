// Tradutoiro: Spanish sentences to translate into Galician, typed out in full. Each sentence
// uses the words of one vocabulary lesson, and only comes up once that lesson is done.
import { bestScore, countEvent } from "../store.js";
import { clean, shuffled, withoutAccents } from "../text.js";
import { answerInput, backLink, el, finishPanel, focusSoon, progressBar, replace } from "../ui.js";

export const TRADUTOIRO_TITLE = "Tradutoiro";
const ROUND_SIZE = 10;

export function unlockedSentences(sentences) {
  return sentences.filter((sentence) => bestScore(sentence.lesson) !== undefined);
}

// Sentences are dealt from a shuffled deck, so none repeats until all of them have come up.
// Sentences unlocked since the deck was shuffled join it when it is shuffled again.
let deck = [];

function deal(sentences) {
  const round = [];
  deck = deck.filter((sentence) => sentences.includes(sentence));
  while (round.length < Math.min(ROUND_SIZE, sentences.length)) {
    if (!deck.length) deck = shuffled(sentences);
    const sentence = deck.pop();
    if (!round.includes(sentence)) round.push(sentence);
  }
  return round;
}

// A whole sentence can be right in more ways than the ones written down, so only case,
// punctuation and spacing are forgiven; a wrong accent counts, but the right spelling is shown.
// Returns { ok, match, accent }: the translation it matched, and whether only its accents differ.
function checkSentence(input, answers) {
  const given = clean(input);
  if (!given) return { ok: false };
  const options = answers.map(clean);
  const exact = options.indexOf(given);
  if (exact >= 0) return { ok: true, match: answers[exact] };
  const plain = withoutAccents(given);
  const index = options.findIndex((option) => withoutAccents(option) === plain);
  if (index >= 0) return { ok: true, match: answers[index], accent: true };
  return { ok: false };
}

// Sentences answered wrong come back at the end of the round until they are right. When an
// answer doesn't match, «A miña tamén vale» counts it as right: the score counts the first go.
function runRound(container, sentences, restart) {
  const round = deal(sentences);
  const queue = [...round];
  const failed = new Set();
  let cleared = 0;

  function showSentence() {
    if (!queue.length) {
      countEvent("tradutoiro");
      if (!failed.size) countEvent("tradutoiroPerfecto");
      replace(container, finishPanel({
        total: round.length,
        failed: failed.size,
        failedRows: [...failed].map((sentence) => [sentence.es, sentence.gl[0]]),
        backHref: "#/",
        backText: "Volver ao inicio",
        restart,
      }));
      return;
    }

    const sentence = queue[0];
    const retry = failed.has(sentence);
    const input = answerInput({ "aria-label": "A túa tradución ao galego" });
    const feedback = el("div", { "aria-live": "polite" });
    const checkButton = el("button", { class: "button", type: "submit" }, "Comprobar");
    const actions = el("div", { class: "actions" }, checkButton);
    let answered = false;

    // The valid translations other than the one already shown.
    const others = (shown) => {
      const rest = sentence.gl.filter((option) => option !== shown);
      return rest.length ? el("p", {}, "Tamén vale: ", ...rest.flatMap((option, i) => [i ? " · " : "", el("span", { lang: "gl" }, option)])) : null;
    };

    function settleRight(note, shown) {
      cleared++;
      input.classList.remove("wrong");
      input.classList.add("right");
      feedback.replaceChildren(el(
        "div",
        { class: "feedback right" },
        el("p", {}, el("strong", {}, "Correcto!")),
        note,
        others(shown)
      ));
    }

    function submit(event) {
      event.preventDefault();
      if (answered) {
        showSentence();
        return;
      }
      if (!input.value.trim()) return;
      answered = true;
      input.readOnly = true;
      queue.shift();
      const result = checkSentence(input.value, sentence.gl);
      if (result.ok) {
        // Sentences end in their own full stop, question or exclamation mark, so none is added.
        const note = result.accent ? el("p", {}, "Ollo aos tiles: escríbese ", el("strong", { lang: "gl" }, result.match)) : null;
        settleRight(note, result.match);
      } else {
        const firstTry = !failed.has(sentence);
        failed.add(sentence);
        queue.push(sentence);
        input.classList.add("wrong");
        const accept = el("button", {
          class: "button secondary",
          type: "button",
          onclick() {
            // The player's own translation was right after all.
            queue.pop();
            if (firstTry) failed.delete(sentence);
            accept.remove();
            settleRight(el("p", { class: "muted" }, "Contada como ben. Unha tradución que tamén vale: ", el("span", { lang: "gl" }, sentence.gl[0])), sentence.gl[0]);
            checkButton.textContent = queue.length ? "Seguinte" : "Rematar";
            focusSoon(checkButton);
          },
        }, "A miña tamén vale");
        feedback.replaceChildren(el(
          "div",
          { class: "feedback wrong" },
          el("p", {}, "Unha tradución correcta: ", el("strong", { lang: "gl" }, sentence.gl[0])),
          others(sentence.gl[0]),
          el("p", { class: "muted" }, "Se a túa di o mesmo doutra maneira, podes contala como ben.")
        ));
        actions.append(accept);
      }
      checkButton.textContent = queue.length ? "Seguinte" : "Rematar";
      focusSoon(checkButton);
    }

    replace(
      container,
      progressBar(cleared, round.length),
      el(
        "form",
        { class: "panel", onsubmit: submit },
        el("p", { class: "prompt-label" }, retry ? "Outra vez · Tradúcea ao galego" : "Tradúcea ao galego"),
        el("p", { class: "prompt", lang: "es" }, sentence.es),
        input,
        feedback,
        actions
      )
    );
    focusSoon(input);
  }

  showSentence();
}

export function tradutoiroView(sentences) {
  const container = el("div", {});
  const unlocked = unlockedSentences(sentences);
  if (!unlocked.length) {
    replace(container, el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, "Do castelán ao galego"),
      el("h1", {}, TRADUTOIRO_TITLE),
      el("p", {}, "Aquí traduces frases enteiras, escribíndoas ti. Cada frase usa as palabras dunha lección de vocabulario, así que as frases aparecen a medida que fas leccións."),
      el("div", { class: "actions" }, el("a", { class: "button", href: "#/vocabulario" }, "Ir ao vocabulario"))
    ));
  } else {
    const start = () => runRound(container, unlockedSentences(sentences), start);
    const begin = el("button", { class: "button", type: "button", onclick: start }, "Comezar");
    replace(container, el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, "Do castelán ao galego"),
      el("h1", {}, TRADUTOIRO_TITLE),
      el("p", {}, "Dámosche unha frase en castelán e ti escríbela enteira en galego. Usan as palabras das leccións de vocabulario que xa fixeches."),
      el("p", { class: "muted" }, `Roldas de ${ROUND_SIZE} frases entre as ${unlocked.length} que tes desbloqueadas, de ${sentences.length}. Se a túa tradución non coincide pero di o mesmo, podes contala como ben. O que falles volverá saír ao final.`),
      el("div", { class: "actions" }, begin)
    ));
    focusSoon(begin);
  }
  return el("div", { class: "narrow" }, backLink("#/", "Volver ao inicio"), container);
}
