(() => {
  const panel = document.getElementById("avis-corrections");
  const template = document.getElementById("avis-champ");
  const data = document.getElementById("avis-donnees");
  if (!panel || !template || !data) return;

  const { version, choices } = JSON.parse(data.textContent);
  const message = document.getElementById("avis-texte");
  const messageLabel = document.getElementById("avis-texte-champ");
  const copy = document.getElementById("avis-copier");
  const status = document.getElementById("avis-status");
  const storageError = document.getElementById("avis-stockage");
  const records = new Map();

  function savedReview(key) {
    try {
      const record = JSON.parse(localStorage.getItem(key));
      if (record && ["valid", "edit"].includes(record.choice) && typeof record.comment === "string") {
        return record;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) storageError.hidden = false;
    }
  }

  function showMessage() {
    const valid = [];
    const edits = [];
    for (const { id } of choices) {
      const record = records.get(id);
      if (record?.choice === "valid") valid.push(id);
      if (record?.choice === "edit") {
        const comment = record.comment.trim().replace(/\s+/g, " ");
        edits.push(comment ? `${id} – ${comment}` : id);
      }
    }
    const hasReviews = valid.length + edits.length > 0;
    messageLabel.hidden = !hasReviews;
    copy.disabled = !hasReviews;
    status.textContent = "";
    message.value = hasReviews ? [
      `Corrections orthopédie EDN 2027 · version ${version}`,
      valid.length ? `Validées\n${valid.join(", ")}` : "",
      edits.length ? `À corriger\n${edits.join("\n")}` : "",
    ].filter(Boolean).join("\n\n") : "";
  }

  for (const { id, label, stamp, notes } of choices) {
    const fields = document.querySelector(`#note-${notes[0]} > .fields`);
    if (!fields) continue;
    const control = template.content.firstElementChild.cloneNode(true);
    control.id = `avis-${id}`;
    control.querySelector("legend").textContent = label;
    const choice = control.querySelector("select");
    const commentLabel = control.querySelector(".avis-commentaire");
    const comment = commentLabel.querySelector("textarea");
    const key = `edn-ortho-correction:${id}:${stamp}`;
    const previous = savedReview(key);
    if (previous) records.set(id, previous);
    choice.value = previous?.choice ?? "";
    comment.value = previous?.comment ?? "";
    commentLabel.hidden = choice.value !== "edit";

    function save() {
      const editing = choice.value === "edit";
      commentLabel.hidden = !editing;
      if (!editing) comment.value = "";
      const record = { choice: choice.value, comment: comment.value };
      if (record.choice) records.set(id, record);
      else records.delete(id);
      try {
        if (record.choice) localStorage.setItem(key, JSON.stringify(record));
        else localStorage.removeItem(key);
      } catch {
        storageError.hidden = false;
      }
      showMessage();
    }

    choice.addEventListener("change", save);
    comment.addEventListener("input", save);
    fields.append(control);

    for (const nid of notes.slice(1)) {
      const other = document.querySelector(`#note-${nid} > .fields`);
      if (!other) continue;
      const link = document.createElement("a");
      link.href = `#${control.id}`;
      link.textContent = "Donner un avis sur le rectangle commun";
      other.append(link);
    }
  }

  function openLinkedReview() {
    const target = document.getElementById(location.hash.slice(1));
    if (!target?.matches(".avis-correction")) return;
    target.closest("details").open = true;
    target.scrollIntoView();
  }

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(message.value);
      status.textContent = "Récapitulatif copié.";
    } catch {
      message.focus();
      message.select();
      status.textContent = "Le texte est sélectionné. Copie-le pour l’envoyer dans Messages.";
    }
  });

  window.addEventListener("hashchange", openLinkedReview);
  panel.hidden = false;
  showMessage();
  openLinkedReview();
})();
