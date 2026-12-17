import { supabaseOrganizer as supabase } from '../config/supabase.js';  
window.supabase = supabase;

const $ = (selector) => document.querySelector(selector);
const DEMO_MODE =
  sessionStorage.getItem('lotorichi_demo_role') === 'organizer';
  const DEMO_RAFFLE_KEY = 'lotorichi_demo_raffles';
const toast = (message) => {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  window.setTimeout(() => element.classList.remove('show'), 2800);
};

// ==============================
// VENTANA DE ADMINISTRACIÓN DEL CHOCOLATEO
// ==============================

let selectedChocolateoRaffleId = null;

function openChocolateoModal(raffleId, raffleTitle) {
  selectedChocolateoRaffleId = raffleId;

  $('#chocolateo-raffle-title').textContent = raffleTitle;

  const modal = $('#chocolateo-modal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}

function closeChocolateoModal() {
  const modal = $('#chocolateo-modal');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

$('#close-chocolateo-modal').addEventListener('click', closeChocolateoModal);
$('#finish-chocolateo-config').addEventListener('click', closeChocolateoModal);

$('#chocolateo-modal').addEventListener('click', (event) => {
  if (event.target.id === 'chocolateo-modal') {
    closeChocolateoModal();
  }
});

// ==============================
// CÁLCULO DE TIEMPOS DEL CHOCOLATEO
// ==============================

function updateChocolateoDurationSummary() {
  const duration = Number($('#chocolateo-duration').value);

  const prizeList = $('#chocolateo-prize-list');

  const prizeCount = prizeList.querySelectorAll('[data-prize-item]').length;

  const summary = $('#chocolateo-duration-summary');

  if (prizeCount === 0) {
    summary.textContent =
      'Registra los premios para calcular el tiempo de cada extracción.';
    return;
  }

  const secondsPerPrize = duration / prizeCount;

  summary.textContent =
    `Premios registrados: ${prizeCount}. ` +
    `Duración total: ${duration} segundos. ` +
    `Tiempo asignado por extracción: ${secondsPerPrize.toFixed(1)} segundos.`;
}

// Actualizar cuando cambie la duración
$('#chocolateo-duration').addEventListener('change', () => {
  updateChocolateoDurationSummary();
});


// ========================================
// CARGAR Y MOSTRAR PREMIOS DEL CHOCOLATEO
// ========================================

let chocolateoPrizes = [];
let editingChocolateoPrizeId = null;

async function loadChocolateoPrizes() {
  if (!selectedChocolateoRaffleId) return;

  const list = $('#chocolateo-prize-list');

  list.innerHTML = '<p class="muted">Cargando premios...</p>';

  try {
    const { data, error } = await supabase
      .schema('lotorichi')
      .from('prizes')
      .select('id, raffle_id, prize_order, name, description')
      .eq('raffle_id', selectedChocolateoRaffleId)
      .order('prize_order', { ascending: true });

    if (error) throw error;

    chocolateoPrizes = data || [];

    renderChocolateoPrizes();

  } catch (error) {
    console.error('Error al cargar premios:', error);

    list.innerHTML =
      '<p class="muted">No se pudieron cargar los premios.</p>';

    toast('Error al consultar los premios: ' + error.message);
  }
}

function renderChocolateoPrizes() {
  const list = $('#chocolateo-prize-list');

  if (chocolateoPrizes.length === 0) {
    list.innerHTML =
      '<p class="muted">Todavía no hay premios registrados.</p>';

    updateChocolateoDurationSummary();
    return;
  }

  list.innerHTML = chocolateoPrizes.map((prize, index) => `
    <div class="content-card" data-prize-item="${prize.id}">
      <strong>
        ${index + 1}. ${escapeHtml(prize.name)}
      </strong>

      <p class="muted">
        ${escapeHtml(prize.description || 'Sin descripción')}
      </p>

      <div class="modal-actions">
        <button
          type="button"
          class="secondary-button"
          data-edit-chocolateo-prize="${prize.id}">
          Editar
        </button>

        <button
          type="button"
          class="secondary-button"
          data-delete-chocolateo-prize="${prize.id}">
          Eliminar
        </button>
      </div>
    </div>
  `).join('');

  updateChocolateoDurationSummary();

  list.querySelectorAll('[data-edit-chocolateo-prize]').forEach(button => {
    button.addEventListener('click', () => {
      const prize = chocolateoPrizes.find(
        item => item.id === button.dataset.editChocolateoPrize
      );

      if (!prize) return;

      editingChocolateoPrizeId = prize.id;

      $('#chocolateo-prize-name').value = prize.name;
      $('#chocolateo-prize-description').value =
        prize.description || '';

      $('#chocolateo-form-title').textContent = 'Editar premio';
      $('#save-chocolateo-prize').textContent = 'Guardar cambios';
      $('#cancel-edit-prize').classList.remove('hidden');
    });
  });

  list.querySelectorAll('[data-delete-chocolateo-prize]').forEach(button => {
    button.addEventListener('click', async () => {
      const prizeId = button.dataset.deleteChocolateoPrize;

      if (!confirm('¿Deseas eliminar este premio?')) return;

      toast('La eliminación se conectará en el siguiente paso.');
    });
  });
}

const statusLabels = {
  draft: 'Borrador',
  published: 'Publicada',
  sales_closed: 'Ventas cerradas',
  suspended: 'Suspendida',
  blocked: 'Bloqueada',
  drawn: 'Sorteada',
  cancelled: 'Cancelada'
};

function money(value) {
  return new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(Number(value || 0));
}
function date(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

// ==============================
// RIFAS DE DEMOSTRACIÓN
// ==============================

function getDemoRaffles() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_RAFFLE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveDemoRaffles(raffles) {
  localStorage.setItem(DEMO_RAFFLE_KEY, JSON.stringify(raffles));
}

// ========================================
// COMUNICACIÓN: FLYER Y DIFUSIÓN DE RIFAS
// ========================================

// ========================================
// FLYER GENERAL INDEPENDIENTE
// ========================================

let generalFlyerFile = null;

$('#general-flyer-file').addEventListener('change', () => {
  const file = $('#general-flyer-file').files[0];
  const preview = $('#general-flyer-preview');
  const message = $('#general-flyer-message');

  if (!file) return;

  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    toast('Formato de imagen no permitido.');
    return;
  }

  generalFlyerFile = file;

  preview.src = URL.createObjectURL(file);
  preview.classList.remove('hidden');

  message.textContent = 'Vista previa del flyer general. Guarda para conservarlo.';
});

async function loadGeneralFlyer(organizerId) {
  const preview = $('#general-flyer-preview');
  const message = $('#general-flyer-message');

  const { data: files, error } = await supabase.storage
    .from('raffle-flyers')
    .list(`${organizerId}/general`, {
      limit: 100
    });

  if (error) {
    console.error('Error al cargar flyer general:', error);
    return;
  }

  const flyerFiles = (files || [])
    .filter(file => file.name.startsWith('flyer-'))
    .sort((a, b) =>
      new Date(b.created_at) - new Date(a.created_at)
    );

  if (!flyerFiles.length) {
    message.textContent = 'Todavía no tienes un flyer general guardado.';
    return;
  }

  const flyerPath =
    `${organizerId}/general/${flyerFiles[0].name}`;

  const { data } = supabase.storage
    .from('raffle-flyers')
    .getPublicUrl(flyerPath);

  preview.src = data.publicUrl;
  preview.classList.remove('hidden');

  message.textContent = 'Flyer general guardado.';
}

$('#save-general-flyer').addEventListener('click', async () => {
  if (DEMO_MODE) {
    toast('El guardado del flyer general está disponible en modo real.');
    return;
  }

  if (!generalFlyerFile) {
    toast('Primero selecciona una imagen.');
    return;
  }

  const button = $('#save-general-flyer');
  button.disabled = true;

  try {
    const { data: { user }, error: userError } =
      await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error('No se pudo identificar al organizador.');
    }

    const { data: organizer, error: organizerError } = await supabase
      .schema('lotorichi')
      .from('organizers')
      .select('id')
      .eq('user_id', user.id)
      .single();

    if (organizerError || !organizer) {
      throw new Error('No se encontró el perfil del organizador.');
    }

    const extension = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp'
    }[generalFlyerFile.type];

    const flyerPath =
      `${organizer.id}/general/flyer-${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('raffle-flyers')
      .upload(flyerPath, generalFlyerFile, {
        contentType: generalFlyerFile.type,
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) throw uploadError;

    await loadGeneralFlyer(organizer.id);

    generalFlyerFile = null;
    $('#general-flyer-file').value = '';

    toast('Flyer general guardado correctamente.');

  } catch (error) {
    console.error('Error al guardar flyer general:', error);
    toast(error.message || 'No se pudo guardar el flyer general.');
  } finally {
    button.disabled = false;
  }
});

let communicationRaffles = [];

function getCommunicationRaffleUrl(raffle) {
  const url = new URL(
    'https://richardi-crypto.github.io/LotoRichi-Web/participante.html'
  );

  url.searchParams.set('rifa', raffle.id);

  return url.href;
}

function renderCommunicationRaffles(raffles = []) {
  const select = $('#communication-raffle-select');
  const preview = $('#individual-flyer-preview');
  const message = $('#individual-flyer-message');
  const selectedRaffleId = select.value !== ''
  ? communicationRaffles[Number(select.value)]?.id
  : null;

  communicationRaffles = (raffles || []).map(raffle => ({
    id: raffle.id,
    title: raffle.title || 'Rifa sin título',
    imageUrl: raffle.main_image_url || raffle.imageUrl || '',
    status: raffle.status
  }));

  select.innerHTML = '<option value="">Selecciona una rifa</option>';

  preview.src = '';
  preview.classList.add('hidden');

  $('#share-individual-whatsapp').disabled = true;
  $('#copy-individual-link').disabled = true;

  if (communicationRaffles.length === 0) {
    message.textContent = 'Todavía no tienes rifas registradas en esta cuenta.';
    return;
  }

  communicationRaffles.forEach((raffle, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = raffle.title;
    select.appendChild(option);
  });

  if (selectedRaffleId) {
  const selectedIndex = communicationRaffles.findIndex(
    raffle => raffle.id === selectedRaffleId
  );

  if (selectedIndex !== -1) {
    select.value = String(selectedIndex);
    select.dispatchEvent(new Event('change'));
  }
}

  message.textContent = 'Selecciona una rifa para consultar su imagen.';
}

$('#communication-raffle-select').addEventListener('change', () => {
  const select = $('#communication-raffle-select');
  const preview = $('#individual-flyer-preview');
  const message = $('#individual-flyer-message');

  const linkContainer = $('#individual-flyer-link-container');
  const linkElement = $('#individual-flyer-link');

  const index = select.value;
  const raffle = index === ''
    ? null
    : communicationRaffles[Number(index)];

      linkContainer.classList.add('hidden');
  linkElement.removeAttribute('href');

  if (raffle && raffle.status === 'published' && raffle.id && !DEMO_MODE) {
    const raffleUrl = getCommunicationRaffleUrl(raffle);

    linkElement.href = raffleUrl;
    linkElement.textContent = raffleUrl;
    linkContainer.classList.remove('hidden');
  }

  preview.src = '';
  preview.classList.add('hidden');

  $('#share-individual-whatsapp').disabled = true;
  $('#copy-individual-link').disabled = true;

  if (!raffle) {
    message.textContent = 'Selecciona una rifa para consultar su imagen.';
    return;
  }

  if (raffle.imageUrl) {
    preview.src = raffle.imageUrl;
    preview.classList.remove('hidden');
    message.textContent = 'Imagen registrada para esta rifa.';
  } else {
    message.textContent = 'Esta rifa todavía no tiene una imagen registrada.';
  }

  if (raffle.status !== 'published' || !raffle.id || DEMO_MODE) {
    if (raffle.status !== 'published') {
      message.textContent += ' Publica la rifa para habilitar su enlace compartible.';
    } else if (DEMO_MODE) {
      message.textContent += ' Los enlaces públicos se habilitan en el modo real.';
    }
    return;
  }

  $('#share-individual-whatsapp').disabled = false;
  $('#copy-individual-link').disabled = false;
});



// COMPARTIR RIFA POR WHATSAPP
$('#share-individual-whatsapp').addEventListener('click', async () => {
  const index = $('#communication-raffle-select').value;
  const raffle = communicationRaffles[Number(index)];

  if (!raffle || raffle.status !== 'published' || !raffle.id) {
    toast('Selecciona una rifa publicada.');
    return;
  }

  // Enlace directo a la rifa seleccionada
  const raffleUrl = getCommunicationRaffleUrl(raffle);

  // Mensaje que recibirá el participante
  const message =
    `¡Participa en ${raffle.title} en LOTORICHI! 🍀\n\n` +
    `Revisa la información y elige tus números aquí:\n${raffleUrl}`;

  // Abrir WhatsApp con el mensaje y el enlace preparados
  const whatsappWindow = window.open(
    `https://wa.me/?text=${encodeURIComponent(message)}`,
    '_blank'
  );

  if (!raffle.imageUrl) {
    toast('Esta rifa no tiene un flyer registrado.');
    return;
  }

  try {
    // Recuperar el flyer
    const response = await fetch(raffle.imageUrl);

    if (!response.ok) {
      throw new Error('No se pudo recuperar el flyer.');
    }

    const blob = await response.blob();

    const extension = blob.type.includes('png') ? 'png' :
      blob.type.includes('webp') ? 'webp' : 'jpg';

    // Descargar el flyer en el dispositivo
    const downloadUrl = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');

    downloadLink.href = downloadUrl;
    downloadLink.download = `flyer-${raffle.id}.${extension}`;

    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();

    setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000);

    toast(
      'Flyer descargado. Adjunta la imagen en WhatsApp y envía el mensaje.'
    );

  } catch (error) {
    console.error('Error al descargar el flyer:', error);

    toast(
      'WhatsApp tiene el mensaje preparado, pero no se pudo descargar el flyer.'
    );
  }
});


// COPIAR ENLACE DIRECTO
$('#copy-individual-link').addEventListener('click', async () => {
  const index = $('#communication-raffle-select').value;
  const raffle = communicationRaffles[Number(index)];

  if (!raffle || raffle.status !== 'published' || !raffle.id) {
    alert('Selecciona una rifa publicada.');
    return;
  }

  const raffleUrl = getCommunicationRaffleUrl(raffle);

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(raffleUrl);
    } else {
      const temporaryInput = document.createElement('textarea');
      temporaryInput.value = raffleUrl;
      temporaryInput.style.position = 'fixed';
      temporaryInput.style.opacity = '0';
      document.body.appendChild(temporaryInput);
      temporaryInput.select();

      const copied = document.execCommand('copy');
      temporaryInput.remove();

      if (!copied) throw new Error('No se pudo copiar el enlace.');
    }

    toast('Enlace copiado correctamente.');
  } catch (error) {
    console.error('Error al copiar el enlace:', error);
    window.prompt('Selecciona y copia el enlace:', raffleUrl);
  }
});

function renderDemoRaffles() {
  const raffles = getDemoRaffles();
    renderCommunicationRaffles(raffles);

  $('#raffle-count').textContent = raffles.length;

  $('#raffle-total-label').textContent =
    `${raffles.length} ${raffles.length === 1 ? 'rifa' : 'rifas'}`;

  const table = $('#raffle-table');

  if (!raffles.length) {
    table.innerHTML = `
      <tr>
        <td colspan="6" class="empty-cell">
          Todavía no hay rifas de prueba registradas.
        </td>
      </tr>`;
    return;
  }

  table.innerHTML = raffles.map((raffle, index) => `
    <tr>
      <td><strong>${escapeHtml(raffle.title)}</strong></td>

      <td>${Number(raffle.quantity).toLocaleString('es-PE')}</td>

      <td>${money(raffle.price)}</td>

      <td>${date(raffle.drawAt)}</td>
  
      <td>
          <span class="status-tag ${raffle.status === 'published' ? 'active' : 'draft'}">
          ${raffle.status === 'published' ? 'Publicada' : 'Borrador (prueba)'}
          </span>
      </td>
      
      <td>
        <button
          type="button"
          class="primary-button"
          data-chocolateo="${raffle.id}">
          Chocolateo
        </button>

        <button
          type="button"
          class="secondary-button"
          data-edit-raffle="${index}">
          Editar
        </button>

        <button
            type="button"
            class="secondary-button"
            data-publish-raffle="${index}">
            Publicar
        </button>

        <button
            type="button"
            class="secondary-button"
            data-delete-raffle="${index}">
            Eliminar
        </button>
      </td>
    </tr>
  `).join('');

  // BOTÓN EDITAR
  table.querySelectorAll('[data-edit-raffle]').forEach(button => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.editRaffle);
      openRaffleModal(index);
    });
  });

    // BOTÓN CHOCOLATEO
table.querySelectorAll('[data-chocolateo]').forEach(button => {
  button.addEventListener('click', () => {
    const raffleId = button.dataset.chocolateo;
    toast('Preparando chocolateo para esta rifa...');
    console.log('RIFA SELECCIONADA PARA CHOCOLATEO:', raffleId);
  });
});
  
  // BOTÓN PUBLICAR
  table.querySelectorAll('[data-publish-raffle]').forEach(button => {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.publishRaffle);
      const updated = getDemoRaffles();

      if (updated[index].status === 'published') {
        toast('Esta rifa ya está publicada.');
        return;
      }

      if (!confirm('¿Deseas publicar esta rifa?')) {
        return;
      }

      updated[index].status = 'published';

      saveDemoRaffles(updated);
      renderDemoRaffles();

      toast('¡Rifa publicada correctamente!');
    });
  });
}

async function loadDashboard() {
  let reservations = [];

  // MODO DEMOSTRACIÓN: no consulta ni modifica Supabase.
  if (DEMO_MODE) {
  const identity = sessionStorage.getItem('lotorichi_demo_identity');
  const displayName = identity || 'Organizador';

  $('#side-name').textContent = displayName;
  $('#welcome-name').textContent = `Hola, ${displayName}`;
  $('#top-avatar').textContent =
    displayName.trim().charAt(0).toUpperCase() || 'O';

  $('#setup-notice').classList.remove('hidden');
  $('#setup-notice').textContent =
    'Modo demostración: las rifas se guardan únicamente en este navegador.';

  $('#authorized-count').textContent = '—';
  $('#used-count').textContent = '—';
  $('#available-count').textContent = '—';

  $('#new-raffle-button').disabled = false;
  $('#new-raffle-button').title = 'Crear rifa de prueba';
    // LEER Y MOSTRAR RESERVAS DE LOS PARTICIPANTES
reservations = JSON.parse(
  localStorage.getItem('lotorichi_demo_reservations') || '[]'
);

const reservationsTable = $('#organizer-reservations-table');

if (reservations.length === 0) {
  reservationsTable.innerHTML = `
    <tr>
      <td colspan="7" class="empty-cell">
        Todavía no hay reservas registradas.
      </td>
    </tr>
  `;
} else {

  // AGRUPAR NÚMEROS DE UNA MISMA SOLICITUD
const reservationGroups = new Map();

reservations.forEach((reservation, index) => {
  const key = [
    reservation.participant?.phone || '',
    reservation.raffle,
    reservation.createdAt || reservation.date,
    reservation.expiresAt || ''
  ].join('|');

  if (!reservationGroups.has(key)) {
    reservationGroups.set(key, {
      indexes: [],
      numbers: []
    });
  }

  reservationGroups.get(key).indexes.push(index);
  reservationGroups.get(key).numbers.push(reservation.number);
});
  
reservationsTable.innerHTML = reservations.map((reservation, index) => `
  <tr>
    <td>
      ${reservation.participant
        ? `${reservation.participant.firstName} ${reservation.participant.lastName}`
        : 'Sin datos'}
    </td>
    <td>${reservation.participant?.phone || 'Sin teléfono'}</td>
    <td>${reservation.raffle}</td>
    <td>${reservation.number}</td>
    <td>S/ ${Number(reservation.price).toFixed(2)}</td>
    <td>${reservation.date}</td>
    <td>
    ${reservation.paymentMethod || 'No registrado'}
    <br>
    <strong>Estado del pago:</strong>
    ${
    reservation.paymentStatus ||
    (reservation.paymentProof || reservation.operationNumber
      ? 'En revisión'
      : 'Sin pagar')
    }
  </td>
<td>${reservation.operationNumber || 'No registrado'}</td>
   <td>
  ${
    reservation.paymentProof
      ? `<a href="#" onclick="
          event.preventDefault();
          (async () => {
            const { data, error } = await supabase.storage
              .from('comprobantes-pago')
              .createSignedUrl('${reservation.paymentProof}', 60);

            if (error) {
              console.error('Error al abrir comprobante:', error);
              alert('No se pudo abrir el comprobante.');
              return;
            }

            window.open(data.signedUrl, '_blank');
          })();
        ">Ver comprobante</a>`
      : 'Sin comprobante'
  }
</td>
    <td>${reservation.status}</td>
    <td>
      

${
  reservation.status === 'Pendiente' &&
  ['En revisión', 'Pendiente de verificación'].includes(
    reservation.paymentStatus
  )
    ? `
      <button type="button" data-confirm-reservation="${index}">Confirmar pago</button>
      <button type="button" data-reject-payment="${index}">Rechazar pago</button>
    `
    : reservation.status
}
</td>
</tr>

`).join('');



// GENERAR COLA DE RECORDATORIOS WHATSAPP
const reminderQueue = document.querySelector('#reminder-queue');

if (reminderQueue) {
  const pendingReminders = [];

  reservationGroups.forEach(group => {
    const index = group.indexes[0];
    const reservation = reservations[index];

    if (!reservation || reservation.status !== 'Pendiente') return;

    // No mostrar solicitudes cuyo recordatorio ya fue gestionado
    if (group.indexes.some(i => reservations[i]?.reminderSent)) return;

    const rawExpiration = reservation.expiresAt;

    const expiresAt = Number.isFinite(Number(rawExpiration)) &&
      rawExpiration !== '' && rawExpiration !== null
      ? Number(rawExpiration)
      : Date.parse(rawExpiration);

    if (!Number.isFinite(expiresAt)) return;

    const minutesLeft = (expiresAt - Date.now()) / 60000;

    // Mostrar solamente cuando quedan entre 1 y 10 minutos
    if (minutesLeft <= 0 || minutesLeft > 10) return;

    pendingReminders.push({
      index,
      reservation,
      numbers: group.numbers,
      minutesLeft: Math.ceil(minutesLeft)
    });
  });

  const escapeReminderText = value =>
    String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[char]);

  // Conservar el estado desplegado durante las actualizaciones
  if (typeof window.lotorichiReminderQueueOpen !== 'boolean') {
    window.lotorichiReminderQueueOpen = false;
  }

  if (pendingReminders.length === 0) {
    window.lotorichiReminderQueueOpen = false;
  }

  const isOpen = window.lotorichiReminderQueueOpen;
  const hasReminders = pendingReminders.length > 0;

  reminderQueue.innerHTML = `
    <button
      type="button"
      class="reminder-toggle ${hasReminders ? 'active' : 'inactive'}"
      data-reminder-toggle
      aria-expanded="${isOpen}"
      ${!hasReminders ? 'disabled' : ''}>
      <span>
        Recordatorios pendientes
      </span>
      <span class="reminder-toggle-count">
        ${pendingReminders.length}
      </span>
      <span class="reminder-toggle-arrow">
        ${isOpen ? '▲' : '▼'}
      </span>
    </button>

    <div
      class="reminder-queue-content"
      data-reminder-content
      ${isOpen ? '' : 'hidden'}>

      ${
        !hasReminders
          ? `
            <p class="muted">
              No hay recordatorios pendientes por enviar.
            </p>
          `
          : `
            <div class="reminder-queue-list">
              ${pendingReminders.map(item => `
                <div class="reminder-queue-item">
                  <div>
                    <strong>
                      ${escapeReminderText(
                        item.reservation.participant?.firstName || 'Participante'
                      )}
                    </strong>

                    <p>
                      Rifa: ${escapeReminderText(item.reservation.raffle)}
                    </p>

                    <p>
                      Números: ${escapeReminderText(item.numbers.join(', '))}
                    </p>

                    <small>
                      Quedan ${item.minutesLeft} minuto(s)
                    </small>
                  </div>

                  <button
                    type="button"
                    data-reminder-reservation="${item.index}">
                    Abrir WhatsApp Web
                  </button>
                </div>
              `).join('')}
            </div>
          `
      }
    </div>
  `;

  // ABRIR Y CERRAR LA LISTA DE RECORDATORIOS
  const toggleButton = reminderQueue.querySelector('[data-reminder-toggle]');
  const reminderContent = reminderQueue.querySelector('[data-reminder-content]');

  if (toggleButton && reminderContent && hasReminders) {
    toggleButton.addEventListener('click', () => {
      window.lotorichiReminderQueueOpen =
        !window.lotorichiReminderQueueOpen;

      reminderContent.hidden = !window.lotorichiReminderQueueOpen;

      toggleButton.setAttribute(
        'aria-expanded',
        String(window.lotorichiReminderQueueOpen)
      );

      toggleButton.querySelector('.reminder-toggle-arrow').textContent =
        window.lotorichiReminderQueueOpen ? '▲' : '▼';
    });
  }
}

  // IDENTIFICAR TODOS LOS NÚMEROS DE UNA MISMA SOLICITUD
const getOrganizerReservationGroupKey = reservation => [
  reservation.participant?.phone || '',
  reservation.raffle,
  reservation.createdAt || reservation.date,
  reservation.expiresAt || ''
].join('|');

// CONFIRMAR PAGOS
reservationsTable.querySelectorAll('[data-confirm-reservation]').forEach(button => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.confirmReservation);
    const updatedReservations = JSON.parse(
      localStorage.getItem('lotorichi_demo_reservations') || '[]'
    );

    const selected = updatedReservations[index];

    if (!selected) return;

    const groupKey = getOrganizerReservationGroupKey(selected);

    const group = updatedReservations.filter(item =>
      getOrganizerReservationGroupKey(item) === groupKey
    );

    const validPayment = group.every(item =>
      ['En revisión', 'Pendiente de verificación'].includes(item.paymentStatus)
    );

    if (!validPayment) {
      alert('Esta solicitud todavía no tiene un pago pendiente de verificación.');
      return;
    }

    updatedReservations.forEach(item => {
      if (getOrganizerReservationGroupKey(item) === groupKey) {
        item.status = 'Confirmado';
        item.paymentStatus = 'Verificado';
      }
    });

    localStorage.setItem(
      'lotorichi_demo_reservations',
      JSON.stringify(updatedReservations)
    );

    alert('¡Pago verificado y reserva confirmada correctamente!');
    loadDashboard();
  });
});

// RECHAZAR PAGOS Y PERMITIR UN NUEVO ENVÍO
reservationsTable.querySelectorAll('[data-reject-payment]').forEach(button => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.rejectPayment);
    const updatedReservations = JSON.parse(
      localStorage.getItem('lotorichi_demo_reservations') || '[]'
    );

    const selected = updatedReservations[index];

    if (!selected) return;

    const groupKey = getOrganizerReservationGroupKey(selected);

    const group = updatedReservations.filter(item =>
      getOrganizerReservationGroupKey(item) === groupKey
    );

    const validPayment = group.some(item =>
      ['En revisión', 'Pendiente de verificación'].includes(item.paymentStatus)
    );

    if (!validPayment) {
      alert('Esta solicitud no tiene un pago pendiente de revisión.');
      return;
    }

    const confirmed = confirm(
      '¿Deseas rechazar este comprobante? La reserva seguirá pendiente y el participante podrá enviar un nuevo comprobante mientras no venza el plazo.'
    );

    if (!confirmed) return;

    updatedReservations.forEach(item => {
      if (getOrganizerReservationGroupKey(item) === groupKey) {
        item.status = 'Pendiente';
        item.paymentStatus = 'Rechazado';
        item.paymentMethod = '';
        item.operationNumber = '';
        item.paymentProof = '';
        item.proofSubmittedAt = null;
      }
    });

    localStorage.setItem(
      'lotorichi_demo_reservations',
      JSON.stringify(updatedReservations)
    );

    alert('Pago rechazado. La reserva continúa pendiente y puede volver a enviarse el comprobante.');
    loadDashboard();
  });
});

// RECHAZAR RESERVAS
reservationsTable.querySelectorAll('[data-reject-reservation]').forEach(button => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.rejectReservation);
    const updatedReservations = JSON.parse(
      localStorage.getItem('lotorichi_demo_reservations') || '[]'
    );

    updatedReservations[index].status = 'Rechazado';

    localStorage.setItem(
      'lotorichi_demo_reservations',
      JSON.stringify(updatedReservations)
    );

    loadDashboard();
  });
});

}

}

// ACTUALIZAR AUTOMÁTICAMENTE EL PANEL CADA 15 SEGUNDOS
if (!window.lotorichiDashboardTimer) {
  window.lotorichiDashboardTimer = setInterval(() => {
    loadDashboard();
  }, 15000);
}

// RECORDATORIO DE RESERVA POR WHATSAPP
document.addEventListener('click', event => {
  const button = event.target.closest('[data-reminder-reservation]');
  if (!button) return;

  const index = Number(button.dataset.reminderReservation);

  const reservations = JSON.parse(
    localStorage.getItem('lotorichi_demo_reservations') || '[]'
  );

  const reservation = reservations[index];

  if (!reservation || reservation.status !== 'Pendiente') return;

  const key = [
    reservation.participant?.phone || '',
    reservation.raffle,
    reservation.createdAt || reservation.date,
    reservation.expiresAt || ''
  ].join('|');

  const group = reservations.filter(item => {
    const itemKey = [
      item.participant?.phone || '',
      item.raffle,
      item.createdAt || item.date,
      item.expiresAt || ''
    ].join('|');

    return itemKey === key;
  });

  let phone = String(
    reservation.participant?.phone || ''
  ).replace(/\D/g, '');

  if (phone.length === 9) {
    phone = '51' + phone;
  }

  if (!phone) {
    alert('El participante no tiene un teléfono registrado.');
    return;
  }

  const numbers = group.map(item => item.number).join(', ');

  const message =
    `¡Hola, ${reservation.participant?.firstName || 'participante'}! 👋\n\n` +
    `Te recordamos que tu reserva en LOTORICHI está próxima a vencer.\n\n` +
    `🎟️ Rifa: ${reservation.raffle}\n` +
    `🔢 Números reservados: ${numbers}\n\n` +
    `⏳ Te quedan 10 minutos para completar tu pago y enviar tu comprobante.\n\n` +
    `Si ya realizaste el pago, puedes ignorar este recordatorio.\n\n` +
    `¡Gracias por participar en LOTORICHI! 🍀`;

  const whatsappURL =
    `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  // Abrir WhatsApp Web directamente desde el clic del organizador
  const whatsappWindow = window.open(whatsappURL, '_blank');

  if (!whatsappWindow) {
    alert('El navegador bloqueó la ventana de WhatsApp. Permite las ventanas emergentes e inténtalo nuevamente.');
    return;
  }

  // Confirmar con el organizador antes de marcar el recordatorio
  const sent = confirm(
    '¿Ya enviaste el mensaje por WhatsApp Web?'
  );

  if (sent) {
    group.forEach(item => {
      item.reminderSent = true;
    });

    localStorage.setItem(
      'lotorichi_demo_reservations',
      JSON.stringify(reservations)
    );

    loadDashboard();
  }
});

// MOSTRAR PARTICIPANTES Y SUS RESERVAS
const participantsTable = $('#organizer-participants-table');

if (reservations.length === 0) {
  participantsTable.innerHTML = `
    <tr>
      <td colspan="5" class="empty-cell">
        Todavía no hay participantes registrados.
      </td>
    </tr>
  `;
} else {
  participantsTable.innerHTML = reservations.map(reservation => `
    <tr>
      <td>Participante Demo</td>
      <td>${reservation.raffle}</td>
      <td>${reservation.number}</td>
      <td>S/ ${Number(reservation.price).toFixed(2)}</td>
      <td>${reservation.status}</td>
    </tr>
  `).join('');
}

// ACTUALIZAR RESERVAS CUANDO CAMBIEN EN OTRA PESTAÑA
if (!window.lotorichiReservationsListener) {
  window.addEventListener('storage', (event) => {
    if (event.key === 'lotorichi_demo_reservations') {
      loadDashboard();
    }
  });

  window.lotorichiReservationsListener = true;
}

if (DEMO_MODE) {
  renderDemoRaffles();
  return;
}
 
const { data: { user }, error: userError } = await supabase.auth.getUser();

console.log('ID DE SESIÓN:', user?.id);
console.log('CORREO DE SESIÓN:', user?.email);

if (userError || !user) {
  console.error('No hay una sesión autenticada:', userError);
  window.location.replace('./index.html');
  return;
}

const { data: profile, error: profileError } = await supabase
  .from('profiles')
  .select('role, full_name')
  .eq('id', user.id)
  .maybeSingle();

  if (
  !profile ||
  (profile.role !== 'organizer' && profile.role !== 'platform_admin')
) {
  await supabase.auth.signOut();
  window.location.replace('./index.html');
  return;
}

  const displayName = profile.full_name || user.email || 'Organizador';
  $('#side-name').textContent = displayName;
  $('#welcome-name').textContent = `Hola, ${displayName}`;
  $('#top-avatar').textContent = displayName.trim().charAt(0).toUpperCase() || 'O';

  const { data: organizer, error: organizerError } = await supabase
  .schema('lotorichi')
  .from('organizers')
  .select('id, display_name, account_status')
  .eq('user_id', user.id)
  .maybeSingle();

  if (organizerError) throw organizerError;

  if (!organizer) {
    $('#setup-notice').classList.remove('hidden');
    $('#setup-notice').textContent = 'Tu usuario ya tiene el perfil de organizador, pero todavía no se ha creado su ficha organizadora. El administrador deberá completar tu alta y asignarte las rifas autorizadas antes de que puedas crear rifas.';
    $('#raffle-table').innerHTML = '<tr><td colspan="5" class="empty-cell">Aún no hay una ficha organizadora asociada a esta cuenta.</td></tr>';
    $('#raffle-total-label').textContent = '0 rifas';
    ['authorized-count','used-count','available-count','raffle-count'].forEach(id => $(`#${id}`).textContent = '0');
        return;
  }

  if (organizer.account_status !== 'active') {
    $('#setup-notice').classList.remove('hidden');
    $('#setup-notice').textContent = 'Tu cuenta organizadora no está activa. Comunícate con el administrador de LOTORICHI.';
  }

  $('#welcome-name').textContent = `Hola, ${organizer.display_name || displayName}`;

  // VENCER RESERVAS CUYO PLAZO TERMINÓ
// La función conserva las reservas con pagos pendientes de revisión.
const { data: expiredCount, error: expirationError } = await supabase
  .schema('lotorichi')
  .rpc('expire_reservations');

if (expirationError) {
  console.error('Error al actualizar reservas vencidas:', expirationError);
} else {
  console.log('Reservas vencidas y actualizadas:', expiredCount);
}

  const [{ data: authorizations, error: authError }, { data: raffles, error: raffleError }] = await Promise.all([
  supabase
    .schema('lotorichi')
    .from('organizer_authorizations')
    .select('authorized_raffles, used_raffles')
    .eq('organizer_id', organizer.id),

  supabase
    .schema('lotorichi')
    .from('raffles')
    .select('id, title, organizer_id, number_quantity, ticket_price, draw_at, status, main_image_url')
    .eq('organizer_id', organizer.id)
    .order('created_at', { ascending: false })
]);

// ==========================================
// PAQUETES Y SOLICITUD DE COMPRA
// ==========================================

const { data: packagesData, error: packagesError } = await supabase
  .schema('lotorichi')
  .from('packages')
  .select('id, name, description, price, raffle_authorizations')
  .eq('is_active', true)
  .order('price', { ascending: true });

const packages = packagesData || [];

if (packagesError) {
  console.error('Error cargando paquetes:', packagesError);
}

const packagesContainer = $('#available-packages');

if (packagesContainer) {
  if (!packages || packages.length === 0) {
    packagesContainer.innerHTML =
      '<p class="muted">No hay paquetes disponibles actualmente.</p>';
  } else {
    packagesContainer.innerHTML = packages.map((pkg, index) => `
      <article class="package-card">
        <h3>${escapeHtml(pkg.name)}</h3>
        <p>${escapeHtml(pkg.description || '')}</p>
        <strong>${money(pkg.price)}</strong>
        <p>${Number(pkg.raffle_authorizations)} autorización(es) para rifas</p>
        <button
          type="button"
          class="primary-button"
          data-buy-package="${index}">
          Comprar paquete
        </button>
      </article>
    `).join('');

    packagesContainer.querySelectorAll('[data-buy-package]').forEach(button => {
      button.addEventListener('click', () => {
        const pkg = packages[Number(button.dataset.buyPackage)];
        openPackagePurchaseDialog(pkg, organizer, user);
      });
    });
  }
}

  if (authError) throw authError;
  if (raffleError) throw raffleError;

  console.log('ORGANIZADOR:', organizer.id);
  console.log('RIFAS ENCONTRADAS:', raffles);
  console.log('TOTAL DE RIFAS:', raffles?.length);
  console.table(raffles);
  renderCommunicationRaffles(raffles || []);
  await loadGeneralFlyer(organizer.id);

  const authorized = (authorizations || []).reduce((sum, row) => sum + Number(row.authorized_raffles || 0), 0);
  const used = (authorizations || []).reduce((sum, row) => sum + Number(row.used_raffles || 0), 0);
  const available = Math.max(0, authorized - used);

  $('#authorized-count').textContent = authorized;
  $('#used-count').textContent = used;
  $('#available-count').textContent = available;
  const canCreate = organizer.account_status === 'active' && available > 0;
  $('#new-raffle-button').disabled = !canCreate;
  $('#new-raffle-button').title = canCreate ? 'Crear una nueva rifa' : (available <= 0 ? 'No tienes rifas autorizadas disponibles' : 'Tu cuenta no está activa');
  $('#raffle-count').textContent = (raffles || []).length;
  $('#raffle-total-label').textContent = `${(raffles || []).length} ${(raffles || []).length === 1 ? 'rifa' : 'rifas'}`;

  const body = $('#raffle-table');

  if (!raffles || raffles.length === 0) {
  body.innerHTML = '<tr><td colspan="6" class="empty-cell">Todavía no tienes rifas registradas. Utiliza «Nueva rifa» para crear la primera.</td></tr>';
  } else {

  
body.innerHTML = raffles.map(raffle => {
  const status = statusLabels[raffle.status] || raffle.status;

  return `<tr>
    <td><strong>${escapeHtml(raffle.title)}</strong></td>
    <td>${Number(raffle.number_quantity).toLocaleString('es-PE')}</td>
    <td>${money(raffle.ticket_price)}</td>
    <td>${date(raffle.draw_at)}</td>
    <td><span class="status-tag ${raffle.status}">${status}</span></td>
       <td>
  <button
    type="button"
    class="primary-button"
    data-chocolateo-real="${raffle.id}">
    Chocolateo
  </button>

  <button
    type="button"
    class="secondary-button"
    data-edit-real="${raffle.id}">
    Editar
  </button>

                ${raffle.status === 'draft' ? `
            <button
              type="button"
              class="primary-button"
              data-publish-real="${raffle.id}">
              Publicar
            </button>
          ` : ''}

          ${raffle.status === 'published' ? `
            <button
              type="button"
              class="secondary-button"
              data-pause-real="${raffle.id}">
              Apagar
            </button>
          ` : ''}

          ${raffle.status === 'suspended' ? `
            <button
              type="button"
              class="primary-button"
              data-reactivate-real="${raffle.id}">
              Encender
            </button>
          ` : ''}
    </td>
  </tr>`;
}).join('');

// EDITAR RIFA REAL DESDE SUPABASE
body.querySelectorAll('[data-edit-real]').forEach(button => {
  button.addEventListener('click', async () => {
    const raffleId = button.dataset.editReal;

    await openRealRaffleModal(raffleId);
  });
});

// BOTÓN CHOCOLATEO REAL
body.querySelectorAll('[data-chocolateo-real]').forEach(button => {
  button.addEventListener('click', async () => {
    const raffleId = button.dataset.chocolateoReal;

    const raffleTitle =
      button.closest('tr').querySelector('td strong').textContent;

    openChocolateoModal(raffleId, raffleTitle);

    editingChocolateoPrizeId = null;
    $('#chocolateo-prize-form').reset();
    $('#chocolateo-form-title').textContent = 'Agregar premio';
    $('#save-chocolateo-prize').textContent = 'Agregar premio';
    $('#cancel-edit-prize').classList.add('hidden');

    await loadChocolateoPrizes();
    updateChocolateoDurationSummary();
  });
});

// PUBLICAR RIFA REAL EN SUPABASE
body.querySelectorAll('[data-publish-real]').forEach(button => {
    button.addEventListener('click', async () => {
    const raffleId = button.dataset.publishReal;

    if (!confirm('¿Deseas publicar esta rifa? Será visible para los participantes.')) {
      return;
    }

    button.disabled = true;
    button.textContent = 'Publicando...';

    try {
      const { data, error } = await supabase
        .schema('lotorichi')
        .from('raffles')
        .update({ status: 'published' })
        .eq('id', raffleId)
        .eq('organizer_id', organizer.id)
        .eq('status', 'draft')
        .select('id, status')
        .single();

      if (error) throw error;

      if (!data) {
        throw new Error('No se pudo confirmar la publicación de la rifa.');
      }

      toast('¡Rifa publicada correctamente!');
      await loadDashboard();

    } catch (error) {
      console.error('Error al publicar la rifa:', error);
      toast('No se pudo publicar: ' + error.message);
      button.disabled = false;
      button.textContent = 'Publicar';
    }
  });
});
}

// ==========================================
// PAUSAR RIFA
// ==========================================

body.querySelectorAll('[data-pause-real]').forEach(button => {
  button.addEventListener('click', async () => {
    const raffleId = button.dataset.pauseReal;

    if (!confirm('¿Deseas apagar esta rifa? No recibirá nuevas reservas.')) {
      return;
    }

    try {
      button.disabled = true;

      const { data, error } = await supabase
        .schema('lotorichi')
        .from('raffles')
        .update({ status: 'suspended' })
        .eq('id', raffleId)
        .eq('organizer_id', organizer.id)
        .eq('status', 'published')
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('No se pudo pausar la rifa.');

      toast('Rifa pausada correctamente.');
      await loadDashboard();

    } catch (error) {
      console.error('Error al pausar la rifa:', error);
      toast('No se pudo pausar: ' + error.message);
      button.disabled = false;
    }
  });
});

// ==========================================
// REACTIVAR RIFA
// ==========================================

body.querySelectorAll('[data-reactivate-real]').forEach(button => {
  button.addEventListener('click', async () => {
    const raffleId = button.dataset.reactivateReal;

    if (!confirm('¿Deseas volver a publicar esta rifa?')) {
      return;
    }

    try {
      button.disabled = true;

      const { data, error } = await supabase
        .schema('lotorichi')
        .from('raffles')
        .update({ status: 'published' })
        .eq('id', raffleId)
        .eq('organizer_id', organizer.id)
        .eq('status', 'suspended')
        .select('id')
        .single();

      if (error) throw error;
      if (!data) throw new Error('No se pudo reactivar la rifa.');

      toast('Rifa publicada nuevamente.');
      await loadDashboard();

    } catch (error) {
      console.error('Error al reactivar la rifa:', error);
      toast('No se pudo reactivar: ' + error.message);
      button.disabled = false;
    }
  });
});

// LEER RESERVAS REALES DEL ORGANIZADOR
const reservationsTable = $('#organizer-reservations-table');

const { data: reservationRows, error: reservationError } = await supabase
  .schema('lotorichi')
  .from('reservations')
  .select(`
    id,
    raffle_id,
    participant_id,
    status,
    expires_at,
    total_amount,
    created_at,
    raffles!inner (
      title,
      organizer_id
    ),
    participants!reservations_participant_id_fkey (
      first_name,
      last_name,
      phone,
      email
    ),
    reservation_numbers!reservation_numbers_reservation_id_fkey (
      raffle_numbers!reservation_numbers_raffle_number_id_fkey (
        number_value
      )
    ),
    payments!payments_reservation_id_fkey (
      id,
      status,
      amount,
      operation_reference,
      receipt_url,
      created_at,
      raffle_payment_methods!payments_payment_method_id_fkey (
        method,
        display_name
      )
    )
  `)
  .eq('raffles.organizer_id', organizer.id)
  .order('created_at', { ascending: false });

console.log('DATOS COMPLETOS DE RESERVAS:', JSON.stringify(reservationRows, null, 2));

if (reservationError) {
  console.error('ERROR AL LEER RESERVAS:', reservationError);

  reservationsTable.innerHTML = `
    <tr>
      <td colspan="14">
        Error al consultar reservas: ${escapeHtml(reservationError.message)}
      </td>
    </tr>
  `;
} else if (!reservationRows || reservationRows.length === 0) {
  reservationsTable.innerHTML = `
    <tr>
      <td colspan="14" class="empty-cell">
        Todavía no hay reservas para tus rifas.
      </td>
    </tr>
  `;
} else {

  const { data: sentReminderRows, error: sentReminderError } = await supabase
  .schema('lotorichi')
  .from('message_logs')
  .select('reservation_id')
  .eq('organizer_id', organizer.id)
  .eq('event_type', 'payment_reminder')
  .eq('status', 'sent');

if (sentReminderError) throw sentReminderError;

const sentReminderIds = new Set(
  (sentReminderRows || []).map(item => item.reservation_id)
);

const { data: sentReservationRows, error: sentReservationError } = await supabase
  .schema('lotorichi')
  .from('message_logs')
  .select('reservation_id')
  .eq('organizer_id', organizer.id)
  .eq('event_type', 'reservation_created')
  .eq('status', 'sent');

if (sentReservationError) throw sentReservationError;

const sentReservationConfirmationIds = new Set(
  (sentReservationRows || []).map(item => item.reservation_id)
);
  reservationsTable.innerHTML = reservationRows.map(reservation => {
    const participantData = reservation.participants;
const participant = Array.isArray(participantData)
  ? participantData[0] || {}
  : participantData || {};

const numbers = (reservation.reservation_numbers || [])
  .map(item => {
    const raffleNumberData = item.raffle_numbers;
    const raffleNumber = Array.isArray(raffleNumberData)
      ? raffleNumberData[0]
      : raffleNumberData;

    return raffleNumber?.number_value;
  })
  .filter(value => value !== undefined && value !== null)
  .join(', ');

    const payment = reservation.payments?.[0] || {};
    const expiresAtMs = reservation.expires_at
      ? new Date(reservation.expires_at).getTime()
      : NaN;

    const remainingMs = expiresAtMs - Date.now();
    const reminderAlreadySent = sentReminderIds.has(reservation.id);

    const reservationConfirmationAlreadySent =
    sentReservationConfirmationIds.has(reservation.id);

    const showExpiryReminder =
      reservation.status === 'pending' &&
      !payment.receipt_url &&
      !['submitted', 'confirmed'].includes(payment.status) &&
      Boolean(participant.phone) &&
      Number.isFinite(expiresAtMs) &&
      remainingMs > 0 &&
      remainingMs <= 10 * 60 * 1000;

    const paymentMethod = payment.raffle_payment_methods || {};
    const raffleData = reservation.raffles;
    const raffle = Array.isArray(raffleData)
      ? raffleData[0] || {}
      : raffleData || {};

    return `
      <tr
        data-raffle-id="${escapeHtml(reservation.raffle_id)}"
        data-participant-id="${escapeHtml(reservation.participant_id || '')}"
        data-participant-name="${escapeHtml(`${participant.first_name || ''} ${participant.last_name || ''}`.trim())}"
        data-operation="${escapeHtml(payment.operation_reference || '')}"
      >
        <td>${escapeHtml(`${participant.first_name || ''} ${participant.last_name || ''}`.trim() || 'Sin datos')}</td>
        <td>${escapeHtml(participant.phone || '—')}</td>
        <td>${escapeHtml(raffle.title || '—')}</td>
        <td>${escapeHtml(numbers || '—')}</td>
        <td>S/ ${Number(reservation.total_amount || 0).toFixed(2)}</td>
        <td>${escapeHtml(date(reservation.created_at))}</td>
        <td>${escapeHtml(paymentMethod.display_name || paymentMethod.method || '—')}</td>
        <td>${escapeHtml(payment.operation_reference || '—')}</td>
        <td>
          ${payment.receipt_url
            ? `<button type="button" data-real-proof="${escapeHtml(payment.receipt_url)}">Ver comprobante</button>`
            : 'Sin comprobante'}
        </td>
                <!-- ESTADO -->
        <td>${escapeHtml(reservation.status || '—')}</td>
        
        <!-- CONFIRMAR RESERVA -->
        <td class="reservation-action-cell">
          ${
            participant.phone
              ? `
                <button
                  type="button"
                  class="primary-button reservation-action-button ${reservationConfirmationAlreadySent ? 'sent' : ''}"
                  data-real-reminder="${escapeHtml(reservation.id)}"
                  data-message-type="reservation_confirmation"
                  ${reservationConfirmationAlreadySent ? 'disabled' : ''}>
                  Confirmar reserva
                </button>
              `
              : ''
          }
        </td>

        <!-- RESERVA POR VENCER -->
        <td class="reservation-action-cell">
          ${
            reminderAlreadySent
              ? `
                <button
                  type="button"
                  class="whatsapp-reminder-button reservation-action-button sent"
                  disabled>
                  RESERVA POR VENCER
                </button>
              `
              : showExpiryReminder
                ? `
                  <button
                    type="button"
                    class="whatsapp-reminder-button reservation-action-button"
                    data-real-reminder="${escapeHtml(reservation.id)}"
                    data-message-type="payment_reminder">
                    Recordatorio de vencimiento
                  </button>
                `
                : ''
          }
        </td>

        <!-- CONFIRMAR PAGO -->
        <td class="reservation-action-cell">
          ${
            payment.id &&
            ['pending', 'submitted', 'confirmed'].includes(payment.status)
              ? `
                <button
                  type="button"
                  class="primary-button reservation-action-button"
                  data-real-confirm="${payment.id}"
                  ${payment.status === 'confirmed' ? 'disabled' : ''}>
                  Confirmar pago
                </button>
              `
              : ''
          }
        </td>

        <!-- RECHAZAR PAGO -->
        <td class="reservation-action-cell">
          ${
            payment.id &&
            ['pending', 'submitted', 'rejected'].includes(payment.status)
              ? `
                <button
                  type="button"
                  class="primary-button reservation-action-button"
                  data-real-reject="${payment.id}"
                  ${payment.status === 'rejected' ? 'disabled' : ''}>
                  Rechazar pago
                </button>
              `
              : ''
          }
        </td>

      </tr>
    `;
  }).join('');

// ==========================================
// FILTROS DE RESERVAS Y PAGOS
// ==========================================

const raffleFilter = $('#reservations-raffle-filter');
const reservationsSearch = $('#reservations-search');
const reservationsFilterCount = $('#reservations-filter-count');

// Cargar únicamente las rifas de este organizador
const organizerRaffles = new Map();

reservationRows.forEach(reservation => {
  const raffleData = reservation.raffles;
  const raffle = Array.isArray(raffleData)
    ? raffleData[0] || {}
    : raffleData || {};

  if (reservation.raffle_id && raffle.title) {
    organizerRaffles.set(reservation.raffle_id, raffle.title);
  }
});

// Llenar selector de rifas
raffleFilter.innerHTML = '<option value="">Todas mis rifas</option>';

organizerRaffles.forEach((title, id) => {
  const option = document.createElement('option');
  option.value = id;
  option.textContent = title;
  raffleFilter.appendChild(option);
});

// Aplicar filtros
const applyReservationFilters = () => {
  const selectedRaffle = raffleFilter.value;
  const searchText = reservationsSearch.value.trim().toLowerCase();

  const rows = reservationsTable.querySelectorAll('tr[data-raffle-id]');

  let visibleCount = 0;

  rows.forEach(row => {
    const raffleId = row.dataset.raffleId;
    const participantName = row.dataset.participantName || '';
    const operation = row.dataset.operation || '';

    const matchesRaffle =
      !selectedRaffle || raffleId === selectedRaffle;

    const matchesSearch =
      !searchText ||
      participantName.toLowerCase().includes(searchText) ||
      operation.toLowerCase().includes(searchText);

    const visible = matchesRaffle && matchesSearch;

    row.hidden = !visible;

    if (visible) visibleCount++;
  });

  reservationsFilterCount.textContent =
    `Mostrando ${visibleCount} de ${rows.length} reservas`;
};

// Eventos de los filtros
raffleFilter.addEventListener('change', applyReservationFilters);
reservationsSearch.addEventListener('input', applyReservationFilters);

// Mostrar resultados iniciales
applyReservationFilters();

// ==========================================
// HISTORIAL REAL DE PARTICIPANTES
// ==========================================

const realParticipantsTable = $('#organizer-participants-table');
const personFilter = $('#participants-person-filter');
const participantRaffleFilter = $('#participants-raffle-filter');
const participantDateFrom = $('#participants-date-from');
const participantDateTo = $('#participants-date-to');
const participantOperationSearch = $('#participants-operation-search');
const participantFilterCount = $('#participants-filter-count');

// Obtener participantes únicos por su ID
const participantsMap = new Map();

reservationRows.forEach(reservation => {
  const participantData = reservation.participants;
  const participant = Array.isArray(participantData)
    ? participantData[0] || {}
    : participantData || {};

  if (!reservation.participant_id) return;

  if (!participantsMap.has(reservation.participant_id)) {
    participantsMap.set(reservation.participant_id, {
      id: reservation.participant_id,
      name: `${participant.first_name || ''} ${participant.last_name || ''}`.trim()
    });
  }
});

// Cargar participantes en el selector
personFilter.innerHTML =
  '<option value="">Selecciona un participante</option>';

[...participantsMap.values()]
  .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  .forEach(participant => {
    const option = document.createElement('option');
    option.value = participant.id;
    option.textContent = participant.name || 'Sin nombre';
    personFilter.appendChild(option);
  });

// Obtener información de una reserva
const getParticipantReservationData = reservation => {
  const participantData = reservation.participants;
  const participant = Array.isArray(participantData)
    ? participantData[0] || {}
    : participantData || {};

  const raffleData = reservation.raffles;
  const raffle = Array.isArray(raffleData)
    ? raffleData[0] || {}
    : raffleData || {};

  const payment = reservation.payments?.[0] || {};

  const numbers = (reservation.reservation_numbers || [])
    .map(item => {
      const data = item.raffle_numbers;
      const number = Array.isArray(data) ? data[0] : data;
      return number?.number_value;
    })
    .filter(value => value !== undefined && value !== null)
    .join(', ');

  return {
    participant,
    raffle,
    payment,
    numbers
  };
};

// Actualizar rifas disponibles para la persona seleccionada
const updateParticipantRaffles = () => {
  const participantId = personFilter.value;

  const participantReservations = reservationRows.filter(
    reservation => reservation.participant_id === participantId
  );

  const rafflesMap = new Map();

  participantReservations.forEach(reservation => {
    const { raffle } = getParticipantReservationData(reservation);

    if (reservation.raffle_id && raffle.title) {
      rafflesMap.set(reservation.raffle_id, raffle.title);
    }
  });

  participantRaffleFilter.innerHTML =
    '<option value="">Todas sus rifas</option>';

  rafflesMap.forEach((title, id) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = title;
    participantRaffleFilter.appendChild(option);
  });

  participantRaffleFilter.disabled = !participantId;
};

// Mostrar historial del participante
const applyParticipantFilters = () => {
  const participantId = personFilter.value;

  if (!participantId) {
    realParticipantsTable.innerHTML = `
      <tr>
        <td colspan="5" class="empty-cell">
          Selecciona un participante para consultar su historial.
        </td>
      </tr>
    `;

    participantFilterCount.textContent = '';
    participantRaffleFilter.disabled = true;
    return;
  }

  const selectedRaffle = participantRaffleFilter.value;
  const dateFrom = participantDateFrom.value;
  const dateTo = participantDateTo.value;
  const operationSearch =
    participantOperationSearch.value.trim().toLowerCase();

  const filteredReservations = reservationRows.filter(reservation => {
    if (reservation.participant_id !== participantId) return false;

    if (selectedRaffle && reservation.raffle_id !== selectedRaffle) {
      return false;
    }

    const reservationDate = reservation.created_at
      ? reservation.created_at.slice(0, 10)
      : '';

    if (dateFrom && (!reservationDate || reservationDate < dateFrom)) {
      return false;
    }

    if (dateTo && (!reservationDate || reservationDate > dateTo)) {
      return false;
    }

    const { payment } = getParticipantReservationData(reservation);

    if (
      operationSearch &&
      !String(payment.operation_reference || '')
        .toLowerCase()
        .includes(operationSearch)
    ) {
      return false;
    }

    return true;
  });

  if (filteredReservations.length === 0) {
    realParticipantsTable.innerHTML = `
      <tr>
        <td colspan="5" class="empty-cell">
          No se encontraron participaciones con esos filtros.
        </td>
      </tr>
    `;
  } else {
    realParticipantsTable.innerHTML = filteredReservations.map(reservation => {
      const { participant, raffle, numbers } =
        getParticipantReservationData(reservation);

      return `
        <tr>
          <td>${escapeHtml(
            `${participant.first_name || ''} ${participant.last_name || ''}`.trim()
          )}</td>
          <td>${escapeHtml(raffle.title || '-')}</td>
          <td>${escapeHtml(numbers || '-')}</td>
          <td>S/ ${Number(reservation.total_amount || 0).toFixed(2)}</td>
          <td>${escapeHtml(reservation.status || '-')}</td>
        </tr>
      `;
    }).join('');
  }

  participantFilterCount.textContent =
    `Mostrando ${filteredReservations.length} participaciones de ${reservationRows.filter(row => row.participant_id === participantId).length} registradas`;
};

// Eventos de filtros
personFilter.onchange = () => {
  updateParticipantRaffles();
  applyParticipantFilters();
};

participantRaffleFilter.onchange = applyParticipantFilters;
participantDateFrom.onchange = applyParticipantFilters;
participantDateTo.onchange = applyParticipantFilters;
participantOperationSearch.oninput = applyParticipantFilters;

// Estado inicial
applyParticipantFilters();

  // WHATSAPP REAL: REGISTRAR, ABRIR Y CONFIRMAR ENVÍO
  reservationsTable.querySelectorAll('[data-real-reminder]').forEach(button => {
    button.addEventListener('click', async () => {
      const reservation = reservationRows.find(
        row => row.id === button.dataset.realReminder
      );

      if (!reservation) {
        alert('No se encontró la reserva.');
        return;
      }

      const participantData = reservation.participants;
      const participant = Array.isArray(participantData)
        ? participantData[0] || {}
        : participantData || {};

      let phone = String(participant.phone || '').replace(/\D/g, '');

      if (phone.length === 9) {
        phone = '51' + phone;
      }

      if (!phone || phone.length < 11) {
        alert('El número de teléfono no tiene un formato válido.');
        return;
      }

      const raffleData = reservation.raffles;
      const raffle = Array.isArray(raffleData)
        ? raffleData[0] || {}
        : raffleData || {};

      const numbers = (reservation.reservation_numbers || [])
        .map(item => {
          const data = item.raffle_numbers;
          const number = Array.isArray(data) ? data[0] : data;
          return number?.number_value;
        })
        .filter(value => value !== undefined && value !== null)
        .join(', ');

      const name = participant.first_name || 'Hola';
      const payment = reservation.payments?.[0] || {};

      let message;
      let eventType;

            const messageType = button.dataset.messageType;

      if (messageType === 'reservation_confirmation') {
        eventType = 'reservation_created';

        const expirationDate = reservation.expires_at
          ? new Date(reservation.expires_at).toLocaleString('es-PE', {
              dateStyle: 'short',
              timeStyle: 'short'
            })
          : 'la hora indicada en tu reserva';

        message = `¡Hola ${name}! 👋 Tu reserva en LOTORICHI fue registrada correctamente. 🍀

🎟️ Rifa: ${raffle.title}
🔢 Números reservados: ${numbers}
💰 Importe pendiente: S/ ${Number(reservation.total_amount || 0).toFixed(2)}
⏳ Tu reserva vence: ${expirationDate}

Recuerda completar tu pago antes del vencimiento para confirmar tu participación.

¡Mucha suerte! 🍀`;
            } else if (messageType === 'payment_reminder') {
  eventType = 'payment_reminder';

  const remainingMs =
    new Date(reservation.expires_at).getTime() - Date.now();

  if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
    alert('Esta reserva ya venció. No se enviará el recordatorio.');
    return;
  }

  const minutesRemaining = Math.ceil(remainingMs / 60000);

  message = `Hola ${name}, te recordamos que tu reserva de la rifa "${raffle.title}" está próxima a vencer.

🎟️ Números reservados: ${numbers}
💰 Importe pendiente: S/ ${Number(reservation.total_amount || 0).toFixed(2)}
⏳ Tiempo restante para completar tu pago: ${minutesRemaining} minutos.

Completa tu pago antes del vencimiento para confirmar tu participación en LOTORICHI.

¡Mucha suerte! 🍀`;

      } else if (payment.status === 'rejected') {
        eventType = 'payment_rejected';
        message = `Hola ${name}, te escribimos de LOTORICHI. El comprobante de tu reserva para la rifa "${raffle.title}" fue rechazado. Por favor, revisa el pago y vuelve a enviar tu comprobante. Números reservados: ${numbers}.`;

      } else if (payment.receipt_url) {
        eventType = 'receipt_received';
        message = `Hola ${name}, te escribimos de LOTORICHI. Hemos recibido tu comprobante de pago para la rifa "${raffle.title}". Tu pago está pendiente de revisión. Números: ${numbers}. Te avisaremos cuando sea validado.`;

      } else {
        eventType = 'payment_reminder';
        message = `Hola ${name}, te escribimos de LOTORICHI para recordarte que tu reserva de la rifa "${raffle.title}" está pendiente de pago. Números reservados: ${numbers}. Importe: S/ ${Number(reservation.total_amount || 0).toFixed(2)}. Por favor, realiza el pago y envía tu comprobante para confirmar tus números.`;
      }

      const whatsappUrl =
        `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

      // Abrir la ventana antes de esperar la respuesta de Supabase.
      const whatsappWindow = window.open('about:blank', '_blank');

      if (!whatsappWindow) {
        alert('El navegador bloqueó la ventana de WhatsApp. Permite las ventanas emergentes e inténtalo nuevamente.');
        return;
      }

      button.disabled = true;
      button.textContent = 'Preparando...';

      try {

        if (messageType === 'payment_reminder') {
  const { data: previousReminders, error: reminderCheckError } =
    await supabase
      .schema('lotorichi')
      .from('message_logs')
      .select('id')
      .eq('reservation_id', reservation.id)
      .eq('event_type', 'payment_reminder')
      .eq('status', 'sent')
      .limit(1);

  if (reminderCheckError) throw reminderCheckError;

  if (previousReminders && previousReminders.length > 0) {
    whatsappWindow.close();

    button.disabled = false;
    button.textContent = 'Recordatorio de vencimiento';

    alert('Ya se registró un recordatorio enviado para esta reserva.');

    return;
  }
}
        const logId = crypto.randomUUID();

        const { error: logError } = await supabase
          .schema('lotorichi')
          .from('message_logs')
          .insert({
            id: logId,
            organizer_id: organizer.id,
            raffle_id: reservation.raffle_id,
            reservation_id: reservation.id,
            participant_id: null,
            event_type: eventType,
            status: ['payment_reminder', 'reservation_confirmation'].includes(messageType)
            ? 'sent'
            : 'prepared',
            sent_at: ['payment_reminder', 'reservation_confirmation'].includes(messageType)
            ? new Date().toISOString()
            : null,
            created_at: new Date().toISOString()
          });

        if (logError) throw logError;

        // Abrir WhatsApp con el mensaje precargado.
        whatsappWindow.location.href = whatsappUrl;
          if (['payment_reminder', 'reservation_confirmation'].includes(messageType)) {
          button.disabled = true;
          button.classList.add('sent');
          button.textContent = messageType === 'payment_reminder'
          ? 'RESERVA POR VENCER'
          : 'Confirmar reserva';
        } else {
        // Mostrar controles para confirmar el resultado al regresar.
        const actionsCell = button.closest('tr')?.lastElementChild;

        if (!actionsCell) {
          throw new Error('No se encontró la celda de acciones de la reserva.');
        }

        const confirmation = document.createElement('div');
        confirmation.className = 'message-log-confirmation';
        confirmation.dataset.messageLog = logId;

        confirmation.innerHTML = `
          <p>¿Enviaste el mensaje?</p>
          <button type="button" class="primary-button" data-log-sent>
            Sí, enviado
          </button>
          <button type="button" class="secondary-button" data-log-not-sent>
            No enviado
          </button>
          <small>WhatsApp no confirma el envío automáticamente.</small>
        `;

        actionsCell.appendChild(confirmation);

        const updateMessageStatus = async (status, actionButton) => {
          actionButton.disabled = true;
          actionButton.textContent = 'Guardando...';

          try {
            const { error: updateError } = await supabase
              .schema('lotorichi')
              .from('message_logs')
              .update({
                status,
                sent_at: status === 'sent'
                  ? new Date().toISOString()
                  : null
              })
              .eq('id', logId);

            if (updateError) throw updateError;
            if (messageType === 'payment_reminder') {
                if (status === 'sent') {
                  button.disabled = true;
                  button.textContent = 'Recordatorio enviado';
                } else {
                  button.disabled = false;
                  button.textContent = 'Recordatorio de vencimiento';
                }
              }

            confirmation.innerHTML = `
              <p>${status === 'sent'
                ? 'Mensaje marcado como enviado.'
                : 'Mensaje marcado como no enviado.'}</p>
            `;

            toast(status === 'sent'
              ? 'Envío registrado correctamente.'
              : 'Se registró que el mensaje no fue enviado.');

          } catch (error) {
            console.error('Error al actualizar el mensaje:', error);
            alert('No se pudo actualizar el estado del mensaje: ' + error.message);
            actionButton.disabled = false;
            actionButton.textContent = status === 'sent'
              ? 'Sí, enviado'
              : 'No enviado';
          }
        };

        confirmation.querySelector('[data-log-sent]')
          .addEventListener('click', event => {
            updateMessageStatus('sent', event.currentTarget);
          });

        confirmation.querySelector('[data-log-not-sent]')
          .addEventListener('click', event => {
            updateMessageStatus('not_sent', event.currentTarget);
          });

        button.textContent = 'WhatsApp abierto';
        }
      } catch (error) {
        console.error('Error al preparar el mensaje:', error);
        whatsappWindow.close();

        alert('No se pudo registrar el mensaje en Supabase: ' + error.message);

        button.disabled = false;
        button.textContent = 'WhatsApp';
      }
    });
  });

  reservationsTable.querySelectorAll('[data-real-proof]').forEach(button => {
    button.addEventListener('click', async () => {
      const filePath = button.dataset.realProof;

      const { data, error } = await supabase.storage
        .from('comprobantes-pago')
        .createSignedUrl(filePath, 60);

      if (error || !data?.signedUrl) {
        console.error('Error al abrir comprobante:', error);
        alert('No se pudo abrir el comprobante.');
        return;
      }

      window.open(data.signedUrl, '_blank');
    });
  });
}

  
async function reviewRealPayment(paymentId, decision, button) {
  const confirmationText = decision === 'confirmed'
    ? '¿Confirmas que recibiste correctamente este pago?'
    : '¿Deseas rechazar este comprobante?';

  if (!confirm(confirmationText)) return;

  // Localizar la reserva y los datos del participante.
  const reservation = reservationRows.find(row =>
    (Array.isArray(row.payments) ? row.payments : [row.payments])
      .filter(Boolean)
      .some(payment => payment.id === paymentId)
  );

  const participantData = reservation?.participants;
  const participant = Array.isArray(participantData)
    ? participantData[0] || {}
    : participantData || {};

  const raffleData = reservation?.raffles;
  const raffle = Array.isArray(raffleData)
    ? raffleData[0] || {}
    : raffleData || {};

  const payment = (Array.isArray(reservation?.payments)
    ? reservation.payments
    : [reservation?.payments]
  ).filter(Boolean).find(item => item.id === paymentId) || {};

  let phone = String(participant.phone || '').replace(/\D/g, '');

  if (phone.length === 9) phone = '51' + phone;

  // Abrir una ventana de procesamiento durante el clic.
let whatsappWindow = null;

if (['confirmed', 'rejected'].includes(decision) && phone.length >= 11) {
  whatsappWindow = window.open('', '_blank');

  if (whatsappWindow) {
    whatsappWindow.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>LotoRichi</title>
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #17171d;
            color: white;
            font-family: Arial, sans-serif;
          }
          p { text-align: center; }
        </style>
      </head>
      <body>
        <p>LOTORICHI<br><br>Procesando revisión del pago...</p>
      </body>
      </html>
    `);
    whatsappWindow.document.close();
  }
}

  button.disabled = true;
  button.textContent = 'Procesando...';

  try {
    const { data, error } = await supabase
      .schema('lotorichi')
      .rpc('review_payment', {
        p_payment_id: paymentId,
        p_decision: decision,
        p_review_note: decision === 'rejected'
          ? 'Comprobante rechazado por el organizador.'
          : null
      });

    if (error) throw error;
    if (!data?.ok) throw new Error('No se pudo completar la revisión.');

        if (['confirmed', 'rejected'].includes(decision)) {
      if (reservation && participant.phone && phone.length >= 11) {
        const numbers = (reservation.reservation_numbers || [])
          .map(item => {
            const data = item.raffle_numbers;
            const number = Array.isArray(data) ? data[0] : data;
            return number?.number_value;
          })
          .filter(value => value !== undefined && value !== null)
          .join(', ');

        const amount = Number(
          payment.amount ?? reservation.total_amount ?? 0
        ).toFixed(2);

        const message = decision === 'confirmed'
          ? `¡Hola ${participant.first_name || 'Hola'}! 🎉

*¡Tu pago ha sido confirmado correctamente en LOTORICHI!*

🎟️ Rifa: ${raffle.title || ''}
🔢 Números confirmados: ${numbers}
💰 Pago recibido: S/ ${amount}

¡Ya estás participando oficialmente! 🍀

Gracias por confiar en LOTORICHI. ¡Mucha suerte!`
          : `¡Hola ${participant.first_name || 'Hola'}! 👋

Te escribimos de LOTORICHI para informarte que el comprobante de pago de tu reserva fue rechazado.

🎟️ Rifa: ${raffle.title || ''}
🔢 Números reservados: ${numbers}
💰 Importe: S/ ${amount}

Por favor, revisa los datos de tu pago y vuelve a enviar tu comprobante desde el enlace de tu rifa.

Tu reserva continuará pendiente mientras esté vigente el plazo.

Gracias por tu comprensión. 🍀`;

        const whatsappUrl =
          `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

        const { error: logError } = await supabase
          .schema('lotorichi')
          .from('message_logs')
          .insert({
            id: crypto.randomUUID(),
            organizer_id: organizer.id,
            raffle_id: reservation.raffle_id,
            reservation_id: reservation.id,
            participant_id: null,
            event_type: decision === 'confirmed'
              ? 'payment_confirmed'
              : 'payment_rejected',
            status: 'prepared',
            sent_at: null,
            created_at: new Date().toISOString()
          });

        if (logError) {
          console.error('No se pudo registrar el mensaje:', logError);
        }

        if (whatsappWindow) {
          whatsappWindow.location.replace(whatsappUrl);
        } else {
          alert('La revisión se completó, pero el navegador bloqueó WhatsApp. Permite las ventanas emergentes e inténtalo nuevamente.');
        }
      } else {
        alert(
          decision === 'confirmed'
            ? 'El pago fue confirmado, pero no se encontró un teléfono válido para abrir WhatsApp.'
            : 'El pago fue rechazado, pero no se encontró un teléfono válido para abrir WhatsApp.'
        );
      }
    }

    toast(
      decision === 'confirmed'
        ? '¡Pago confirmado correctamente!'
        : 'Pago rechazado correctamente.'
    );

    await loadDashboard();

  } catch (error) {
    console.error('Error al revisar el pago:', error);

    if (whatsappWindow) whatsappWindow.close();

    alert('No se pudo procesar el pago: ' + error.message);

    button.disabled = false;
    button.textContent = decision === 'confirmed'
      ? 'Confirmar pago'
      : 'Rechazar pago';
  }
}

  reservationsTable.querySelectorAll('[data-real-confirm]').forEach(button => {
    button.addEventListener('click', () => {
      reviewRealPayment(button.dataset.realConfirm, 'confirmed', button);
    });
  });

  reservationsTable.querySelectorAll('[data-real-reject]').forEach(button => {
    button.addEventListener('click', () => {
      reviewRealPayment(button.dataset.realReject, 'rejected', button);
    });
  });

}


// ==========================================
// COMPRA DE PAQUETES - ORGANIZADOR
// ==========================================

async function openPackagePurchaseDialog(pkg, organizer, user) {
  if (!pkg || !organizer?.id || !user?.id) {
    alert('No se pudo identificar el paquete o el organizador.');
    return;
  }

  // Evitar solicitudes duplicadas del mismo paquete pendientes.
  const { data: existingPurchase, error: existingError } = await supabase
    .schema('lotorichi')
    .from('package_purchases')
    .select('id')
    .eq('organizer_id', organizer.id)
    .eq('package_id', pkg.id)
    .eq('status', 'pending')
    .limit(1);

  if (existingError) {
    console.error('Error al verificar compras pendientes:', existingError);
    alert('No se pudo verificar si ya tienes una solicitud pendiente.');
    return;
  }

  if (existingPurchase?.length) {
    alert('Ya tienes una solicitud pendiente para este paquete. Espera la revisión del administrador.');
    return;
  }

  // Crear ventana del formulario.
  const oldDialog = document.querySelector('#package-purchase-dialog');
  if (oldDialog) oldDialog.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'package-purchase-dialog';

  dialog.innerHTML = `
    <form id="package-purchase-form">
      <h2>Comprar paquete</h2>

      <p><strong>${escapeHtml(pkg.name)}</strong></p>
      <p>Autorizaciones: ${Number(pkg.raffle_authorizations)}</p>
      <p>Importe: ${money(pkg.price)}</p>

      <label for="package-payment-reference">
        Número de operación
      </label>
      <input
        id="package-payment-reference"
        name="payment_reference"
        type="text"
        maxlength="100"
        required
        placeholder="Ingresa el número de operación">

      <label for="package-receipt-file">
        Comprobante de pago
      </label>
      <input
        id="package-receipt-file"
        name="receipt"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required>

      <p id="package-purchase-message" role="status"></p>

      <div class="modal-actions">
        <button type="button" id="cancel-package-purchase"
          class="secondary-button">
          Cancelar
        </button>

        <button type="submit" id="submit-package-purchase"
          class="primary-button">
          Enviar solicitud
        </button>
      </div>
    </form>
  `;

  document.body.appendChild(dialog);

  const form = dialog.querySelector('#package-purchase-form');
  const message = dialog.querySelector('#package-purchase-message');
  const submitButton = dialog.querySelector('#submit-package-purchase');

  dialog.querySelector('#cancel-package-purchase')
    .addEventListener('click', () => dialog.close());

  dialog.addEventListener('close', () => dialog.remove(), { once: true });

  dialog.showModal();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const operationReference = form.elements.payment_reference.value.trim();
    const receiptFile = form.elements.receipt.files[0];

    if (!operationReference || !receiptFile) {
      message.textContent = 'Ingresa el número de operación y adjunta el comprobante.';
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(receiptFile.type)) {
      message.textContent = 'Solo se permiten imágenes JPG, PNG o WEBP.';
      return;
    }

    if (receiptFile.size > 5 * 1024 * 1024) {
      message.textContent = 'El comprobante no puede superar los 5 MB.';
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Enviando...';
    message.textContent = 'Registrando solicitud...';

    let uploadedFilePath = null;

    try {
      const extension = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp'
      }[receiptFile.type];

      uploadedFilePath =
        `${user.id}/package-purchases/${crypto.randomUUID()}.${extension}`;

      // Subir comprobante al bucket existente.
      const { error: uploadError } = await supabase.storage
        .from('comprobantes-pago')
        .upload(uploadedFilePath, receiptFile, {
          contentType: receiptFile.type,
          upsert: false
        });

      if (uploadError) throw uploadError;

      // Registrar solicitud de compra.
      const { error: purchaseError } = await supabase
        .schema('lotorichi')
        .from('package_purchases')
        .insert({
          organizer_id: organizer.id,
          package_id: pkg.id,
          package_name: pkg.name,
          amount: Number(pkg.price),
          raffle_authorizations: Number(pkg.raffle_authorizations),
          payment_reference: operationReference,
          receipt_url: uploadedFilePath,
          status: 'pending'
        });

      if (purchaseError) throw purchaseError;

      message.textContent = '¡Solicitud enviada! Está pendiente de revisión.';
      alert('Tu solicitud de compra fue enviada correctamente. El administrador verificará el pago.');

      dialog.close();

    } catch (error) {
      console.error('Error al registrar compra de paquete:', error);

      // Retirar el archivo si no se pudo registrar la compra.
      if (uploadedFilePath) {
        const { error: removeError } = await supabase.storage
          .from('comprobantes-pago')
          .remove([uploadedFilePath]);

        if (removeError) {
          console.error('No se pudo retirar el comprobante:', removeError);
        }
      }

      message.textContent =
        error.message || 'No se pudo enviar la solicitud.';

      submitButton.disabled = false;
      submitButton.textContent = 'Enviar solicitud';
    }
  });
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
}

const raffleModal = $('#raffle-modal');
const raffleForm = $('#raffle-form');

// ========================================
// VISTA PREVIA DE IMAGEN DEL PREMIO
// ========================================

const raffleImageFileInput = $('#raffle-image-file');
const raffleImagePreview = $('#raffle-image-preview');
const raffleImagePreviewContainer = $('#raffle-image-preview-container');

let raffleImagePreviewUrl = null;

raffleImageFileInput.addEventListener('change', () => {
  const file = raffleImageFileInput.files[0];

  if (!file) return;

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

  if (!allowedTypes.includes(file.type)) {
    alert('Formato no permitido. Selecciona JPG, PNG o WEBP.');
    raffleImageFileInput.value = '';
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    alert('La imagen no puede superar los 5 MB.');
    raffleImageFileInput.value = '';
    return;
  }

  if (raffleImagePreviewUrl) {
    URL.revokeObjectURL(raffleImagePreviewUrl);
  }

  raffleImagePreviewUrl = URL.createObjectURL(file);
  raffleImagePreview.src = raffleImagePreviewUrl;
  raffleImagePreviewContainer.hidden = false;
});

const saveRaffleButton = $('#save-raffle-button');
let editingRaffleIndex = null;
let editingRaffleId = null;
let editingRaffleData = null;


// ========================================
// CONFIGURACIÓN Y ADMINISTRACIÓN DE PROMOCIONES
// ========================================

const promotionsEnabledInput = $('#promotions-enabled');
const promotionOptions = $('#promotion-options');
const promotionList = $('#promotion-list');
const addPromotionButton = $('#add-promotion');

function resetPromotionsForm() {
  promotionsEnabledInput.checked = false;
  promotionOptions.classList.add('hidden');
  promotionList.innerHTML = '';
}

function addPromotionRow(promotion = {}) {
  const quantity = promotion.quantity ?? '';
  const promotionalPrice = promotion.promotional_price ?? '';
  const isActive = promotion.is_active !== false;

  const row = document.createElement('div');
  row.className = 'promotion-row';

  row.innerHTML = `
    <label class="field">
      Cantidad de números
      <input
        type="number"
        class="promotion-quantity"
        min="1"
        step="1"
        value="${quantity}"
        required
      >
    </label>

    <label class="field">
      Precio promocional (S/)
      <input
        type="number"
        class="promotion-price"
        min="0.01"
        step="0.01"
        value="${promotionalPrice}"
        required
      >
    </label>

    <label>
      <input
        type="checkbox"
        class="promotion-active"
        ${isActive ? 'checked' : ''}
      >
      Oferta activa
    </label>

    <button
      type="button"
      class="secondary-button promotion-delete"
    >
      Eliminar
    </button>
  `;

  promotionList.appendChild(row);
}

function collectPromotions() {
  return [...promotionList.querySelectorAll('.promotion-row')].map(row => ({
    quantity: Number(row.querySelector('.promotion-quantity').value),
    promotional_price: Number(row.querySelector('.promotion-price').value),
    is_active: row.querySelector('.promotion-active').checked
  }));
}

function validatePromotions(raffleQuantity) {
  const enabled = promotionsEnabledInput.checked;
  const promotions = collectPromotions();

  if (!enabled) {
  return { valid: true, promotions: [] };
  }

  if (!promotions.length) {
    return {
      valid: false,
      message: 'Agrega al menos una promoción o desactiva las promociones.'
    };
  }

  const quantities = new Set();

  for (const promotion of promotions) {
    if (
      !Number.isInteger(promotion.quantity) ||
      promotion.quantity < 1 ||
      promotion.quantity > raffleQuantity
    ) {
      return {
        valid: false,
        message: 'La cantidad de una promoción no es válida.'
      };
    }

    if (
      !Number.isFinite(promotion.promotional_price) ||
      promotion.promotional_price <= 0
    ) {
      return {
        valid: false,
        message: 'Ingresa un precio válido para cada promoción.'
      };
    }

    if (quantities.has(promotion.quantity)) {
      return {
        valid: false,
        message: 'No puedes repetir la cantidad de una promoción.'
      };
    }

    quantities.add(promotion.quantity);
  }

  return { valid: true, promotions };
}

async function loadRafflePromotions(raffleId) {
  const { data: settings, error: settingsError } = await supabase
    .schema('lotorichi')
    .from('raffle_promotion_settings')
    .select('promotions_enabled')
    .eq('raffle_id', raffleId)
    .maybeSingle();

  if (settingsError) throw settingsError;

  const { data: promotions, error: promotionsError } = await supabase
    .schema('lotorichi')
    .from('raffle_promotions')
    .select('id, quantity, promotional_price, is_active')
    .eq('raffle_id', raffleId)
    .order('quantity');

  if (promotionsError) throw promotionsError;

  promotionsEnabledInput.checked = settings?.promotions_enabled === true;
  
  promotionOptions.classList.toggle(
    'hidden',
    !promotionsEnabledInput.checked
  );

  promotionList.innerHTML = '';

  (promotions || []).forEach(promotion => {
    addPromotionRow(promotion);
  });
}

async function saveRafflePromotions(raffleId, promotions) {
  const enabled = promotionsEnabledInput.checked;

  const { error: settingsError } = await supabase
    .schema('lotorichi')
    .from('raffle_promotion_settings')
    .upsert({
    raffle_id: raffleId,
    promotions_enabled: enabled,
    updated_at: new Date().toISOString()
  }, {
    onConflict: 'raffle_id'
});

  if (settingsError) throw settingsError;

  // Reemplazar las ofertas anteriores por la configuración actual.
  const { error: deleteError } = await supabase
    .schema('lotorichi')
    .from('raffle_promotions')
    .delete()
    .eq('raffle_id', raffleId);

  if (deleteError) throw deleteError;

  if (promotions.length > 0) {
    const rows = promotions.map(promotion => ({
      raffle_id: raffleId,
      quantity: promotion.quantity,
      promotional_price: promotion.promotional_price,
      is_active: promotion.is_active
    }));

    const { error: insertError } = await supabase
      .schema('lotorichi')
      .from('raffle_promotions')
      .insert(rows);

    if (insertError) throw insertError;
  }
}

// Activar y desactivar el área de promociones.
promotionsEnabledInput.addEventListener('change', () => {
  promotionOptions.classList.toggle(
    'hidden',
    !promotionsEnabledInput.checked
  );
});

// Agregar una oferta.
addPromotionButton.addEventListener('click', () => {
  addPromotionRow();
});

// Eliminar una oferta.
promotionList.addEventListener('click', event => {
  const button = event.target.closest('.promotion-delete');

  if (!button) return;

  button.closest('.promotion-row').remove();
});

function closeRaffleModal() {
  raffleModal.classList.add('hidden');
  raffleModal.setAttribute('aria-hidden', 'true');

  editingRaffleId = null;
  editingRaffleData = null;
  editingRaffleIndex = null;

  saveRaffleButton.disabled = false;
}

function openRaffleModal(index = null) {
  const raffleForm = $('#raffle-form');

  raffleForm.reset();
  resetPromotionsForm();
  editingRaffleIndex = index;

  if (index !== null) {
    const raffle = getDemoRaffles()[index];

    raffleForm.elements.title.value = raffle.title;
    raffleForm.elements.description.value = raffle.description || '';
    raffleForm.elements.prize_description.value = raffle.prizeDescription;
    raffleForm.elements.number_quantity.value =
      String([100, 500, 1000, 5000, 10000].includes(raffle.quantity)
        ? raffle.quantity
        : 'custom');

    if (raffleForm.elements.number_quantity.value === 'custom') {
      customQuantityField.classList.remove('hidden');
      raffleForm.elements.custom_quantity.value = raffle.quantity;
    }

    raffleForm.elements.ticket_price.value = raffle.price;

    raffleForm.elements.draw_at.value = raffle.drawAt.slice(0, 16);

    raffleForm.elements.reservation_minutes.value =
      String(raffle.reservationMinutes);

    raffleForm.elements.main_image_url.value = raffle.imageUrl || '';
    raffleForm.elements.terms.value = raffle.terms || '';

    raffleForm.querySelectorAll('[name="payment_methods"]').forEach(input => {
      input.checked = (raffle.paymentMethods || []).includes(input.value);
    });

    $('#raffle-modal-title').textContent = 'Editar rifa';
    saveRaffleButton.textContent = 'Guardar cambios';

  } else {
    customQuantityField.classList.add('hidden');
    raffleForm.elements.custom_quantity.required = false;

    $('#raffle-modal-title').textContent = 'Crear una rifa';
saveRaffleButton.textContent = 'Crear rifa';
  }

  raffleModal.classList.remove('hidden');
  raffleModal.setAttribute('aria-hidden', 'false');
}

async function openRealRaffleModal(raffleId) {
  raffleForm.reset();
  resetPromotionsForm();

  editingRaffleIndex = null;
  editingRaffleId = raffleId;
  editingRaffleData = null;

  saveRaffleButton.disabled = true;
  saveRaffleButton.textContent = 'Cargando rifa...';

  try {
    const { data: raffle, error: raffleError } = await supabase
      .schema('lotorichi')
      .from('raffles')
      .select(`
        id,
        title,
        description,
        prize_description,
        number_quantity,
        ticket_price,
        draw_at,
        reservation_minutes,
        reservation_minutes,
        main_image_url,
        main_image_url,
        terms
      `)
      .eq('id', raffleId)
      .single();

    if (raffleError) throw raffleError;

    const { data: paymentMethods, error: paymentError } = await supabase
      .schema('lotorichi')
      .from('raffle_payment_methods')
      .select('method')
      .eq('raffle_id', raffleId)
      .eq('is_enabled', true);

    if (paymentError) throw paymentError;

    // Recuperar configuración de promociones.
      await loadRafflePromotions(raffleId);

    editingRaffleData = raffle;

    raffleForm.elements.title.value = raffle.title || '';
    raffleForm.elements.description.value = raffle.description || '';
    raffleForm.elements.prize_description.value =
      raffle.prize_description || '';

    const quantityOptions = [100, 500, 1000, 5000, 10000];

    raffleForm.elements.number_quantity.value =
      String(
        quantityOptions.includes(Number(raffle.number_quantity))
          ? raffle.number_quantity
          : 'custom'
      );

    if (raffleForm.elements.number_quantity.value === 'custom') {
      customQuantityField.classList.remove('hidden');
      raffleForm.elements.custom_quantity.value = raffle.number_quantity;
    } else {
      customQuantityField.classList.add('hidden');
    }

    raffleForm.elements.ticket_price.value = raffle.ticket_price;
    const fechaLocal = new Date(raffle.draw_at);
      raffleForm.elements.draw_at.value = new Date(
      fechaLocal.getTime() - fechaLocal.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 16);

    raffleForm.elements.reservation_minutes.value =
      String(raffle.reservation_minutes);
     
    raffleForm.elements.main_image_url.value =
      raffle.main_image_url || '';

    raffleForm.elements.terms.value = raffle.terms || '';

    const selectedMethods = (paymentMethods || []).map(item => item.method);

    raffleForm.querySelectorAll('[name="payment_methods"]').forEach(input => {
      input.checked = selectedMethods.includes(input.value);
    });

    $('#raffle-modal-title').textContent = 'Editar rifa';
    saveRaffleButton.textContent = 'Guardar cambios';

    raffleModal.classList.remove('hidden');
    raffleModal.setAttribute('aria-hidden', 'false');

  } catch (error) {
    console.error('Error al cargar la rifa:', error);
    toast('No se pudo cargar la rifa: ' + error.message);

    editingRaffleId = null;
    editingRaffleData = null;

  } finally {
    saveRaffleButton.disabled = false;
  }
}

$('#new-raffle-button').addEventListener('click', () => {
  openRaffleModal();
});
$('#close-raffle-modal').addEventListener('click', closeRaffleModal);
$('#cancel-raffle').addEventListener('click', closeRaffleModal);
raffleModal.addEventListener('click', event => { if (event.target === raffleModal) closeRaffleModal(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !raffleModal.classList.contains('hidden')) closeRaffleModal(); });

const quantitySelect = raffleForm.elements.number_quantity;
const customQuantityField = $('#custom-quantity-field');
quantitySelect.addEventListener('change', () => {
  const custom = quantitySelect.value === 'custom';
  customQuantityField.classList.toggle('hidden', !custom);
  raffleForm.elements.custom_quantity.required = custom;
});

raffleForm.addEventListener('submit', async event => {
  event.preventDefault();
  const formData = new FormData(raffleForm);
  const title = String(formData.get('title') || '').trim();
  const prizeDescription = String(formData.get('prize_description') || '').trim();
  const selectedQuantity = String(formData.get('number_quantity') || '');
  const quantity = editingRaffleId && editingRaffleData
  ? Number(editingRaffleData.number_quantity)
  : selectedQuantity === 'custom'
    ? Number(formData.get('custom_quantity'))
    : Number(selectedQuantity);
  const price = Number(formData.get('ticket_price'));
  const drawAt = String(formData.get('draw_at') || '');
  const reservationMinutes = Number(formData.get('reservation_minutes'));
  const paymentMethods = formData.getAll('payment_methods');
  const imageUrl = String(formData.get('main_image_url') || '').trim();

  if (!title || !prizeDescription) return toast('Completa el nombre de la rifa y el premio principal.');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) return toast('La cantidad debe ser un número entero entre 1 y 100,000.');
  if (!Number.isFinite(price) || price <= 0) return toast('Ingresa un precio válido por número.');
  if (!drawAt || new Date(drawAt).getTime() <= Date.now()) return toast('La fecha del sorteo debe ser futura.');
  if (!paymentMethods.length) return toast('Selecciona al menos un método de pago.');
  if (imageUrl && !imageUrl.startsWith('https://')) return toast('La imagen debe tener un enlace seguro que comience con https://.');
  
  const promotionValidation = validatePromotions(quantity);

if (!promotionValidation.valid) {
  return toast(promotionValidation.message);
}

const promotions = promotionValidation.promotions;

  if (DEMO_MODE) {
  const raffles = getDemoRaffles();

  const raffleData = {
  title,
  prizeDescription,
  description: String(formData.get('description') || '').trim(),
  quantity,
  price,
  drawAt: new Date(drawAt).toISOString(),
  reservationMinutes,
  paymentMethods,
  paymentDetails: JSON.parse(
    localStorage.getItem('lotorichi_demo_payment_settings') || '{}'
  ),
  imageUrl,
  terms: String(formData.get('terms') || '').trim(),
  status: 'draft'
  };

  if (editingRaffleIndex !== null) {
    // ACTUALIZAR RIFA EXISTENTE
    raffles[editingRaffleIndex] = {
      ...raffles[editingRaffleIndex],
      ...raffleData
    };

    toast('¡Rifa actualizada correctamente!');

  } else {
    // CREAR NUEVA RIFA
    raffles.push({
      ...raffleData,
      createdAt: new Date().toISOString()
    });

    toast('¡Rifa de prueba creada correctamente!');
  }

  saveDemoRaffles(raffles);
  renderDemoRaffles();

  raffleForm.reset();
  customQuantityField.classList.add('hidden');
  raffleForm.elements.custom_quantity.required = false;

  editingRaffleIndex = null;

  closeRaffleModal();
  return;
}

  saveRaffleButton.disabled = true;
  saveRaffleButton.textContent = 'Creando rifa…';
  try {
    const payload = {
      p_title: title,
      p_description: String(formData.get('description') || '').trim() || null,
      p_prize_description: prizeDescription,
      p_number_quantity: quantity,
      p_ticket_price: price,
      p_draw_at: new Date(drawAt).toISOString(),
      p_reservation_minutes: reservationMinutes,
      p_main_image_url: imageUrl || null,
      p_terms: String(formData.get('terms') || '').trim() || null,
      p_payment_methods: paymentMethods
    };
   let data;
let error;


if (editingRaffleId) {
  
  // ACTUALIZAR RIFA EXISTENTE
  ({ data, error } = await supabase
    .schema('lotorichi')
    .rpc('update_organizer_raffle', {
      p_raffle_id: editingRaffleId,
      ...payload
    }));

} else {
  // CREAR NUEVA RIFA
  ({ data, error } = await supabase
    .schema('lotorichi')
    .rpc('create_organizer_raffle', payload));
}

console.log('RESPUESTA RPC - DATA:', data);
console.error('RESPUESTA RPC - ERROR COMPLETO:', error);

if (error) {
  console.error('CÓDIGO:', error.code);
  console.error('DETALLES:', error.details);
  console.error('HINT:', error.hint);
  console.error('MENSAJE:', error.message);
  throw error;
}

// GUARDAR CONFIGURACIÓN DE PROMOCIONES
const savedRaffleId = editingRaffleId || data?.raffle_id;

if (!savedRaffleId) {
  throw new Error(
    'La rifa se procesó, pero no se recibió su identificador.'
  );
}

// ========================================
// SUBIR IMAGEN DEL PREMIO A SUPABASE STORAGE
// ========================================

const imageFile = formData.get('raffle_image_file');

if (imageFile instanceof File && imageFile.size > 0) {

  // Obtener usuario autenticado
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error('No se pudo identificar al organizador.');
  }

  // Obtener ID del organizador
  const { data: organizer, error: organizerError } =
    await supabase
      .schema('lotorichi')
      .from('organizers')
      .select('id')
      .eq('user_id', user.id)
      .single();

  if (organizerError || !organizer) {
    throw new Error('No se encontró el perfil del organizador.');
  }

  // Determinar extensión
  const extension = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  }[imageFile.type];

  if (!extension) {
    throw new Error('El formato de imagen no está permitido.');
  }

  // Ruta de almacenamiento
  const imagePath =
    `${organizer.id}/${savedRaffleId}/flyer-${Date.now()}.${extension}`;

  // Subir imagen
  const { error: uploadError } = await supabase
    .storage
    .from('raffle-flyers')
    .upload(imagePath, imageFile, {
      contentType: imageFile.type,
      cacheControl: '3600',
      upsert: false
    });

  if (uploadError) {
    throw uploadError;
  }

  // Obtener URL pública
  const { data: publicUrlData } = supabase
    .storage
    .from('raffle-flyers')
    .getPublicUrl(imagePath);

  const uploadedImageUrl = publicUrlData.publicUrl;

  // Actualizar URL de imagen en la rifa
  const { error: imageUpdateError } = await supabase
    .schema('lotorichi')
    .rpc('update_organizer_raffle', {
      p_raffle_id: savedRaffleId,
      ...payload,
      p_main_image_url: uploadedImageUrl
    });

  if (imageUpdateError) {
    throw imageUpdateError;
  }
}

await saveRafflePromotions(savedRaffleId, promotions);

if (editingRaffleId) {
  toast('¡Rifa actualizada correctamente!');
} else {
  toast(`Rifa creada correctamente${data?.raffle_code ? ` · Código ${data.raffle_code}` : ''}.`);
}
    raffleForm.reset();
    customQuantityField.classList.add('hidden');
    raffleForm.elements.custom_quantity.required = false;
    closeRaffleModal();
    await loadDashboard();
  } catch (error) {
  console.error('Error al crear la rifa:', error);
  const message = error?.message || 'No se pudo crear la rifa.';
  toast(message.includes('authorization') || message.includes('autoriz')
    ? 'No tienes autorizaciones disponibles para crear otra rifa.'
    : message);
} finally {
  saveRaffleButton.disabled = false;
  saveRaffleButton.textContent = editingRaffleId
    ? 'Guardar cambios'
    : 'Crear rifa';
}
});

$('#logout-button').addEventListener('click', async () => {

  if (DEMO_MODE) {
    sessionStorage.removeItem('lotorichi_demo_role');
    sessionStorage.removeItem('lotorichi_demo_identity');
    window.location.replace('./index.html');
    return;
  }

  const { error } = await supabase.auth.signOut();

  if (error) {
    toast('No se pudo cerrar la sesión. Intenta nuevamente.');
    return;
  }

  window.location.replace('./index.html');
});

// GUARDAR CONFIGURACIÓN DE MEDIOS DE PAGO
const paymentSettingsForm = $('#payment-settings-form');


let savedPaymentDetails = {};

if (DEMO_MODE) {
  try {
    savedPaymentDetails = JSON.parse(
      localStorage.getItem('lotorichi_demo_payment_settings') || '{}'
    );
  } catch (error) {
    console.error('Error al recuperar medios de pago Demo:', error);
  }
} else {
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (user && !userError) {
    const { data: paymentSettings, error: settingsError } =
      await supabase
        .schema('lotorichi')
        .from('organizer_payment_settings')
        .select('datos_pago')
        .eq('user_id', user.id)
        .maybeSingle();

    if (settingsError) {
      console.error('Error al recuperar medios de pago:', settingsError);
    } else {
      savedPaymentDetails = paymentSettings?.datos_pago || {};
    }
  }
}

if (savedPaymentDetails.yape) {
  paymentSettingsForm.elements.yape_phone.value =
    savedPaymentDetails.yape.phone || '';

  paymentSettingsForm.elements.yape_holder.value =
    savedPaymentDetails.yape.holder || '';
}

if (savedPaymentDetails.plin) {
  paymentSettingsForm.elements.plin_phone.value =
    savedPaymentDetails.plin.phone || '';

  paymentSettingsForm.elements.plin_holder.value =
    savedPaymentDetails.plin.holder || '';
}

if (savedPaymentDetails.bank) {
  paymentSettingsForm.elements.bank_name.value =
    savedPaymentDetails.bank.name || '';

  paymentSettingsForm.elements.bank_holder.value =
    savedPaymentDetails.bank.holder || '';

  paymentSettingsForm.elements.bank_account_type.value =
    savedPaymentDetails.bank.accountType || '';

  paymentSettingsForm.elements.bank_account.value =
    savedPaymentDetails.bank.account || '';

  paymentSettingsForm.elements.bank_cci.value =
    savedPaymentDetails.bank.cci || '';
}

if (savedPaymentDetails.cash) {
  paymentSettingsForm.elements.cash_instructions.value =
    savedPaymentDetails.cash.instructions || '';
}

// RECUPERAR IMÁGENES QR GUARDADAS
if (savedPaymentDetails.yape?.qr) {
  $('#yape-qr-preview').src = savedPaymentDetails.yape.qr;
  $('#yape-qr-preview').classList.remove('hidden');
}

if (savedPaymentDetails.plin?.qr) {
  $('#plin-qr-preview').src = savedPaymentDetails.plin.qr;
  $('#plin-qr-preview').classList.remove('hidden');
}

function readImageAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);

    reader.readAsDataURL(file);
  });
}

paymentSettingsForm.addEventListener('submit', async event => { 
  event.preventDefault();

  const formData = new FormData(paymentSettingsForm);

  const paymentDetails = {
    yape: {
      phone: formData.get('yape_phone') || '',
      holder: formData.get('yape_holder') || ''
    },
    plin: {
      phone: formData.get('plin_phone') || '',
      holder: formData.get('plin_holder') || ''
    },
    bank: {
      name: formData.get('bank_name') || '',
      holder: formData.get('bank_holder') || '',
      accountType: formData.get('bank_account_type') || '',
      account: formData.get('bank_account') || '',
      cci: formData.get('bank_cci') || ''
    },
    cash: {
      instructions: formData.get('cash_instructions') || ''
    }
  };
  
// GUARDAR IMÁGENES QR
const yapeQrFile = formData.get('yape_qr');
const plinQrFile = formData.get('plin_qr');

paymentDetails.yape.qr = yapeQrFile && yapeQrFile.size > 0
  ? await readImageAsDataURL(yapeQrFile)
  : savedPaymentDetails.yape?.qr || '';

paymentDetails.plin.qr = plinQrFile && plinQrFile.size > 0
  ? await readImageAsDataURL(plinQrFile)
  : savedPaymentDetails.plin?.qr || '';
  

  if (DEMO_MODE) {
    localStorage.setItem(
      'lotorichi_demo_payment_settings',
      JSON.stringify(paymentDetails)
    );

    savedPaymentDetails = paymentDetails;
    toast('Medios de pago guardados correctamente en modo Demo.');
    return;
  }

// GUARDAR MEDIOS DE PAGO EN SUPABASE
  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    toast('No se pudo identificar al organizador.');
    return;
  }

  const { error: saveError } = await supabase
  .schema('lotorichi')
  .from('organizer_payment_settings')
  .upsert({
    user_id: user.id,
    datos_pago: paymentDetails,
    updated_at: new Date().toISOString()
  }, {
    onConflict: 'user_id'
  });

  if (saveError) {
    console.error('Error al guardar los medios de pago:', saveError);
    toast('No se pudieron guardar los medios de pago: ' + saveError.message);
    return;
  }

  toast('Medios de pago guardados correctamente.');
});


const mobileMenuToggle = $('#mobile-menu-toggle');
const organizerSidebar = document.querySelector('.sidebar');

mobileMenuToggle?.addEventListener('click', () => {
  const isOpen = organizerSidebar.classList.toggle('menu-open');
  mobileMenuToggle.setAttribute('aria-expanded', String(isOpen));
});

document.querySelectorAll('[data-soon]').forEach(button => {
  button.addEventListener('click', () => {
    organizerSidebar.classList.remove('menu-open');
    mobileMenuToggle?.setAttribute('aria-expanded', 'false');

    // MOSTRAR RESERVAS Y PAGOS
    if (button.dataset.soon === 'Reservas y pagos') {
      const section = $('#reservations-section');
      section.classList.remove('hidden');
      section.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // MOSTRAR PARTICIPANTES
    if (button.dataset.soon === 'Participantes') {
      const section = $('#participants-section');
      section.classList.remove('hidden');
      section.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // MOSTRAR CONFIGURACIÓN DE MEDIOS DE PAGO
    if (button.dataset.soon === 'Configuración') {
      const section = $('#payment-settings-section');
      section.classList.remove('hidden');
      section.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    // MOSTRAR COMUNICACIÓN
    if (button.dataset.soon === 'Comunicación') {
      const section = $('#communication-section');
      section.classList.remove('hidden');
      section.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    toast(`${button.dataset.soon}: este apartado se desarrollará en su siguiente etapa.`);
  });
});


loadDashboard().catch(error => {
  console.error('Error al cargar el panel:', error);
  $('#setup-notice').classList.remove('hidden');
  $('#setup-notice').textContent = `No se pudo cargar la información del panel: ${error.message}`;
});


// ========================================
// SINCRONIZACIÓN EN TIEMPO REAL - ORGANIZADOR
// ========================================

if (!DEMO_MODE && !window.lotorichiOrganizerChannel) {

  let refreshTimer = null;

  const refreshOrganizerDashboard = () => {
    clearTimeout(refreshTimer);

    refreshTimer = setTimeout(() => {
      loadDashboard().catch(error => {
        console.error('Error al actualizar el panel:', error);
      });
    }, 500);
  };

  window.lotorichiOrganizerChannel = supabase
    .channel('organizer-realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'reservations'
      },
      refreshOrganizerDashboard
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'payments'
      },
      refreshOrganizerDashboard
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'reservation_numbers'
      },
      refreshOrganizerDashboard
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'lotorichi',
        table: 'raffle_numbers'
      },
      refreshOrganizerDashboard
    )
    .subscribe(status => {
      console.log('Realtime organizador:', status);
    });
}
