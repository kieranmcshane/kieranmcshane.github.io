for (const demo of document.querySelectorAll("[data-demo]")) {
  const button = demo.querySelector("button");
  const mode = demo.dataset.mode
    ? document.getElementById(demo.dataset.mode)
    : demo.querySelector("select");
  const panels = demo.querySelectorAll("[data-mask]");
  const masks = new Set(Array.from(panels, (panel) => panel.dataset.mask));
  const answer = document.getElementById(button.getAttribute("aria-controls"));

  function show(revealed) {
    const selected = mode?.value ?? "recto";
    const adjustedAnswer = `${selected}-answer`;
    const answerMask = masks.has(adjustedAnswer) ? adjustedAnswer : "answer";
    const visibleMask = revealed ? answerMask : selected;
    for (const panel of panels) {
      panel.hidden = panel.dataset.mask !== visibleMask;
    }
    answer.hidden = !revealed;
    button.setAttribute("aria-expanded", String(revealed));
    button.textContent = revealed ? "Revoir le recto" : "Afficher le verso";
  }

  button.addEventListener("click", () => show(answer.hidden));
  mode?.addEventListener("change", () => show(false));
  show(false);
}
