const SUPABASE_URL = "https://jogpdfscbvcwyxdgnkoh.supabase.co";
const SUPABASE_KEY = "sb_publishable_6aiYuhThnWUBaqa-B2RPJg_qa_vmEAb";
const TABLE_URL = `${SUPABASE_URL}/rest/v1/opportunities`;

const requestHeaders = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  "Content-Type": "application/json",
};

const form = document.querySelector("#opportunityForm");
const list = document.querySelector("#opportunitiesList");
const emptyState = document.querySelector("#emptyState");
const statusMessage = document.querySelector("#statusMessage");
const totalCount = document.querySelector("#totalCount");
const refreshButton = document.querySelector("#refreshButton");
const cityFilter = document.querySelector("#cityFilter");
const countryFilter = document.querySelector("#countryFilter");
const categoryFilter = document.querySelector("#categoryFilter");

let opportunities = [];
let isBusy = false;

const normalize = (value) => value.trim().toLowerCase();

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const formatDate = (value) =>
  new Intl.DateTimeFormat("es", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));

function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", isError);
}

function setBusy(value) {
  isBusy = value;
  form.querySelector("button").disabled = value;
  refreshButton.disabled = value;
}

async function getResponseError(response, fallbackMessage) {
  let detail = "";

  try {
    const data = await response.json();
    detail = data.message || data.details || data.hint || data.code || "";
  } catch {
    detail = await response.text().catch(() => "");
  }

  return detail ? `${fallbackMessage} ${detail}` : fallbackMessage;
}

function clearFilters() {
  cityFilter.value = "";
  countryFilter.value = "";
  categoryFilter.value = "";
}

function getFilteredOpportunities() {
  const city = normalize(cityFilter.value);
  const country = normalize(countryFilter.value);
  const category = normalize(categoryFilter.value);

  return opportunities.filter((opportunity) => {
    const matchesCity = !city || normalize(opportunity.city).includes(city);
    const matchesCountry = !country || normalize(opportunity.country).includes(country);
    const matchesCategory = !category || normalize(opportunity.category).includes(category);

    return matchesCity && matchesCountry && matchesCategory;
  });
}

function renderOpportunities() {
  const visibleOpportunities = getFilteredOpportunities();
  totalCount.textContent = `${opportunities.length} ${opportunities.length === 1 ? "oportunidad" : "oportunidades"}`;
  emptyState.hidden = visibleOpportunities.length > 0;

  list.innerHTML = visibleOpportunities
    .map(
      (opportunity) => `
        <article class="opportunity-card">
          <div class="card-top">
            <div>
              <h3>${escapeHtml(opportunity.name)}</h3>
              <p class="location">${escapeHtml(opportunity.city)}, ${escapeHtml(opportunity.country)}</p>
            </div>
            <div class="badges">
              <span class="badge">${escapeHtml(opportunity.category)}</span>
              <span class="badge potential">${escapeHtml(opportunity.potential)}</span>
            </div>
          </div>

          <div class="card-copy">
            <p><strong>Problema:</strong> ${escapeHtml(opportunity.problem)}</p>
            <p><strong>Solucion con IA:</strong> ${escapeHtml(opportunity.ai_solution)}</p>
          </div>

          <div class="card-footer">
            <span>Publicado el ${formatDate(opportunity.created_at)}</span>
            <button class="like-button" type="button" data-id="${opportunity.id}" data-likes="${opportunity.likes}">
              ${opportunity.likes} Like${opportunity.likes === 1 ? "" : "s"}
            </button>
          </div>
        </article>
      `
    )
    .join("");
}

async function loadOpportunities() {
  setBusy(true);
  setStatus("Cargando oportunidades...");

  try {
    const response = await fetch(`${TABLE_URL}?select=*&order=created_at.desc`, {
      headers: requestHeaders,
    });

    if (!response.ok) {
      throw new Error(await getResponseError(response, "No se pudieron cargar las oportunidades."));
    }

    opportunities = await response.json();
    renderOpportunities();
    setStatus("Lista actualizada.");
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setBusy(false);
  }
}

async function publishOpportunity(event) {
  event.preventDefault();

  if (isBusy) return;

  const formData = new FormData(form);
  const opportunity = {
    name: formData.get("name").trim(),
    city: formData.get("city").trim(),
    country: formData.get("country").trim(),
    problem: formData.get("problem").trim(),
    ai_solution: formData.get("ai_solution").trim(),
    category: formData.get("category").trim(),
    potential: formData.get("potential"),
  };

  setBusy(true);
  setStatus("Publicando oportunidad...");

  try {
    const response = await fetch(TABLE_URL, {
      method: "POST",
      headers: {
        ...requestHeaders,
        Prefer: "return=representation",
      },
      body: JSON.stringify(opportunity),
    });

    if (!response.ok) {
      throw new Error(await getResponseError(response, "No se pudo publicar la oportunidad."));
    }

    const [createdOpportunity] = await response.json();
    form.reset();
    clearFilters();
    setStatus(`Oportunidad publicada: ${createdOpportunity.name}.`);
    await loadOpportunities();
  } catch (error) {
    setStatus(error.message, true);
    setBusy(false);
  }
}

async function likeOpportunity(id, likes) {
  if (isBusy) return;

  setBusy(true);
  setStatus("Guardando like...");

  try {
    const response = await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: {
        ...requestHeaders,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ likes: likes + 1 }),
    });

    if (!response.ok) {
      throw new Error(await getResponseError(response, "No se pudo guardar el like."));
    }

    setStatus("Like guardado.");
    await loadOpportunities();
  } catch (error) {
    setStatus(error.message, true);
    setBusy(false);
  }
}

form.addEventListener("submit", publishOpportunity);
refreshButton.addEventListener("click", loadOpportunities);
[cityFilter, countryFilter, categoryFilter].forEach((filter) => {
  filter.addEventListener("input", renderOpportunities);
});

list.addEventListener("click", (event) => {
  const button = event.target.closest(".like-button");
  if (!button) return;

  likeOpportunity(button.dataset.id, Number(button.dataset.likes));
});

loadOpportunities();
