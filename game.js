const stage = document.querySelector("#stage");
const flightLayer = document.querySelector("#flights");
const preview = document.querySelector("#preview");
const counter = document.querySelector("#flight-count");
const stageStatus = document.querySelector("#stage-status");
const catchHint = document.querySelector("#catch-hint");
const clear = document.querySelector("#clear");
const form = document.querySelector("#launch-form");
const input = document.querySelector("#emoji-input");
const message = document.querySelector("#message");
const announcement = document.querySelector("#announcement");
const presets = document.querySelector("#presets");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const touchPointer = matchMedia("(pointer: coarse)");

const segmenter = typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
  : null;
const emojiStart = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]\uFE0F?\u20E3)/u;
// Older Safari can still recognize emoji joins, skin tones, flags and keycaps.
const emojiSequence = /[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{1,2}|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:[\u{E0020}-\u{E007E}]+\u{E007F}|(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)/gu;

const maxFlights = 24;
const motions = ["twirl", "wobble", "pulse", "bounce"];
const flights = [];
let nextId = 0;
let animationFrame;
let stageWidth = stage.clientWidth;
let stageHeight = stage.clientHeight;

function findEmojis(value) {
  if (!segmenter) return value.match(emojiSequence) ?? [];

  const emojis = [];
  for (const { segment } of segmenter.segment(value)) {
    if (emojiStart.test(segment)) emojis.push(segment);
  }
  return emojis;
}

function placeFlights(now) {
  const widthRadius = stageWidth / 2 - 35;
  const heightRadius = stageHeight / 2 - 78;

  for (const flight of flights) {
    const angle = reducedMotion.matches
      ? flight.angle
      : flight.angle + (now - flight.startedAt) * flight.speed;
    flight.x = stageWidth / 2 + Math.cos(angle) * widthRadius * flight.radius;
    flight.y = stageHeight / 2 + Math.sin(angle) * heightRadius * flight.radius;
    flight.button.style.transform = `translate3d(${flight.x}px, ${flight.y}px, 0) translate(-50%, -50%)`;
  }
}

function animateFlights(now) {
  placeFlights(now);
  animationFrame = requestAnimationFrame(animateFlights);
}

function updateMotion() {
  if (flights.length && !reducedMotion.matches) {
    animationFrame ??= requestAnimationFrame(animateFlights);
  } else {
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    placeFlights(performance.now());
  }
}

function updateField() {
  const isFlying = flights.length > 0;
  counter.textContent = flights.length;
  stageStatus.textContent = isFlying ? "В полёте" : "К запуску готово";
  catchHint.hidden = !isFlying;
  preview.hidden = isFlying;
  clear.setAttribute("aria-disabled", String(!isFlying));
  updateMotion();
}

function createFlight(emoji, startedAt) {
  const id = nextId++;
  const button = document.createElement("button");
  const glyph = document.createElement("span");
  button.type = "button";
  button.className = "flight";
  button.setAttribute("aria-label", `Поймать ${emoji}`);
  glyph.setAttribute("aria-hidden", "true");
  glyph.textContent = emoji;
  button.append(glyph);
  button.style.setProperty("--motion", motions[id % motions.length]);
  button.style.setProperty("--duration", `${1.6 + (id % 5) * 0.34}s`);
  button.style.setProperty("--size", `${34 + (id * 11) % 24}px`);

  const flight = {
    button,
    startedAt,
    angle: id * 2.39996 - 0.65,
    radius: 0.49 + (id % 5) * 0.125,
    speed: (0.00055 + (id % 7) * 0.0001) * (id % 3 === 0 ? -1 : 1),
    x: 0,
    y: 0,
  };

  button.addEventListener("click", (event) => {
    const index = flights.indexOf(flight);
    flights.splice(index, 1);
    button.remove();

    if (!reducedMotion.matches) {
      const burst = document.createElement("i");
      burst.className = "burst";
      burst.style.left = `${flight.x}px`;
      burst.style.top = `${flight.y}px`;
      flightLayer.append(burst);
      burst.addEventListener("animationend", () => burst.remove(), { once: true });
    }

    updateField();
    announcement.textContent = `Поймано ${emoji}. На орбите ${flights.length}.`;
    if (event.detail === 0) (flights[index]?.button ?? flights[0]?.button ?? input).focus();
  });

  flightLayer.append(button);
  flights.push(flight);
}

function launch(emojis) {
  const startedAt = performance.now();
  const incoming = emojis.slice(-maxFlights);
  const excess = Math.max(0, flights.length + incoming.length - maxFlights);

  for (const oldFlight of flights.splice(0, excess)) oldFlight.button.remove();
  for (const emoji of incoming) createFlight(emoji, startedAt);

  placeFlights(startedAt);
  updateField();
  announcement.textContent = `Запущено ${incoming.length}. На орбите ${flights.length}.`;
}

function hideMessage() {
  message.hidden = true;
  input.removeAttribute("aria-invalid");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const emojis = findEmojis(input.value);
  if (!emojis.length) {
    message.textContent = "Добавь хотя бы один эмодзи.";
    message.hidden = false;
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  launch(emojis);
  input.value = "";
  hideMessage();
  if (touchPointer.matches) input.blur();
});

input.addEventListener("input", hideMessage);

presets.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const emoji = button.textContent;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  if (input.value.length - (end - start) + emoji.length > input.maxLength) return;

  input.setRangeText(emoji, start, end, "end");
  hideMessage();
});

clear.addEventListener("click", () => {
  if (!flights.length) return;

  flights.length = 0;
  nextId = 0;
  flightLayer.replaceChildren();
  updateField();
  announcement.textContent = "Орбита очищена.";
});

new ResizeObserver(() => {
  stageWidth = stage.clientWidth;
  stageHeight = stage.clientHeight;
  placeFlights(performance.now());
}).observe(stage);

reducedMotion.addEventListener("change", updateMotion);

const install = document.querySelector("#install");
const installDialog = document.querySelector("#install-dialog");
let installPrompt;

if (navigator.standalone) install.hidden = true;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});

window.addEventListener("appinstalled", () => { install.hidden = true; });

install.addEventListener("click", async () => {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = undefined;
    await prompt.prompt();
  } else {
    installDialog.showModal();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.warn("Не удалось включить офлайн-режим.", error);
    });
  });
}
