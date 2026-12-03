for (const demo of document.querySelectorAll("[data-demo]")) {
  const button = demo.querySelector("button");
  const mode = demo.querySelector("select");
  const panels = demo.querySelectorAll("[data-mask]");
  const answer = document.getElementById(button.getAttribute("aria-controls"));

  function show(revealed) {
    const visibleMask = revealed ? "answer" : (mode?.value ?? "recto");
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
