const token = location.hash.slice(1);
const form = document.querySelector("#setup-form");
const input = document.querySelector("#new-code");
const feedback = document.querySelector("#setup-feedback");
const submit = form.querySelector('button[type="submit"]');

if (location.hash) history.replaceState(null, "", location.pathname);
if (/^[A-Za-z0-9_-]{43}$/.test(token)) {
  input.value = [...crypto.getRandomValues(new Uint8Array(16))]
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
  form.hidden = false;
} else {
  feedback.textContent = "Öffne den vollständigen Einrichtungslink für die Lehrkraft.";
}

document.querySelector("#copy-code").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(input.value);
    feedback.textContent = "Code kopiert.";
  } catch {
    input.select();
    feedback.textContent = "Der Code ist markiert. Du kannst ihn jetzt kopieren.";
  }
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  submit.disabled = true;
  try {
    const response = await fetch("/api/teacher-setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, code: input.value })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    location.replace("/");
  } catch (error) {
    feedback.textContent = error.message || "Das Speichern ist gerade nicht möglich.";
    submit.disabled = false;
  }
});
