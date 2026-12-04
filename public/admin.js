const tokenInput = document.querySelector("#token");
const loadButton = document.querySelector("#load");
const output = document.querySelector("#appointments");
const message = document.querySelector("#message");

function headers() { return { "x-admin-token": tokenInput.value.trim() }; }
function label(status) { return { pending: "Интизор", confirmed: "Тасдиқшуда", declined: "Радшуда" }[status] || status; }
function render(items) {
  if (!items.length) { output.innerHTML = "<p class='empty'>Ҳоло дархосте нест.</p>"; return; }
  output.innerHTML = items.slice().reverse().map(item => `<article class="appointment-item"><div><span class="status status-${item.status}">${label(item.status)}</span><h2>${escapeHtml(item.patientName)}</h2><p><b>Телефон:</b> ${escapeHtml(item.phone)}<br><b>Вақт:</b> ${escapeHtml(item.preferredDate)} — ${escapeHtml(item.preferredTime)}<br><b>Сабаб:</b> ${escapeHtml(item.reason)}</p></div><div class="status-actions"><button data-id="${item.id}" data-status="confirmed">Тасдиқ</button><button data-id="${item.id}" data-status="declined">Рад</button><button data-id="${item.id}" data-status="pending">Интизор</button></div></article>`).join("");
}
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char])); }
async function loadAppointments() {
  message.textContent = "Бор мешавад...";
  const response = await fetch("/api/appointments", { headers: headers() });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Хато");
  render(data.appointments); message.textContent = `${data.appointments.length} дархост`;
}
loadButton.addEventListener("click", () => loadAppointments().catch(error => { message.textContent = error.message; }));
output.addEventListener("click", async event => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  const response = await fetch(`/api/appointments/${button.dataset.id}`, { method: "PATCH", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ status: button.dataset.status }) });
  if (!response.ok) { const data = await response.json(); message.textContent = data.error || "Хато"; return; }
  await loadAppointments();
});
