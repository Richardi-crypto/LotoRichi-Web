
import { supabase } from '../config/supabase.js';

const $ = (selector) => document.querySelector(selector);

const DEMO_MODE =
  sessionStorage.getItem('lotorichi_demo_role') === 'platform_admin';

const STORAGE_KEY = 'lotorichi_demo_organizers';

let editingOrganizerIndex = null;

const organizerModal = $('#organizer-modal');
const organizerForm = $('#organizer-form');

// ==============================
// CARGAR PANEL ADMINISTRADOR
// ==============================

async function loadAdminPanel() {

  if (DEMO_MODE) {
    const identity = sessionStorage.getItem('lotorichi_demo_identity');

    $('#admin-name').textContent = identity || 'Administrador';
    $('#raffle-count').textContent = '—';
    $('#profile-count').textContent = '—';

    renderDemoOrganizers();
    await loadPackages();

    $('#admin-message').textContent =
      'Estás visualizando LOTORICHI en modo demostración.';

    return;
  }

  const { data: { user }, error: userError } =
    await supabase.auth.getUser();

  if (userError || !user) {
    window.location.replace('./index.html');
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, full_name')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) throw profileError;

  if (!profile || profile.role !== 'platform_admin') {
    await supabase.auth.signOut();
    window.location.replace('./index.html');
    return;
  }

  $('#admin-name').textContent =
  profile.full_name || user.email || 'Administrador';

await loadPackages();
await loadPackagePurchases();

const [
  { data: organizers, error: organizersError },
  { data: raffles, error: rafflesError },
  { data: profiles, error: profilesError }
] = await Promise.all([

    supabase.from('organizers').select('id, display_name, account_status'),
    supabase.from('raffles').select('id'),
    supabase.from('profiles').select('id')
  ]);

  if (organizersError) throw organizersError;
  if (rafflesError) throw rafflesError;
  if (profilesError) throw profilesError;

  $('#organizer-count').textContent = (organizers || []).length;
  $('#raffle-count').textContent = (raffles || []).length;
  $('#profile-count').textContent = (profiles || []).length;

  const ids = (organizers || []).map(item => item.id);
  let authRows = [];

  if (ids.length) {
    const { data, error } = await supabase
        .schema('lotorichi')
        .from('organizer_authorizations')
        .select('organizer_id, authorized_raffles, used_raffles')
        .in('organizer_id', ids);

    if (error) throw error;
    authRows = data || [];
  }

  $('#organizer-table').innerHTML = (organizers || []).map(organizer => {
    const rows = authRows.filter(
      row => row.organizer_id === organizer.id
    );

    const authorized = rows.reduce(
      (sum, row) => sum + Number(row.authorized_raffles || 0), 0
    );

    const used = rows.reduce(
      (sum, row) => sum + Number(row.used_raffles || 0), 0
    );

    return `<tr>
      <td>${escapeHtml(organizer.display_name || 'Sin nombre')}</td>
      <td>${escapeHtml(organizer.account_status || '—')}</td>
      <td>${authorized}</td>
      <td>${used}</td>
      <td>Cuenta real</td>
    </tr>`;
  }).join('') ||
    '<tr><td colspan="5">Todavía no hay organizadores registrados.</td></tr>';

}

// ==============================
// ORGANIZADORES DE DEMOSTRACIÓN
// ==============================

function getDemoOrganizers() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveDemoOrganizers(organizers) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(organizers));
}

function renderDemoOrganizers() {
  const organizers = getDemoOrganizers();

  $('#organizer-count').textContent = organizers.length;

  const table = $('#organizer-table');

  if (!organizers.length) {
    table.innerHTML =
      '<tr><td colspan="5">Todavía no hay organizadores de prueba registrados.</td></tr>';
    return;
  }

  table.innerHTML = organizers.map((organizer, index) => `
    <tr>
      <td>
        <strong>${escapeHtml(organizer.name)}</strong><br>
        <small>${escapeHtml(organizer.email)}</small>
      </td>
      <td>${organizer.active ? 'Activo' : 'Inactivo'}</td>
      <td>${organizer.authorized}</td>
      <td>${organizer.used}</td>
      <td>
        <button class="secondary-button"
            type="button"
            data-edit-organizer="${index}">
            Editar
        </button>

<button class="secondary-button"
  type="button"
  data-toggle-organizer="${index}">
  ${organizer.active ? 'Desactivar' : 'Activar'}
</button>
      </td>
    </tr>
  `).join('');

  table.querySelectorAll('[data-toggle-organizer]').forEach(button => {
  button.addEventListener('click', () => {
    const index = Number(button.dataset.toggleOrganizer);
    const updated = getDemoOrganizers();

    updated[index].active = !updated[index].active;

    saveDemoOrganizers(updated);
    renderDemoOrganizers();
  });
});

table.querySelectorAll('[data-edit-organizer]').forEach(button => {
  button.addEventListener('click', () => {
    openOrganizerModal(Number(button.dataset.editOrganizer));
  });
});
}

// ==============================
// GESTIÓN DE PAQUETES
// ==============================

async function loadPackages() {
  const table = $('#packages-table');

  // MODO DEMOSTRACIÓN
  if (DEMO_MODE) {
    try {
      const packages = JSON.parse(
        localStorage.getItem('lotorichi_demo_packages') || '[]'
      );

      renderPackages(packages);
      return;

    } catch (error) {
      console.error('Error cargando paquetes de prueba:', error);
      table.innerHTML =
        '<tr><td colspan="5">No se pudieron cargar los paquetes.</td></tr>';
      return;
    }
  }

  // MODO REAL
  try {
    const { data: packages, error } = await supabase
      .from('packages')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;

    renderPackages(packages || []);

  } catch (error) {
    console.error('Error cargando paquetes:', error);

    table.innerHTML =
      '<tr><td colspan="5">No se pudieron cargar los paquetes.</td></tr>';
  }
}

function renderPackages(packages) {
  const table = $('#packages-table');

  if (!packages.length) {
    table.innerHTML =
      '<tr><td colspan="5">Todavía no hay paquetes registrados.</td></tr>';
    return;
  }

  table.innerHTML = packages.map(pkg => `
    <tr>
      <td>
        <strong>${escapeHtml(pkg.name)}</strong><br>
        <small>${escapeHtml(pkg.description || '')}</small>
      </td>
      <td>S/ ${Number(pkg.price).toFixed(2)}</td>
      <td>${pkg.raffle_authorizations}</td>
      <td>${pkg.is_active ? 'Activo' : 'Inactivo'}</td>
      <td>
        <button class="secondary-button"
          type="button"
          data-edit-package="${pkg.id}">
          Editar
        </button>

        <button class="secondary-button"
          type="button"
          data-toggle-package="${pkg.id}"
          data-active="${pkg.is_active}">
          ${pkg.is_active ? 'Desactivar' : 'Activar'}
        </button>
      </td>
    </tr>
  `).join('');

  table.querySelectorAll('[data-edit-package]').forEach(button => {
    button.addEventListener('click', () => {
      editPackage(button.dataset.editPackage);
    });
  });

  table.querySelectorAll('[data-toggle-package]').forEach(button => {
    button.addEventListener('click', () => {
      togglePackage(
        button.dataset.togglePackage,
        button.dataset.active === 'true'
      );
    });
  });
}

async function createPackage() {
  const name = prompt('Nombre del paquete:');
  if (name === null) return;

  const price = prompt('Precio del paquete en soles:');
  if (price === null) return;

  const quantity = prompt('Cantidad de rifas autorizadas:');
  if (quantity === null) return;

  const description = prompt('Descripción del paquete:') || '';

  const parsedPrice = Number(price);
  const parsedQuantity = Number(quantity);

  if (
    !name.trim() ||
    !Number.isFinite(parsedPrice) ||
    parsedPrice < 0 ||
    !Number.isInteger(parsedQuantity) ||
    parsedQuantity <= 0
  ) {
    alert('Verifica el nombre, el precio y la cantidad de rifas.');
    return;
  }
    // GUARDAR PAQUETE EN MODO DEMOSTRACIÓN
  if (DEMO_MODE) {
    const packages = JSON.parse(
      localStorage.getItem('lotorichi_demo_packages') || '[]'
    );

    packages.push({
      id: crypto.randomUUID(),
      name: name.trim(),
      description: description.trim(),
      price: parsedPrice,
      raffle_authorizations: parsedQuantity,
      is_active: true,
      created_at: new Date().toISOString()
    });

    localStorage.setItem(
      'lotorichi_demo_packages',
      JSON.stringify(packages)
    );

    alert('Paquete registrado correctamente en demostración.');
    await loadPackages();
    return;
  }

  const { error } = await supabase
    .from('packages')
    .insert({
      name: name.trim(),
      description: description.trim(),
      price: parsedPrice,
      raffle_authorizations: parsedQuantity
    });

  if (error) {
    console.error(error);
    alert('No se pudo registrar el paquete: ' + error.message);
    return;
  }

  alert('Paquete registrado correctamente.');
  await loadPackages();
}

async function editPackage(id) {
    // EDITAR PAQUETE EN MODO DEMOSTRACIÓN
  if (DEMO_MODE) {
    const packages = JSON.parse(
      localStorage.getItem('lotorichi_demo_packages') || '[]'
    );

    const index = packages.findIndex(pkg => pkg.id === id);

    if (index === -1) {
      alert('No se encontró el paquete.');
      return;
    }

    const pkg = packages[index];

    const name = prompt('Nombre del paquete:', pkg.name);
    if (name === null) return;

    const price = prompt('Precio en soles:', pkg.price);
    if (price === null) return;

    const quantity = prompt(
      'Cantidad de rifas autorizadas:',
      pkg.raffle_authorizations
    );
    if (quantity === null) return;

    const description = prompt('Descripción:', pkg.description || '');
    if (description === null) return;

    const parsedPrice = Number(price);
    const parsedQuantity = Number(quantity);

    if (
      !name.trim() ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0 ||
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity <= 0
    ) {
      alert('Verifica los datos ingresados.');
      return;
    }

    packages[index] = {
      ...pkg,
      name: name.trim(),
      price: parsedPrice,
      raffle_authorizations: parsedQuantity,
      description: description.trim()
    };

    localStorage.setItem(
      'lotorichi_demo_packages',
      JSON.stringify(packages)
    );

    alert('Paquete actualizado correctamente en demostración.');
    await loadPackages();
    return;
  }
  const { data: pkg, error: readError } = await supabase
    .from('packages')
    .select('*')
    .eq('id', id)
    .single();

  if (readError) {
    alert('No se pudo cargar el paquete.');
    return;
  }

  const name = prompt('Nombre del paquete:', pkg.name);
  if (name === null) return;

  const price = prompt('Precio en soles:', pkg.price);
  if (price === null) return;

  const quantity = prompt(
    'Cantidad de rifas autorizadas:',
    pkg.raffle_authorizations
  );
  if (quantity === null) return;

  const description = prompt(
    'Descripción:',
    pkg.description || ''
  );
  if (description === null) return;

  const parsedPrice = Number(price);
  const parsedQuantity = Number(quantity);

  if (
    !name.trim() ||
    !Number.isFinite(parsedPrice) ||
    parsedPrice < 0 ||
    !Number.isInteger(parsedQuantity) ||
    parsedQuantity <= 0
  ) {
    alert('Verifica los datos ingresados.');
    return;
  }

  const { error } = await supabase
    .from('packages')
    .update({
      name: name.trim(),
      price: parsedPrice,
      raffle_authorizations: parsedQuantity,
      description: description.trim(),
      updated_at: new Date().toISOString()
    })
    .eq('id', id);

  if (error) {
    alert('No se pudo actualizar: ' + error.message);
    return;
  }

  alert('Paquete actualizado correctamente.');
  await loadPackages();
}

async function togglePackage(id, currentlyActive) {
  const action = currentlyActive ? 'desactivar' : 'activar';

  if (!confirm(`¿Deseas ${action} este paquete?`)) return;

  // MODO DEMOSTRACIÓN
  if (DEMO_MODE) {
    const packages = JSON.parse(
      localStorage.getItem('lotorichi_demo_packages') || '[]'
    );

    const index = packages.findIndex(pkg => pkg.id === id);

    if (index === -1) {
      alert('No se encontró el paquete.');
      return;
    }

    packages[index].is_active = !currentlyActive;

    localStorage.setItem(
      'lotorichi_demo_packages',
      JSON.stringify(packages)
    );

    await loadPackages();
    return;
  }

  // MODO REAL
  const { error } = await supabase
    .from('packages')
    .update({
      is_active: !currentlyActive,
      updated_at: new Date().toISOString()
    })
    .eq('id', id);

  if (error) {
    alert('No se pudo cambiar el estado: ' + error.message);
    return;
  }

  await loadPackages();
}

$('#add-package-button').addEventListener('click', createPackage);
$('#refresh-package-purchases')?.addEventListener('click', () => {
  loadPackagePurchases();
});

// ========================================
// COMPRAS DE PAQUETES - ADMINISTRADOR
// ========================================


async function loadPackagePurchases() {
  const table = $('#package-purchases-table');
  const message = $('#package-purchases-message');

  if (!table || DEMO_MODE) return;

  table.innerHTML =
    '<tr><td colspan="8">Cargando compras...</td></tr>';

  message.textContent = '';

  try {
    const { data: purchases, error } = await supabase
      .schema('lotorichi')
      .from('package_purchases')
      .select(`
        id,
        organizer_id,
        package_name,
        amount,
        raffle_authorizations,
        payment_reference,
        receipt_url,
        status,
        created_at
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    if (!purchases || purchases.length === 0) {
      table.innerHTML =
        '<tr><td colspan="8">Todavía no hay compras registradas.</td></tr>';
      return;
    }

    const organizerIds = [
      ...new Set(purchases.map(item => item.organizer_id))
    ];

    const { data: organizers, error: organizersError } = await supabase
      .from('organizers')
      .select('id, display_name')
      .in('id', organizerIds);

    if (organizersError) throw organizersError;

    const organizerNames = new Map(
      (organizers || []).map(item => [item.id, item.display_name])
    );

    // Generar enlaces temporales para visualizar los comprobantes.
    const purchasesWithReceipts = await Promise.all(
      purchases.map(async item => {
        if (!item.receipt_url) {
          return { ...item, receiptSignedUrl: null };
        }

        const { data, error: receiptError } = await supabase.storage
          .from('comprobantes-pago')
          .createSignedUrl(item.receipt_url, 300);

        if (receiptError) {
          console.error(
            'Error generando enlace del comprobante:',
            item.id,
            receiptError
          );

          return { ...item, receiptSignedUrl: null };
        }

        return {
          ...item,
          receiptSignedUrl: data?.signedUrl || null
        };
      })
    );

    table.innerHTML = purchasesWithReceipts.map(item => `
      <tr>
        <td>${escapeHtml(
          organizerNames.get(item.organizer_id) || 'Organizador'
        )}</td>

        <td>${escapeHtml(item.package_name)}</td>

        <td>S/ ${Number(item.amount).toFixed(2)}</td>

        <td>${Number(item.raffle_authorizations)}</td>

        <td>${escapeHtml(item.payment_reference || '—')}</td>

        <td>
          ${
            item.receiptSignedUrl
              ? `<a
                   href="${escapeHtml(item.receiptSignedUrl)}"
                   target="_blank"
                   rel="noopener noreferrer">
                   Ver comprobante
                 </a>`
              : 'No disponible'
          }
        </td>

        <td>${new Date(item.created_at).toLocaleDateString('es-PE')}</td>

        <td>
          ${
            item.status === 'pending'
              ? `
                <button
                  type="button"
                  class="primary-button"
                  data-approve-package-purchase="${item.id}">
                  Aprobar
                </button>
              `
              : escapeHtml(item.status)
          }
        </td>
      </tr>
    `).join('');

    // Mantener el procedimiento actual de aprobación.
    table.querySelectorAll('[data-approve-package-purchase]')
      .forEach(button => {
        button.addEventListener('click', async () => {
          const purchaseId =
            button.dataset.approvePackagePurchase;

          if (!confirm('¿Confirmas la aprobación de esta compra?')) {
            return;
          }

          button.disabled = true;
          button.textContent = 'Procesando...';

          try {
            const { error } = await supabase
              .schema('lotorichi')
              .rpc('approve_package_purchase', {
                p_purchase_id: purchaseId
              });

            if (error) throw error;

            alert('Compra aprobada y autorizaciones acreditadas.');

            await loadPackagePurchases();
            await loadAdminPanel();

          } catch (error) {
            console.error('Error aprobando compra:', error);

            alert('No se pudo aprobar la compra: ' + error.message);

            button.disabled = false;
            button.textContent = 'Aprobar';
          }
        });
      });

  } catch (error) {
    console.error('Error cargando compras de paquetes:', error);

    table.innerHTML =
      '<tr><td colspan="8">No se pudieron cargar las compras.</td></tr>';

    message.textContent = error.message;
  }
}

// ==============================
// VENTANA NUEVO ORGANIZADOR
// ==============================

function openOrganizerModal(index = null) {
  organizerForm.reset();

  editingOrganizerIndex = index;

  if (index !== null) {
    const organizer = getDemoOrganizers()[index];

    $('#organizer-name').value = organizer.name;
    $('#organizer-email').value = organizer.email;
    $('#organizer-authorization').value = organizer.authorized;

    $('#organizer-modal').querySelector('h2').textContent =
      'Editar organizador';

    organizerForm.querySelector('button[type="submit"]').textContent =
      'Guardar cambios';
  } else {
    $('#organizer-authorization').value = 1;

    $('#organizer-modal').querySelector('h2').textContent =
      'Nuevo organizador';

    organizerForm.querySelector('button[type="submit"]').textContent =
      'Registrar organizador';
  }

  $('#organizer-form-message').textContent = '';
  organizerModal.classList.remove('hidden');
}

function closeOrganizerModal() {
  organizerModal.classList.add('hidden');
}

$('#add-organizer-button').addEventListener('click', () => {
  openOrganizerModal();
});

$('#close-organizer-modal').addEventListener('click', closeOrganizerModal);

$('#cancel-organizer').addEventListener('click', closeOrganizerModal);

organizerModal.addEventListener('click', event => {
  if (event.target === organizerModal) {
    closeOrganizerModal();
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeOrganizerModal();
  }
});

// ==============================
// REGISTRAR ORGANIZADOR
// ==============================


organizerForm.addEventListener('submit', async event => {
  event.preventDefault();

  const name = $('#organizer-name').value.trim();
  const email = $('#organizer-email').value.trim().toLowerCase();
  const authorized = Number($('#organizer-authorization').value);

  if (!name || !email) {
    $('#organizer-form-message').textContent =
      'Completa el nombre y el correo electrónico.';
    return;
  }

  if (!Number.isInteger(authorized) || authorized < 0) {
    $('#organizer-form-message').textContent =
      'Ingresa una cantidad válida de rifas autorizadas.';
    return;
  }

  
  if (!DEMO_MODE) {
    const submitButton = organizerForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = 'Registrando...';

    $('#organizer-form-message').textContent =
      'Registrando organizador en LOTORICHI...';

    try {
      const { data, error } = await supabase.functions.invoke(
        'super-api',
        {
          body: {
            name,
            email,
            authorized
          }
        }
      );

      if (error) throw error;

      if (!data?.success) {
        throw new Error(
          data?.error || 'No se pudo registrar el organizador.'
        );
      }

      $('#organizer-form-message').textContent =
        '¡Organizador registrado! Se ha enviado la invitación a su correo.';

      organizerForm.reset();
      editingOrganizerIndex = null;
      $('#organizer-authorization').value = 1;

      await loadAdminPanel();

      setTimeout(closeOrganizerModal, 1800);

    } catch (error) {
      console.error('Error registrando organizador:', error);

      $('#organizer-form-message').textContent =
        'No se pudo registrar: ' + error.message;

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Registrar organizador';
    }

    return;
  }

  const organizers = getDemoOrganizers();

  const duplicate = organizers.some((item, index) =>
    item.email === email && index !== editingOrganizerIndex
  );

  if (duplicate) {
    $('#organizer-form-message').textContent =
      'Este correo ya está registrado en la demostración.';
    return;
  }

  if (editingOrganizerIndex !== null) {
    organizers[editingOrganizerIndex].name = name;
    organizers[editingOrganizerIndex].email = email;
    organizers[editingOrganizerIndex].authorized = authorized;

    $('#organizer-form-message').textContent =
      'Organizador actualizado correctamente.';
  } else {
    organizers.push({
      name,
      email,
      authorized,
      used: 0,
      active: true
    });

    $('#organizer-form-message').textContent =
      'Organizador agregado correctamente en modo demostración.';
  }

  saveDemoOrganizers(organizers);
  renderDemoOrganizers();
  
  organizerForm.reset();
  editingOrganizerIndex = null;

  $('#organizer-authorization').value = 1;

  setTimeout(closeOrganizerModal, 1000);
});

// ==============================
// SEGURIDAD Y UTILIDADES
// ==============================

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

$('#logout-button').addEventListener('click', async () => {
  if (DEMO_MODE) {
    sessionStorage.removeItem('lotorichi_demo_role');
    sessionStorage.removeItem('lotorichi_demo_identity');
    window.location.replace('./index.html');
    return;
  }

  await supabase.auth.signOut();
  window.location.replace('./index.html');
});

loadAdminPanel().catch(error => {
  console.error('Error del panel administrador:', error);
  $('#admin-message').textContent =
    `No se pudo cargar el panel: ${error.message}`;
});
